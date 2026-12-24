// Month data manager supporting preloaded detailed monthly sheets (01-2569 .. 11-2569) and automatic live sync (10-2569..12-2569+),
// plus high-capacity IndexedDB storage for saving all 18 branches across multiple months without 5MB quota errors.
import { PRELOADED_MONTHS } from '../data/allMonthsData.js';
import { idbSaveMonth, idbGetAllMonths, idbDeleteMonth, idbSetItem, idbGetItem } from './idbStorage.js';
import Papa from 'papaparse';
import { isLookerFormat, buildLookerColMap, splitLookerCsvByMonth, LOOKER_GID } from './lookerParser.js';
import { normalizeDetailedSheetRows, normalizeBranchName } from './parser.js';
import { extractMonthlySheetsFromBuffer, MASTER_SPREADSHEET_ID, MASTER_XLSX_URL } from './sheetWorkbookSync.js';

const STORAGE_CUSTOM_MONTHS = 'sprinkle_custom_months';
const STORAGE_SELECTED_MONTH = 'sprinkle_selected_month';
const STORAGE_DELETED_MONTHS = 'sprinkle_deleted_months';
const STORAGE_LOOKER_VERSION = 'sprinkle_full_sheets69_reset_v4_m11';
const LOOKER_CLEAN_VERSION = 'sheets69_full_v4_m11';
const STORAGE_LAST_AUTO_SYNC = 'sprinkle_last_auto_sync_ts';
const STORAGE_LAST_SYNC_ATTEMPT = 'sprinkle_last_sync_attempt_ts';
export const AUTO_SYNC_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes cooldown to prevent excessive 16.7MB XLSX downloads
export const SYNC_FAILURE_BACKOFF_MS = 5 * 60 * 1000; // 5 minutes backoff after failed network/parse attempt

// In-memory cache & active sync lock
let customMonthsCache = null;
let deletedMonthsCache = null;
let cachedSortedMonths = null;
let isInitialized = false;
let activeWorkbookSyncPromise = null;

function invalidateMonthsMemo() {
  cachedSortedMonths = null;
}

export const THAI_MONTH_NAMES = [
  '',
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม'
];

/**
 * Normalizes any month key format to standard chronological YYYY-MM (e.g. "10-2567" -> "2567-10", "2569-09" -> "2569-09")
 */
export function normalizeMonthKey(str) {
  if (!str) return '';
  const s = String(str).trim();
  // Pattern 1: YYYY-MM (e.g. 2569-09, 2569_09, 2569/9)
  const m1 = s.match(/(25[0-9]{2})[-_/]([0-9]{1,2})/);
  if (m1) return `${m1[1]}-${m1[2].padStart(2, '0')}`;

  // Pattern 2: MM-YYYY (e.g. 10-2567, 9-2568, 01-2568)
  const m2 = s.match(/([0-9]{1,2})[-_/](25[0-9]{2})/);
  if (m2) return `${m2[2]}-${m2[1].padStart(2, '0')}`;

  // Pattern 3: AD year like 2024-10
  const m3 = s.match(/(20[0-9]{2})[-_/]([0-9]{1,2})/);
  if (m3) return `${parseInt(m3[1], 10) + 543}-${m3[2].padStart(2, '0')}`;

  return s;
}

/**
 * Converts any month string or key into clean standard Thai month name (e.g. "2569-09" -> "กันยายน 2569", "10-2567" -> "ตุลาคม 2567")
 */
export function formatThaiMonthLabel(str) {
  if (!str) return '';
  const normKey = normalizeMonthKey(str);
  const match = normKey.match(/(25[0-9]{2})-([0-9]{2})/);
  if (match) {
    const y = match[1];
    const m = parseInt(match[2], 10);
    if (m >= 1 && m <= 12) {
      return `${THAI_MONTH_NAMES[m]} ${y}`;
    }
  }

  // If already contains Thai month name, strip unwanted prefixes like "ข้อมูลรางวัลเดือน"
  let clean = String(str).replace(/ข้อมูลรางวัลเดือน\s*/g, '').replace(/ข้อมูลรางวัล\s*/g, '').trim();
  return clean || str;
}

/**
 * Trims empty trailing columns from a row to drastically reduce CSV memory/storage footprint
 */
function trimRowColumns(row, minKeep = 145) {
  if (!Array.isArray(row)) return row;
  let lastNonEmpty = row.length - 1;
  while (lastNonEmpty >= minKeep && (!row[lastNonEmpty] || String(row[lastNonEmpty]).trim() === '')) {
    lastNonEmpty--;
  }
  return row.slice(0, lastNonEmpty + 1);
}

/**
 * Returns epoch ms timestamp of last successful remote workbook sync (or 0 if never).
 */
export function getLastAutoSyncTime() {
  try {
    const raw = localStorage.getItem(STORAGE_LAST_AUTO_SYNC);
    const val = parseInt(raw || '0', 10);
    return Number.isFinite(val) ? val : 0;
  } catch (e) {
    return 0;
  }
}

