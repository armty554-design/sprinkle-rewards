/**
 * ที่เก็บประวัติการเข้าใช้งานเว็บ Sprinkle Delivery Rewards
 * วิธีติดตั้งอยู่ในหัวข้อ "ประวัติการเข้าใช้งาน" ของ docs/USER_MANUAL.md
 */

// รหัสสำหรับเปิดดูประวัติในเว็บ ตั้งเองอย่างน้อย 8 ตัว และห้ามใส่รหัสจริงลงใน GitHub
const VIEW_KEY = '';

const SHEET_NAME = 'ประวัติการเข้าใช้งาน';
const HEADERS = ['เวลา', 'เหตุการณ์', 'รหัสพนักงาน', 'ชื่อ', 'กลุ่มผู้ใช้', 'สาขา', 'อุปกรณ์'];
const EVENTS = ['login', 'open'];
const MAX_ROWS_RETURNED = 2000;

function doPost(e) {
  try {
    const request = JSON.parse(e.postData.contents);
    if (request.action === 'list') return reply(listEntries(request.key));
    if (request.action === 'add') return reply(addEntry(request.entry || {}));
    return reply({ ok: false, error: 'bad_request' });
  } catch (error) {
    return reply({ ok: false, error: 'bad_request' });
  }
}

function addEntry(entry) {
  const empId = clean(entry.empId);
  if (!empId || EVENTS.indexOf(entry.event) < 0) return { ok: false, error: 'bad_request' };
  const row = [new Date().toISOString(), entry.event, empId, entry.name, entry.role, entry.branch, entry.device].map(clean);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, HEADERS.length);
    range.setNumberFormat('@').setValues([row]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function listEntries(key) {
  if (VIEW_KEY.length < 8) return { ok: false, error: 'key_not_set' };
  if (key !== VIEW_KEY) {
    Utilities.sleep(1000);
    return { ok: false, error: 'wrong_key' };
  }
  const sheet = getSheet();
  const last = sheet.getLastRow();
  const count = Math.min(last - 1, MAX_ROWS_RETURNED);
  if (count < 1) return { ok: true, entries: [] };
  const entries = sheet
    .getRange(last - count + 1, 1, count, HEADERS.length)
    .getDisplayValues()
    .map(([time, event, empId, name, role, branch, device]) => ({ time, event, empId, name, role, branch, device }))
    .reverse();
  return { ok: true, entries };
}

function getSheet() {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  const existing = file.getSheetByName(SHEET_NAME);
  if (existing) return existing;
  const sheet = file.insertSheet(SHEET_NAME);
  sheet.appendRow(HEADERS);
  sheet.setFrozenRows(1);
  return sheet;
}

/** ตัดข้อความยาวเกิน และกันข้อความที่ขึ้นต้นเหมือนสูตร */
function clean(value) {
  const text = String(value == null ? '' : value).trim().slice(0, 100);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