function getLastSyncAttemptTime() {
  try {
    const raw = localStorage.getItem(STORAGE_LAST_SYNC_ATTEMPT);
    const val = parseInt(raw || '0', 10);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

/**
 * Checks whether enough time has passed since the last sync (and last failed attempt) to re-fetch Google Sheets automatically.
 */
export function shouldAutoSync(cooldownMs = AUTO_SYNC_COOLDOWN_MS) {
  const now = Date.now();
  const lastSuccess = getLastAutoSyncTime();
  if (lastSuccess && (now - lastSuccess) < cooldownMs) {
    return false;
  }
  const lastAttempt = getLastSyncAttemptTime();
  if (lastAttempt && (now - lastAttempt) < SYNC_FAILURE_BACKOFF_MS) {
    return false;
  }
  return true;
}

/**
 * IndexedDB stores all custom months without quota issues.
 * Keep at most the single newest custom month in localStorage (if < 1.5MB) for instant cold startup,
 * avoiding repeated multi-megabyte JSON.stringify quota-exception loops.
 */
function trySyncToLocalStorage(monthsObj) {
  try {
    const sortedKeys = Object.keys(monthsObj || {}).sort().reverse();
    if (sortedKeys.length === 0) {
      localStorage.removeItem(STORAGE_CUSTOM_MONTHS);
      return;
    }
    const newestKey = sortedKeys[0];
    const newestItem = monthsObj[newestKey];
    if (newestItem?.csv && newestItem.csv.length < 1_500_000) {
      localStorage.setItem(STORAGE_CUSTOM_MONTHS, JSON.stringify({ [newestKey]: newestItem }));
    }
  } catch {
    // IndexedDB already persists the full dataset reliably
  }
}

function getLatestPreloadedKey() {
  const keys = Object.keys(PRELOADED_MONTHS).sort();
  return keys[keys.length - 1] || '2569-11';
}

/**
 * Extracts active vehicle rows from normalized 170-column rows (stops at summary rows).
 */
function extractVehicleRows(rows) {
  const normRows = normalizeDetailedSheetRows(rows);
  const vehicles = [];
  for (let i = 3; i < normRows.length; i++) {
    const r = normRows[i];
    if (!r || r.length < 20) continue;

    const col8 = String(r[8] || '').trim().toLowerCase();
    if (col8 === 'sum' || col8.includes('ข้อมูลจาก link') || col8.includes('รวม')) {
      break;
    }

    const carCode = String(r[3] || '').trim();
    if (!carCode || carCode.length < 3 || isNaN(parseInt(carCode[0], 10))) {
      continue;
    }

    vehicles.push(r);
  }
  return vehicles;
}

export function isPreloadedMonthKey(monthKey) {
  const normKey = normalizeMonthKey(monthKey);
  return Boolean(PRELOADED_MONTHS[normKey]);
}

export function getPreloadedBranchSheets(monthKey) {
  const normKey = normalizeMonthKey(monthKey);
  return PRELOADED_MONTHS[normKey]?.branchSheets || [];
}

export function getDeletedMonthKeys() {
  if (deletedMonthsCache !== null) {
    return deletedMonthsCache;
  }
  try {
    const raw = localStorage.getItem(STORAGE_DELETED_MONTHS);
    if (!raw) {
      deletedMonthsCache = [];
      return deletedMonthsCache;
    }
    const parsed = JSON.parse(raw);
    deletedMonthsCache = Array.isArray(parsed)
      ? Array.from(new Set(parsed.map(k => normalizeMonthKey(k)).filter(Boolean)))
      : [];
    return deletedMonthsCache;
  } catch {
    deletedMonthsCache = [];
    return deletedMonthsCache;
  }
}

function persistDeletedMonths(keys) {
  const clean = Array.from(new Set((keys || []).map(k => normalizeMonthKey(k)).filter(Boolean)));
  deletedMonthsCache = clean;
  invalidateMonthsMemo();
  try {
    localStorage.setItem(STORAGE_DELETED_MONTHS, JSON.stringify(clean));
  } catch {}
  idbSetItem(STORAGE_DELETED_MONTHS, clean);
  return clean;
}

function markMonthsDeleted(keys) {
  const current = new Set(getDeletedMonthKeys());
  (keys || []).forEach(k => {
    const norm = normalizeMonthKey(k);
    if (norm) current.add(norm);
  });
  return persistDeletedMonths(Array.from(current));
}

function unmarkMonthDeleted(key) {
  const norm = normalizeMonthKey(key);
  if (!norm) return;
  const current = getDeletedMonthKeys();
  if (current.includes(norm)) {
    persistDeletedMonths(current.filter(k => k !== norm));
  }
}

/**
 * Removes all previously cached/uploaded monthly & daily datasets from IndexedDB and localStorage
 * so only the clean bundled + synced dataset remains.
 */
export async function clearAndResetToLookerMonths({ dispatch = true } = {}) {
  try {
    const idbMonths = await idbGetAllMonths();
    if (idbMonths) {
      for (const key of Object.keys(idbMonths)) {
        await idbDeleteMonth(key);
      }
    }
  } catch (err) {
    console.warn('Error clearing IDB custom months:', err);
  }

  customMonthsCache = {};
  persistDeletedMonths([]);
  invalidateMonthsMemo();
  localStorage.removeItem(STORAGE_CUSTOM_MONTHS);
  localStorage.removeItem(STORAGE_DELETED_MONTHS);
  localStorage.removeItem('sprinkle_current_data');
  localStorage.removeItem('sprinkle_daily_history');
  localStorage.removeItem('sprinkle_looker_clean_reset_v1');
  localStorage.removeItem('sprinkle_full_sheets69_reset_v2');
  localStorage.removeItem(STORAGE_LAST_AUTO_SYNC);
  localStorage.removeItem(STORAGE_LAST_SYNC_ATTEMPT);
  const latestKey = getLatestPreloadedKey();
  localStorage.setItem(STORAGE_SELECTED_MONTH, latestKey);
  localStorage.setItem(STORAGE_LOOKER_VERSION, LOOKER_CLEAN_VERSION);

  if (dispatch) {
    window.dispatchEvent(new Event('sprinkle_months_updated'));
  }
  return latestKey;
}

/**
 * Initialize storage on app startup:
 * 1. Performs a one-time clean reset of old cached months on upgrade
 * 2. Loads deleted flags and custom/synced months from IndexedDB into memory cache
 * 3. Migrates any localStorage items to IndexedDB
 */
export async function initStorage() {
  getCustomMonths();
  getDeletedMonthKeys();

  try {
    let hasUpdates = false;

    if (localStorage.getItem(STORAGE_LOOKER_VERSION) !== LOOKER_CLEAN_VERSION) {
      await clearAndResetToLookerMonths({ dispatch: false });
      hasUpdates = true;
    } else {
      const [idbMonths, idbDeleted] = await Promise.all([
        idbGetAllMonths(),
        idbGetItem(STORAGE_DELETED_MONTHS)
      ]);

      if (localStorage.getItem(STORAGE_DELETED_MONTHS) === null && Array.isArray(idbDeleted)) {
        deletedMonthsCache = Array.from(new Set(idbDeleted.map(k => normalizeMonthKey(k)).filter(Boolean)));
        try {
          localStorage.setItem(STORAGE_DELETED_MONTHS, JSON.stringify(deletedMonthsCache));
        } catch {}
        invalidateMonthsMemo();
        hasUpdates = true;
      }

      const deletedSet = new Set(getDeletedMonthKeys());

      // Merge IDB into memory cache (respecting deleted months)
      if (idbMonths && Object.keys(idbMonths).length > 0) {
        Object.keys(idbMonths).forEach(k => {
          const item = idbMonths[k];
          if (item && item.key) {
            const normKey = normalizeMonthKey(item.key);
            if (deletedSet.has(normKey)) {
              idbDeleteMonth(item.key);
              if (customMonthsCache[normKey]) {
                delete customMonthsCache[normKey];
                hasUpdates = true;
              }
              return;
            }
            if (!customMonthsCache[normKey] || (item.uploadedAt && item.uploadedAt > (customMonthsCache[normKey].uploadedAt || ''))) {
              customMonthsCache[normKey] = {
                ...item,
                key: normKey,
                label: formatThaiMonthLabel(item.label || normKey)
              };
              hasUpdates = true;
            }
          }
        });
        if (hasUpdates) invalidateMonthsMemo();
      }

      // Migrate any cached months into IndexedDB (skipping deleted)
      Object.keys(customMonthsCache).forEach(k => {
        if (deletedSet.has(normalizeMonthKey(k))) {
          delete customMonthsCache[k];
          hasUpdates = true;
          invalidateMonthsMemo();
          return;
        }
        if (!idbMonths || !idbMonths[k]) {
          idbSaveMonth(customMonthsCache[k]);
        }
      });
    }

    isInitialized = true;
    const prevSaved = localStorage.getItem(STORAGE_SELECTED_MONTH);
    const resolvedSelected = getSelectedMonthKey();
    if (prevSaved !== resolvedSelected) {
      hasUpdates = true;
    }
    if (hasUpdates) {
      window.dispatchEvent(new Event('sprinkle_months_updated'));
    }
    return true;
  } catch (err) {
    isInitialized = true;
    console.warn('initStorage failed:', err);
    return false;
  }
}

/**
 * Syncs all months parsed from the live Looker 69 CSV export into storage + IndexedDB.
 */
export async function syncLookerMonthsToStorage(lookerCsvText) {
  const monthsMap = splitLookerCsvByMonth(lookerCsvText);
  const syncedKeys = Object.keys(monthsMap).sort();
  if (syncedKeys.length === 0) {
    return { syncedKeys: [], monthsMap: {} };
  }

  const customMonths = getCustomMonths();
  const now = new Date().toISOString();

  const deletedSet = new Set(getDeletedMonthKeys());
  for (const key of syncedKeys) {
    if (deletedSet.has(normalizeMonthKey(key))) continue;
    const item = monthsMap[key];
    const monthObj = {
      key,
      label: item.label,
      gid: LOOKER_GID,
      source: 'looker69',
      isLooker: true,
      csv: item.csv,
      uploadedAt: now,
      note: `ข้อมูลครบทั้ง ${item.branches.length} สาขา จาก Looker 69 (${item.vehicleCount} คัน, รางวัลรวม ฿${item.totalReward.toLocaleString()})`
    };
    customMonths[key] = monthObj;
    await idbSaveMonth(monthObj);
  }

  customMonthsCache = customMonths;
  invalidateMonthsMemo();
  trySyncToLocalStorage(customMonths);
  localStorage.setItem(STORAGE_LOOKER_VERSION, LOOKER_CLEAN_VERSION);

  const latestSyncedKey = syncedKeys[syncedKeys.length - 1];
  const currentSelected = getSelectedMonthKey();
  if (!syncedKeys.includes(currentSelected) && latestSyncedKey) {
    setSelectedMonthKey(latestSyncedKey);
  }

  window.dispatchEvent(new Event('sprinkle_months_updated'));
  return { syncedKeys, monthsMap };
}

/**
 * Syncs detailed monthly sheets (`01-2569` .. `12-2569`+) parsed from an XLSX ArrayBuffer
 * of the master Google Sheet into IndexedDB / storage, skipping duplicates identical to PRELOADED_MONTHS
 * and automatically selecting newly added future months.
 */
export async function syncWorkbookMonthsToStorage(arrayBuffer, { autoSelectNew = true, onlyRecent = false } = {}) {
  const preloadedKeys = new Set(Object.keys(PRELOADED_MONTHS));
  const monthsMap = await extractMonthlySheetsFromBuffer(arrayBuffer, { preloadedKeys, onlyRecent });
  const syncedKeys = Object.keys(monthsMap).sort();
  if (syncedKeys.length === 0) {
    return { syncedKeys: [], addedKeys: [], updatedKeys: [], hasChanges: false, monthsMap: {}, syncedAt: Date.now() };
  }

  const beforeKeys = new Set(getAllMonths().map(m => m.key));
  const prevLatest = getAllMonths()[0]?.key || '';
  const customMonths = { ...getCustomMonths() };
  const nowIso = new Date().toISOString();
  const addedKeys = [];
  const updatedKeys = [];
  let customModified = false;

  const deletedSet = new Set(getDeletedMonthKeys());
  for (const key of syncedKeys) {
    if (deletedSet.has(normalizeMonthKey(key))) continue;
    const item = monthsMap[key];
    const preloadedCsv = PRELOADED_MONTHS[key]?.csv;
    const existingCustom = customMonths[key];
    const effectivePrevCsv = existingCustom?.csv || preloadedCsv || '';

    if (!beforeKeys.has(key)) {
      addedKeys.push(key);
    } else if (effectivePrevCsv !== item.csv) {
      updatedKeys.push(key);
    }

    if (preloadedCsv && item.csv === preloadedCsv) {
      // Matches bundled preloaded month byte-for-byte; remove any stale custom override
      if (existingCustom) {
        delete customMonths[key];
        await idbDeleteMonth(key);
        customModified = true;
      }
      continue;
    }

    if (!existingCustom || existingCustom.csv !== item.csv) {
      const monthObj = {
        key,
        label: item.label,
        sheetName: item.sheetName,
        spreadsheetId: MASTER_SPREADSHEET_ID,
        source: 'sheets_01_09',
        csv: item.csv,
        uploadedAt: nowIso,
        note: `ข้อมูลครบทั้ง ${item.branches.length} สาขา จากแผ่นงาน ${item.sheetName} (${item.vehicleCount} คัน, รางวัลรวม ฿${item.totalReward.toLocaleString()})`
      };
      customMonths[key] = monthObj;
      await idbSaveMonth(monthObj);
      customModified = true;
    }
  }

  if (customModified) {
    customMonthsCache = customMonths;
    invalidateMonthsMemo();
    trySyncToLocalStorage(customMonths);
  }

  const syncedAt = Date.now();
  localStorage.setItem(STORAGE_LOOKER_VERSION, LOOKER_CLEAN_VERSION);
  localStorage.setItem(STORAGE_LAST_AUTO_SYNC, String(syncedAt));

  const latestSyncedKey = syncedKeys[syncedKeys.length - 1];
  const allAvailableKeys = new Set(getAllMonths().map(m => m.key));
  const currentSelected = getSelectedMonthKey();
  const newestAddedKey = addedKeys.length > 0 ? addedKeys[addedKeys.length - 1] : '';

  if (
    newestAddedKey &&
    autoSelectNew &&
    (!allAvailableKeys.has(currentSelected) || currentSelected === prevLatest || newestAddedKey > currentSelected)
  ) {
    setSelectedMonthKey(newestAddedKey);
  } else if (!allAvailableKeys.has(currentSelected) && latestSyncedKey) {
    setSelectedMonthKey(latestSyncedKey);
  }

  const hasChanges = addedKeys.length > 0 || updatedKeys.length > 0 || customModified;
  if (hasChanges) {
    window.dispatchEvent(new Event('sprinkle_months_updated'));
  }

  return { syncedKeys, addedKeys, updatedKeys, hasChanges, monthsMap, syncedAt };
}

/**
 * Fetches the live Google Sheet `.xlsx` workbook and syncs monthly tabs.
 * Coalesces concurrent calls, backs off on errors, and parses only recent/new tabs during silent auto-sync.
 */
export async function syncMasterWorkbookFromRemote({ force = false, maxAgeMs = AUTO_SYNC_COOLDOWN_MS, autoSelectNew = true } = {}) {
  if (!force && !shouldAutoSync(maxAgeMs)) {
    return {
      skipped: true,
      syncedKeys: getAllMonths().map(m => m.key).sort(),
      addedKeys: [],
      updatedKeys: [],
      hasChanges: false,
      syncedAt: getLastAutoSyncTime()
    };
  }

  if (activeWorkbookSyncPromise) {
    return activeWorkbookSyncPromise;
  }

  activeWorkbookSyncPromise = (async () => {
    try {
      localStorage.setItem(STORAGE_LAST_SYNC_ATTEMPT, String(Date.now()));
    } catch {
      // Ignore storage write error
    }
    const targetUrl = force ? `${MASTER_XLSX_URL}&_t=${Date.now()}` : MASTER_XLSX_URL;
    const fetchOpts = force ? { cache: 'no-store' } : { cache: 'default' };
    const res = await fetch(targetUrl, fetchOpts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const result = await syncWorkbookMonthsToStorage(buffer, {
      autoSelectNew,
      onlyRecent: !force
    });
    const allKnownKeys = getAllMonths().map(m => m.key).sort();
    return { ...result, syncedKeys: allKnownKeys.length > 0 ? allKnownKeys : result.syncedKeys, skipped: false };
  })();

  try {
    return await activeWorkbookSyncPromise;
  } finally {
    activeWorkbookSyncPromise = null;
  }
}

// Get list of all available months (memoized until customMonthsCache / deletedMonthsCache changes)
export function getAllMonths() {
  if (cachedSortedMonths !== null) {
    return cachedSortedMonths;
  }
  const customMonths = getCustomMonths();
  const deletedSet = new Set(getDeletedMonthKeys());

  // Combine preloaded months and synced/custom updates
  const all = { ...PRELOADED_MONTHS, ...customMonths };

  // Normalize and clean each month
  const monthMap = new Map();
  Object.keys(all).forEach(k => {
    const item = all[k];
    if (!item || !item.csv) return;
    const rawKey = String(item.key || k);
    // Ignore internal cache keys that do not represent monthly delivery tables
    if (rawKey.startsWith('sprinkle_') || rawKey.includes('sync_time')) return;

    const normKey = normalizeMonthKey(rawKey);
    if (deletedSet.has(normKey)) return;

    const cleanLabel = formatThaiMonthLabel(item.label || rawKey);
    const preloadedMeta = PRELOADED_MONTHS[normKey];
    monthMap.set(normKey, {
      ...item,
      key: normKey,
      label: cleanLabel,
      branchSheets: item.branchSheets || preloadedMeta?.branchSheets
    });
  });

  // Sort descending chronologically (e.g. 2569-11, 2569-10, ..., 2569-01)
  cachedSortedMonths = Array.from(monthMap.values()).sort((a, b) => b.key.localeCompare(a.key));
  return cachedSortedMonths;
}

export function getMonthData(monthKey) {
  const deletedSet = new Set(getDeletedMonthKeys());
  if (!monthKey || String(monthKey).startsWith('sprinkle_') || String(monthKey).includes('sync_time')) {
    const all = getAllMonths();
    return all.find(m => m && m.csv) || all[0] || null;
  }

  const normKey = normalizeMonthKey(monthKey);
  if (deletedSet.has(normKey)) {
    const all = getAllMonths();
    return all.find(m => m && m.csv) || all[0] || null;
  }

  const customMonths = getCustomMonths();
  const preloadedMeta = PRELOADED_MONTHS[normKey];
  if (customMonths[normKey] && customMonths[normKey].csv) {
    return {
      ...customMonths[normKey],
      branchSheets: customMonths[normKey].branchSheets || preloadedMeta?.branchSheets
    };
  }
  if (customMonths[monthKey] && customMonths[monthKey].csv) {
    return {
      ...customMonths[monthKey],
      branchSheets: customMonths[monthKey].branchSheets || preloadedMeta?.branchSheets
    };
  }

  if (PRELOADED_MONTHS[normKey] && PRELOADED_MONTHS[normKey].csv) return PRELOADED_MONTHS[normKey];
  if (PRELOADED_MONTHS[monthKey] && PRELOADED_MONTHS[monthKey].csv) return PRELOADED_MONTHS[monthKey];

  // Fallback to latest valid month
  const all = getAllMonths();
  return all.find(m => m && m.csv) || all[0] || null;
}

export function getCustomMonths() {
  if (customMonthsCache !== null) {
    return customMonthsCache;
  }

  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_MONTHS);
    if (!raw) {
      customMonthsCache = {};
      return customMonthsCache;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      customMonthsCache = {};
      return customMonthsCache;
    }

    const sanitized = {};
    let hasBadKeys = false;
    Object.keys(parsed).forEach(k => {
      const item = parsed[k];
      if (!item) return;
      const rawKey = String(item.key || k);
      if (rawKey.startsWith('sprinkle_') || rawKey.includes('sync_time') || !item.csv) {
        hasBadKeys = true;
        return;
      }
      const normKey = normalizeMonthKey(rawKey);
      const cleanLabel = formatThaiMonthLabel(item.label || rawKey);

      sanitized[normKey] = {
        ...item,
        key: normKey,
        label: cleanLabel
      };
    });

    if (hasBadKeys) {
      trySyncToLocalStorage(sanitized);
    }

    customMonthsCache = sanitized;
    return customMonthsCache;
  } catch (err) {
    customMonthsCache = {};
    return customMonthsCache;
  }
}

export function saveNewMonth(monthKey, label, csvText, note = '') {
  try {
    const normKey = normalizeMonthKey(monthKey) || `month_${Date.now()}`;
    const cleanLabel = formatThaiMonthLabel(label || normKey);
    const customMonths = getCustomMonths();

    // Optimize CSV by trimming trailing empty columns
    let processedCsv = csvText;
    try {
      const parsed = Papa.parse(csvText, { skipEmptyLines: false });
      if (parsed.data && parsed.data.length > 0) {
        const trimmedRows = parsed.data.map(r => trimRowColumns(r));
        processedCsv = Papa.unparse(trimmedRows);
      }
    } catch (e) {
      processedCsv = csvText;
    }

    const monthObj = {
      key: normKey,
      label: cleanLabel,
      csv: processedCsv,
      uploadedAt: new Date().toISOString(),
      note: note || 'อัปโหลดโดยผู้ใช้'
    };

    unmarkMonthDeleted(normKey);
    customMonths[normKey] = monthObj;
    customMonthsCache = customMonths;
    invalidateMonthsMemo();

    // Asynchronously save to IndexedDB (unlimited storage)
    idbSaveMonth(monthObj);

    // Try saving to localStorage for fallback
    trySyncToLocalStorage(customMonths);

    setSelectedMonthKey(normKey);
    window.dispatchEvent(new Event('sprinkle_months_updated'));
    return monthObj;
  } catch (err) {
    console.error('Failed to save new month:', err);
    return null;
  }
}

/**
 * Merge a branch's CSV records into an existing month (e.g. merge Bangplee into 2569-09 that already has Ramintra)
 * Prevents duplicate cars within the same branch and preserves all existing branch data.
 * Saves directly into IndexedDB so all 18 branches can be saved simultaneously.
 */
export function mergeBranchIntoMonth(monthKey, branchCsv, label = '', note = '') {
  try {
    const normKey = normalizeMonthKey(monthKey) || `month_${Date.now()}`;
    const cleanLabel = formatThaiMonthLabel(label || normKey);
    const existingMonth = getMonthData(normKey);
    if (!existingMonth || !existingMonth.csv || normalizeMonthKey(existingMonth.key) !== normKey) {
      return saveNewMonth(normKey, cleanLabel, branchCsv, note);
    }

    const existingParsed = Papa.parse(existingMonth.csv, { skipEmptyLines: false });
    const newParsed = Papa.parse(branchCsv, { skipEmptyLines: false });

    const existingRows = existingParsed.data || [];
    const newRows = newParsed.data || [];

    const existingIsLooker = isLookerFormat(existingRows);
    const newIsLooker = isLookerFormat(newRows);

    if (existingIsLooker !== newIsLooker) {
      // Replace incompatible legacy format only when uploading fresh Looker data; avoid mixing 170-col rows into 49-col headers
      if (newIsLooker) {
        return saveNewMonth(normKey, cleanLabel, branchCsv, note);
      }
      console.warn('Cannot merge 170-col rows directly into 49-col Looker month without replacing schema.');
      return null;
    }

    let combinedRows = [];
    let branchesFound = [];

    if (existingIsLooker && newIsLooker) {
      const col = buildLookerColMap(existingRows[0]);
      const newCol = buildLookerColMap(newRows[0]);
      const vehicleMap = new Map();

      const validRow = (r, cIdx) => {
        const car = (r?.[cIdx] || '').toString().trim();
        return Boolean(car);
      };

      existingRows.slice(1).filter(r => validRow(r, col.carCode)).forEach(r => {
        const b = normalizeBranchName(r[col.branch]);
        const next = [...r];
        next[col.branch] = b;
        const key = `${b}_${(r[col.carCode] || '').toString().trim()}`;
        vehicleMap.set(key, next);
      });

      newRows.slice(1).filter(r => validRow(r, newCol.carCode)).forEach(r => {
        const b = normalizeBranchName(r[newCol.branch]);
        const next = [...r];
        next[newCol.branch] = b;
        const key = `${b}_${(r[newCol.carCode] || '').toString().trim()}`;
        vehicleMap.set(key, next);
      });

      combinedRows = [existingRows[0], ...Array.from(vehicleMap.values())];
      branchesFound = Array.from(new Set(Array.from(vehicleMap.values()).map(r => normalizeBranchName(r[col.branch])).filter(Boolean)));
    } else {
      // Full 170-col merge (normalize raw sheet numbering/No1/No2 headers if present)
      const normExisting = normalizeDetailedSheetRows(existingRows);
      const normNew = normalizeDetailedSheetRows(newRows);
      const rawHeaderRows = normExisting.length >= 3 ? normExisting.slice(0, 3) : normNew.slice(0, 3);
      const headerRows = rawHeaderRows.map(r => trimRowColumns(r));

      const sliceBeforeSummary = (rowsArr) => {
        const out = [];
        for (let i = 3; i < rowsArr.length; i++) {
          const r = rowsArr[i];
          if (!r) continue;
          const col8 = String(r[8] || '').trim().toLowerCase();
          if (col8 === 'sum' || col8.includes('ข้อมูลจาก link') || col8.includes('รวม')) break;
          const c = (r[3] || '').toString().trim();
          if (c && c.length >= 3 && !isNaN(parseInt(c[0], 10))) {
            out.push(r);
          }
        }
        return out;
      };

      const existingVehicles = sliceBeforeSummary(normExisting);
      const newVehicles = sliceBeforeSummary(normNew);

      const vehicleKey = (r) => `${normalizeBranchName(r[0])}_${(r[3] || '').toString().trim()}`;
      const vehicleMap = new Map();

      existingVehicles.forEach(r => {
        const next = [...r];
        next[0] = normalizeBranchName(r[0]);
        vehicleMap.set(vehicleKey(next), trimRowColumns(next));
      });

      newVehicles.forEach(r => {
        const next = [...r];
        next[0] = normalizeBranchName(r[0]);
        vehicleMap.set(vehicleKey(next), trimRowColumns(next));
      });

      combinedRows = [
        ...headerRows,
        ...Array.from(vehicleMap.values())
      ];
      branchesFound = Array.from(new Set(Array.from(vehicleMap.values()).map(r => normalizeBranchName(r[0])).filter(Boolean)));
    }

    const mergedCsv = Papa.unparse(combinedRows, { newline: '\r\n' });
    unmarkMonthDeleted(normKey);

    const customMonths = getCustomMonths();
    const monthObj = {
      key: normKey,
      label: cleanLabel,
      isLooker: existingIsLooker,
      csv: mergedCsv,
      uploadedAt: new Date().toISOString(),
      note: note || `รวมข้อมูลสาขา (${branchesFound.length} สาขา: ${branchesFound.join(', ')}) เรียบร้อย`
    };

    unmarkMonthDeleted(normKey);
    customMonths[normKey] = monthObj;
    customMonthsCache = customMonths;
    invalidateMonthsMemo();

    // Asynchronously save to IndexedDB (unlimited storage capacity)
    idbSaveMonth(monthObj);

    // Try sync to localStorage for fallback
    trySyncToLocalStorage(customMonths);

    setSelectedMonthKey(normKey);
    window.dispatchEvent(new Event('sprinkle_months_updated'));
    return monthObj;
  } catch (err) {
    console.error('Failed to merge branch into month:', err);
    return null;
  }
}

export function deleteMonthsBatch(monthKeys = []) {
  try {
    const targetKeys = Array.from(new Set((monthKeys || []).map(k => normalizeMonthKey(k)).filter(Boolean)));
    if (targetKeys.length === 0) {
      return { success: false, deletedCount: 0, deletedKeys: [], nextMonthKey: getSelectedMonthKey() };
    }

    const customMonths = { ...getCustomMonths() };
    const preloadedToMark = [];

    targetKeys.forEach(normKey => {
      delete customMonths[normKey];
      idbDeleteMonth(normKey);
      if (isPreloadedMonthKey(normKey)) {
        preloadedToMark.push(normKey);
      }
    });

    Object.keys(customMonths).forEach(rawKey => {
      if (targetKeys.includes(normalizeMonthKey(rawKey))) {
        delete customMonths[rawKey];
        idbDeleteMonth(rawKey);
      }
    });

    customMonthsCache = customMonths;
    if (preloadedToMark.length > 0) {
      markMonthsDeleted(preloadedToMark);
    } else {
      invalidateMonthsMemo();
    }
    trySyncToLocalStorage(customMonths);

    const remaining = getAllMonths();
    const currentSelected = normalizeMonthKey(getSelectedMonthKey());
    const nextMonthKey = targetKeys.includes(currentSelected)
      ? (remaining[0]?.key || '')
      : (remaining.some(m => m.key === currentSelected) ? currentSelected : (remaining[0]?.key || ''));

    setSelectedMonthKey(nextMonthKey);
    window.dispatchEvent(new Event('sprinkle_months_updated'));
    return {
      success: true,
      deletedCount: targetKeys.length,
      deletedKeys: targetKeys,
      nextMonthKey
    };
  } catch (err) {
    console.error('Failed to delete months:', err);
    return { success: false, deletedCount: 0, deletedKeys: [], nextMonthKey: getSelectedMonthKey() };
  }
}

export function deleteCustomMonth(monthKey) {
  const res = deleteMonthsBatch([monthKey]);
  return Boolean(res.success);
}

/**
 * Deletes one or more branches from a specific month's CSV (supports both 170-col and 49-col Looker format).
 * If no vehicle rows remain in that month, removes the entire month cleanly.
 */
export function deleteBranchesFromMonth(monthKey, branchNames = []) {
  try {
    const normKey = normalizeMonthKey(monthKey);
    const branchSet = new Set((branchNames || []).map(b => normalizeBranchName(b)).filter(Boolean));
    if (!normKey || branchSet.size === 0) {
      return { success: false, removedVehicles: 0, monthRemoved: false };
    }

    const existingMonth = getMonthData(normKey);
    if (!existingMonth || !existingMonth.csv || normalizeMonthKey(existingMonth.key) !== normKey) {
      return { success: false, removedVehicles: 0, monthRemoved: false };
    }

    const parsed = Papa.parse(existingMonth.csv, { skipEmptyLines: false });
    const rows = parsed.data || [];
    const looker = isLookerFormat(rows);

    let updatedCsv = '';
    let removedVehicles = 0;
    let remainingCount = 0;
    let branchesRemaining = [];

    if (looker) {
      const col = buildLookerColMap(rows[0]);
      const vehicles = rows.slice(1).filter(r => r && String(r[col.carCode] || '').trim().length > 0);
      const remaining = [];
      vehicles.forEach(r => {
        const b = normalizeBranchName(r[col.branch]);
        if (branchSet.has(b)) {
          removedVehicles++;
        } else {
          const next = [...r];
          next[col.branch] = b;
          remaining.push(next);
        }
      });
      if (removedVehicles === 0) return { success: false, removedVehicles: 0, monthRemoved: false };
      remainingCount = remaining.length;
      if (remainingCount === 0) {
        const delRes = deleteMonthsBatch([normKey]);
        return {
          success: delRes.success,
          monthKey: normKey,
          removedVehicles,
          remainingVehicles: 0,
          monthRemoved: true,
          nextMonthKey: delRes.nextMonthKey
        };
      }
      updatedCsv = Papa.unparse([rows[0], ...remaining], { newline: '\r\n' });
      branchesRemaining = Array.from(new Set(remaining.map(r => normalizeBranchName(r[col.branch])).filter(Boolean)));
    } else {
      const normRows = normalizeDetailedSheetRows(rows);
      const headerRows = normRows.slice(0, 3).map(r => trimRowColumns(r));
      const activeVehicles = extractVehicleRows(normRows);
      const remaining = [];
      activeVehicles.forEach(r => {
        const b = normalizeBranchName(r[0]);
        if (branchSet.has(b)) {
          removedVehicles++;
        } else {
          const next = [...r];
          next[0] = b;
          remaining.push(trimRowColumns(next));
        }
      });
      if (removedVehicles === 0) return { success: false, removedVehicles: 0, monthRemoved: false };
      remainingCount = remaining.length;
      if (remainingCount === 0) {
        const delRes = deleteMonthsBatch([normKey]);
        return {
          success: delRes.success,
          monthKey: normKey,
          removedVehicles,
          remainingVehicles: 0,
          monthRemoved: true,
          nextMonthKey: delRes.nextMonthKey
        };
      }
      updatedCsv = Papa.unparse([...headerRows, ...remaining], { newline: '\r\n' });
      branchesRemaining = Array.from(new Set(remaining.map(r => normalizeBranchName(r[0])).filter(Boolean)));
    }

    const deletedList = Array.from(branchSet).join(', ');
    unmarkMonthDeleted(normKey);

    const customMonths = { ...getCustomMonths() };
    const monthObj = {
      ...existingMonth,
      key: normKey,
      label: formatThaiMonthLabel(existingMonth.label || normKey),
      isLooker: looker || undefined,
      csv: updatedCsv,
      uploadedAt: new Date().toISOString(),
      note: `ลบข้อมูลสาขา (${deletedList}) แล้ว • คงเหลือ ${branchesRemaining.length} สาขา (${remainingCount} คัน)`
    };

    customMonths[normKey] = monthObj;
    customMonthsCache = customMonths;
    invalidateMonthsMemo();

    idbSaveMonth(monthObj);
    trySyncToLocalStorage(customMonths);
    window.dispatchEvent(new Event('sprinkle_months_updated'));

    return {
      success: true,
      monthKey: normKey,
      removedVehicles,
      remainingVehicles: remainingCount,
      monthRemoved: false,
      nextMonthKey: normKey
    };
  } catch (err) {
    console.error('Failed to delete branch from month:', err);
    return { success: false, removedVehicles: 0, monthRemoved: false };
  }
}

/**
 * Deletes one or more branches across specified months (or all months in the system).
 */
export function deleteBranchesAcrossMonths(branchNames = [], targetMonthKeys = null) {
  const all = getAllMonths();
  const keysToProcess = Array.isArray(targetMonthKeys) && targetMonthKeys.length > 0
    ? Array.from(new Set(targetMonthKeys.map(k => normalizeMonthKey(k)).filter(Boolean)))
    : all.map(m => m.key);

  let affectedMonthsCount = 0;
  let removedMonthsCount = 0;
  let removedVehiclesCount = 0;
  let nextMonthKey = getSelectedMonthKey();

  keysToProcess.forEach(k => {
    const res = deleteBranchesFromMonth(k, branchNames);
    if (res.success) {
      affectedMonthsCount++;
      removedVehiclesCount += res.removedVehicles;
      if (res.monthRemoved) {
        removedMonthsCount++;
        if (res.nextMonthKey !== undefined) {
          nextMonthKey = res.nextMonthKey;
        }
      }
    }
  });

  return {
    success: affectedMonthsCount > 0,
    affectedMonthsCount,
    removedMonthsCount,
    removedVehiclesCount,
    nextMonthKey
  };
}

/**
 * Restores all deleted preloaded months back into the system.
 */
export function restoreDeletedPreloadedMonths() {
  const deleted = getDeletedMonthKeys();
  if (deleted.length === 0) return { success: false, restoredCount: 0 };
  persistDeletedMonths([]);
  const all = getAllMonths();
  const nextKey = all[0]?.key || getLatestPreloadedKey();
  setSelectedMonthKey(nextKey);
  window.dispatchEvent(new Event('sprinkle_months_updated'));
  return { success: true, restoredCount: deleted.length, nextMonthKey: nextKey };
}

/**
 * Live-syncs a multi-branch month (such as 2569-11) from an array of { branch, sheetId, gid } Google Sheets.
 * Falls back to existing CSV rows for any branch whose sheet fails to fetch.
 */
export async function syncMultiBranchMonthFromSheets(monthKey, branchSheets = [], label = '') {
  const normKey = normalizeMonthKey(monthKey);
  if (!normKey || !Array.isArray(branchSheets) || branchSheets.length === 0) {
    return { success: false, syncedBranches: [], failedBranches: [], totalVehicles: 0 };
  }

  const fetchedResults = await Promise.all(
    branchSheets.map(async (src) => {
      try {
        const exportUrl = `https://docs.google.com/spreadsheets/d/${src.sheetId}/export?format=csv&gid=${src.gid}`;
        const res = await fetch(exportUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!text || text.trim().startsWith('<')) throw new Error('Invalid CSV response');
        const parsed = Papa.parse(text, { skipEmptyLines: false });
        const rows = normalizeDetailedSheetRows(parsed.data || []);
        const vehicles = extractVehicleRows(rows);
        if (vehicles.length === 0) throw new Error('No vehicle rows found');
        return { ok: true, branch: src.branch, rows, vehicles };
      } catch (err) {
        return { ok: false, branch: src.branch, error: err.message };
      }
    })
  );

  const okResults = fetchedResults.filter(r => r.ok);
  const failedBranches = fetchedResults.filter(r => !r.ok).map(r => ({ branch: r.branch, error: r.error }));

  if (okResults.length === 0) {
    return { success: false, syncedBranches: [], failedBranches, totalVehicles: 0 };
  }

  const existing = getMonthData(normKey);
  const existingValid = existing && existing.csv && normalizeMonthKey(existing.key) === normKey;
  const existingRows = existingValid ? normalizeDetailedSheetRows(Papa.parse(existing.csv, { skipEmptyLines: false }).data || []) : [];
  const headerRows = (okResults[0].rows.length >= 3 ? okResults[0].rows.slice(0, 3) : existingRows.slice(0, 3)).map(r => trimRowColumns(r));

  const syncedBranchNames = new Set();
  const vehicleMap = new Map();
  const vehicleKey = (r) => `${normalizeBranchName(r[0])}_${String(r[3] || '').trim()}`;

  okResults.forEach(res => {
    res.vehicles.forEach(r => {
      const bName = normalizeBranchName(r[0]);
      if (bName) syncedBranchNames.add(bName);
      const normalizedRow = [...r];
      normalizedRow[0] = bName;
      vehicleMap.set(vehicleKey(normalizedRow), trimRowColumns(normalizedRow));
    });
  });

  if (existingRows.length >= 4 && failedBranches.length > 0) {
    const failedSet = new Set(failedBranches.map(f => normalizeBranchName(f.branch)));
    extractVehicleRows(existingRows).forEach(r => {
      const bName = normalizeBranchName(r[0]);
      if (failedSet.has(bName) && !syncedBranchNames.has(bName)) {
        const normalizedRow = [...r];
        normalizedRow[0] = bName;
        vehicleMap.set(vehicleKey(normalizedRow), trimRowColumns(normalizedRow));
      }
    });
  }

  const combinedRows = [...headerRows, ...Array.from(vehicleMap.values())];
  const mergedCsv = Papa.unparse(combinedRows, { newline: '\r\n' });
  const cleanLabel = formatThaiMonthLabel(label || normKey);
  const monthObj = {
    key: normKey,
    label: cleanLabel,
    source: 'branch_sheets_18',
    csv: mergedCsv,
    branchSheets,
    uploadedAt: new Date().toISOString(),
    note: `ซิงค์สดจาก Google Sheets (${okResults.length}/${branchSheets.length} คลัง, ${vehicleMap.size} คัน)`
  };

  unmarkMonthDeleted(normKey);

  const customMonths = { ...getCustomMonths() };
  customMonths[normKey] = monthObj;
  customMonthsCache = customMonths;
  invalidateMonthsMemo();

  await idbSaveMonth(monthObj);
  trySyncToLocalStorage(customMonths);
  setSelectedMonthKey(normKey);
  window.dispatchEvent(new Event('sprinkle_months_updated'));

  return {
    success: true,
    syncedBranches: okResults.map(r => r.branch),
    failedBranches,
    totalVehicles: vehicleMap.size,
    monthObj
  };
}

/**
 * Analyzes month CSV to return vehicle count, branches, total reward, and per-branch breakdown
 * (supports both 49-col Looker format and 170-col detailed sheet format).
 */
export function getMonthBranchBreakdown(csvText) {
  if (!csvText || typeof csvText !== 'string') return { count: 0, branches: [], branchStats: [], totalReward: 0 };
  try {
    const parsed = Papa.parse(csvText, { skipEmptyLines: false });
    const rows = parsed.data || [];

    const branchMap = new Map();
    let totalReward = 0;
    let vehicleCount = 0;

    if (isLookerFormat(rows)) {
      const col = buildLookerColMap(rows[0]);
      const vehicles = rows.slice(1).filter(r => r && String(r[col.carCode] || '').trim().length > 0);
      vehicleCount = vehicles.length;
      vehicles.forEach(r => {
        const branch = normalizeBranchName(r[col.branch]) || 'ไม่ระบุ';
        const val = parseFloat(String(r[col.totalReward] || '0').replace(/,/g, '').trim());
        const reward = isNaN(val) ? 0 : val;
        totalReward += reward;
        if (!branchMap.has(branch)) branchMap.set(branch, { branch, count: 0, totalReward: 0 });
        const entry = branchMap.get(branch);
        entry.count++;
        entry.totalReward += reward;
      });
    } else {
      const normRows = normalizeDetailedSheetRows(rows);
      const vehicles = extractVehicleRows(normRows);
      vehicleCount = vehicles.length;
      const h2 = normRows[2] || [];
      let rewardCol = h2.findIndex(c => String(c).trim() === 'รวมเงินรางวัล');
      if (rewardCol === -1) rewardCol = 140;

      vehicles.forEach(r => {
        const branch = normalizeBranchName(r[0]) || 'ไม่ระบุ';
        const val = parseFloat(String(r[rewardCol] || '0').replace(/,/g, ''));
        const reward = isNaN(val) ? 0 : val;
        totalReward += reward;
        if (!branchMap.has(branch)) branchMap.set(branch, { branch, count: 0, totalReward: 0 });
        const entry = branchMap.get(branch);
        entry.count++;
        entry.totalReward += reward;
      });
    }

    const branchStats = Array.from(branchMap.values()).sort((a, b) => a.branch.localeCompare(b.branch, 'th'));
    const branches = branchStats.map(b => b.branch);

    return {
      count: vehicleCount,
      branches,
      branchStats,
      totalReward
    };
  } catch {
    return { count: 0, branches: [], branchStats: [], totalReward: 0 };
  }
}

/**
 * Quick analysis of month CSV to return vehicle count, branches, and rewards
 */
export function getMonthQuickStats(csvText) {
  const { count, branches, totalReward } = getMonthBranchBreakdown(csvText);
  return { count, branches, totalReward };
}

export function getSelectedMonthKey() {
  const saved = localStorage.getItem(STORAGE_SELECTED_MONTH);
  // Before async IndexedDB hydration finishes, preserve valid YYYY-MM selection (e.g. 2569-11)
  if (!isInitialized && saved && /^25\d{2}-\d{2}$/.test(saved)) {
    return saved;
  }
  const all = getAllMonths();
  const validKeys = new Set(all.map(m => m.key));
  if (!saved || saved.startsWith('sprinkle_') || saved.includes('sync_time') || !validKeys.has(saved)) {
    const fallback = all[0]?.key || '';
    if (fallback) {
      localStorage.setItem(STORAGE_SELECTED_MONTH, fallback);
    } else {
      localStorage.removeItem(STORAGE_SELECTED_MONTH);
    }
    return fallback;
  }
  return saved;
}

export function setSelectedMonthKey(key) {
  if (!key) {
    localStorage.removeItem(STORAGE_SELECTED_MONTH);
    return;
  }
  localStorage.setItem(STORAGE_SELECTED_MONTH, key);
}
