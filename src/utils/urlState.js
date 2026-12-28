// URL Deep-Linking state parser, builder, and RBAC sanitizer
import { isManagementRole, isSelfOnlyRole, canAccessTab } from './authHelpers.js';
import { normalizeMonthKey } from './monthStorage.js';

export const VALID_TABS = [
  'overview',
  'compare',
  'person',
  'single',
  'kpi_board',
  'complaints',
  'audit',
  'excellence_annual',
  'login_log',
  'auto_pull',
  'settings',
];

// Pages that were merged into others; links shared before the merge still open the page that replaced them
const REPLACED_TABS = {
  vehicles: 'person',
  analytics: 'overview',
  executive: 'overview',
  looker_scores: 'person',
};

export const VALID_MOBILE_TABS = [
  'summary',
  'defects',
  'all_items',
  'executive',
  'exec_branches',
  'more',
  'compare',
  'excellence',
  'complaints',
  'audit',
  'login_log',
  'auto_pull',
  'settings',
];

// Mobile pages that belong to the "overview" tab
const OVERVIEW_MOBILE_TABS = ['executive', 'exec_branches', 'more'];
const MOBILE_PAGE_BY_TAB = {
  compare: 'compare',
  excellence_annual: 'excellence',
  complaints: 'complaints',
  audit: 'audit',
  login_log: 'login_log',
  auto_pull: 'auto_pull',
  settings: 'settings',
};

export const RESTRICTED_MOBILE_TABS = ['summary', 'defects', 'all_items'];

const VALID_SUBTABS = ['overview', 'monthly'];

/** The phone page shown for a tab; `mtab` picks the section when the tab has several. */
export function getMobilePage(tab, mtab) {
  if (MOBILE_PAGE_BY_TAB[tab]) return MOBILE_PAGE_BY_TAB[tab];
  if (tab === 'single' || tab === 'person') return RESTRICTED_MOBILE_TABS.includes(mtab) ? mtab : 'summary';
  return OVERVIEW_MOBILE_TABS.includes(mtab) ? mtab : 'executive';
}

export function getTabForMobilePage(mtab, user) {
  if (OVERVIEW_MOBILE_TABS.includes(mtab)) return 'overview';
  const tab = Object.keys(MOBILE_PAGE_BY_TAB).find((key) => MOBILE_PAGE_BY_TAB[key] === mtab);
  return tab || (isManagementRole(user) ? 'person' : 'single');
}

const BRANCH_TABS = ['overview', 'compare', 'person', 'excellence_annual', 'kpi_board', 'complaints'];
const CAR_TABS = ['single', 'person'];

function parseMonthParam(raw) {
  const month = raw ? normalizeMonthKey(raw) : '';
  return /^25[0-9]{2}-[0-9]{2}$/.test(month) ? month : null;
}

const PATH_TAB_ALIASES = {
  overview: 'overview',
  compare: 'compare',
  person: 'person',
  single: 'single',
  vehicles: 'vehicles',
  analytics: 'analytics',
  kpi: 'kpi_board',
  kpi_board: 'kpi_board',
  executive: 'executive',
  complaints: 'complaints',
  audit: 'audit',
  excellence: 'excellence_annual',
  excellence_annual: 'excellence_annual',
  looker: 'looker_scores',
  looker_scores: 'looker_scores',
};

/**
 * Reads Vite's statically replaced import.meta.env.BASE_URL safely (with Node ESM fallback).
 */
export function getDefaultBasePath() {
  try {
    return import.meta.env.BASE_URL || '/';
  } catch {
    return '/';
  }
}

/**
 * Normalizes Vite BASE_URL so both root ('/') and subpath ('/sprinkle-rewards/') deployments work cleanly.
 */
export function normalizeBasePath(basePath = getDefaultBasePath()) {
  let b = String(basePath || '/').trim();
  if (!b.startsWith('/')) b = `/${b}`;
  if (!b.endsWith('/')) b = `${b}/`;
  return b;
}

/**
 * Parses URL search parameters (and optional clean path aliases) into structured deep-link state.
 */
export function parseUrlState(
  search = '',
  pathname = '/',
  basePath = getDefaultBasePath()
) {
  const params = new URLSearchParams(search || '');
  const normBase = normalizeBasePath(basePath);
  const rawPath = String(pathname || '/');
  let strippedPath = rawPath;
  if (normBase !== '/') {
    const baseNoTrail = normBase.slice(0, -1);
    if (rawPath === baseNoTrail || rawPath.startsWith(normBase)) {
      strippedPath = rawPath.slice(baseNoTrail.length) || '/';
    }
  }
  const cleanPath = strippedPath
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();

  const rawTab = String(params.get('tab') || '').trim();
  const aliasTab = PATH_TAB_ALIASES[cleanPath] || null;
  const requestedTab = rawTab || aliasTab || null;
  const wasMonthComparison = requestedTab === 'executive' && ['trend', 'head2head'].includes(params.get('subtab'));
  const candidateTab = wasMonthComparison ? 'compare' : REPLACED_TABS[requestedTab] || requestedTab;
  const tab = candidateTab && VALID_TABS.includes(candidateTab) ? candidateTab : null;

  const month = parseMonthParam(String(params.get('month') || '').trim());

  // Compare page: the month compared against, and whether one person or a branch is compared
  const from = parseMonthParam(String(params.get('from') || '').trim());
  const by = params.get('by') === 'person' ? 'person' : null;

  const rawCar = String(params.get('car') || '').trim();
  const car = rawCar || null;

  const rawBranch = String(params.get('branch') || '').trim();
  const branch =
    rawBranch && rawBranch.toLowerCase() !== 'all' ? rawBranch : null;

  const rawSubtab = String(params.get('subtab') || '').trim();
  const subtab = VALID_SUBTABS.includes(rawSubtab) ? rawSubtab : null;

  const rawMtab = String(params.get('mtab') || '').trim();
  const mtab = VALID_MOBILE_TABS.includes(rawMtab) ? rawMtab : null;

  const hasParams = Boolean(
    tab || month || car || branch || subtab || mtab || from || by
  );

  return {
    tab,
    month,
    car,
    branch,
    subtab,
    mtab,
    from,
    by,
    hasParams,
  };
}

/**
 * Enforces RBAC isolation on parsed URL state before applying it to an authenticated session.
 */
export function sanitizeUrlStateForUser(
  parsedState,
  user,
  { visibleVehicles = [], availableMonthKeys = [] } = {}
) {
  const safeInput = parsedState || {};
  const validMonth =
    safeInput.month &&
    (availableMonthKeys.length === 0 || availableMonthKeys.includes(safeInput.month))
      ? safeInput.month
      : null;

  if (!user) {
    return {
      tab: safeInput.tab || 'single',
      month: validMonth,
      car: safeInput.car || null,
      branch: safeInput.branch || null,
      subtab: safeInput.subtab || null,
      mtab: safeInput.mtab || 'summary',
    };
  }

  // Self-only roles (ผปก. / พนักงานขับรถ) cannot access management tabs, other branches, or other drivers' cars
  if (isSelfOnlyRole(user)) {
    const matchedOwnCar =
      safeInput.car && Array.isArray(visibleVehicles)
        ? visibleVehicles.find(
            (v) =>
              String(v?.general?.carCode || '').trim() === safeInput.car ||
              String(v?.id || '').trim() === safeInput.car
          )
        : null;

    const resolvedCar =
      matchedOwnCar?.general?.carCode ||
      visibleVehicles[0]?.general?.carCode ||
      null;

    const safeMtab = RESTRICTED_MOBILE_TABS.includes(safeInput.mtab)
      ? safeInput.mtab
      : 'summary';

    return {
      tab: 'single',
      month: validMonth,
      car: resolvedCar,
      branch: null,
      subtab: null,
      mtab: safeMtab,
    };
  }

  // Management roles (admin / executive / supervisor / office)
  const safeTab =
    safeInput.tab && canAccessTab(user, safeInput.tab) ? safeInput.tab : 'single';

  let resolvedCar = null;
  if (safeInput.car) {
    if (Array.isArray(visibleVehicles) && visibleVehicles.length > 0) {
      const matched = visibleVehicles.find(
        (v) =>
          String(v?.general?.carCode || '').trim() === safeInput.car ||
          String(v?.id || '').trim() === safeInput.car
      );
      resolvedCar = matched?.general?.carCode || visibleVehicles[0]?.general?.carCode || null;
    } else {
      resolvedCar = safeInput.car;
    }
  }

  return {
    tab: safeTab,
    month: validMonth,
    car: resolvedCar,
    branch: safeInput.branch || null,
    subtab: safeInput.subtab || null,
    mtab: getMobilePage(safeTab, safeInput.mtab),
    from:
      safeInput.from &&
      (availableMonthKeys.length === 0 || availableMonthKeys.includes(safeInput.from))
        ? safeInput.from
        : null,
    by: safeInput.by === 'person' ? 'person' : null,
  };
}

/**
 * Builds canonical relative URL ("/?tab=..." or "/sprinkle-rewards/?tab=...") omitting defaults and disallowed params.
 */
export function buildCanonicalUrl(
  state = {},
  user = null,
  basePath = getDefaultBasePath()
) {
  const normBase = normalizeBasePath(basePath);
  const canManage = isManagementRole(user);
  const effectiveTab =
    canManage && state.tab && canAccessTab(user, state.tab) ? state.tab : 'single';

  const params = new URLSearchParams();
  params.set('tab', effectiveTab);

  if (state.month) {
    params.set('month', state.month);
  }

  const isPersonCompare = effectiveTab === 'compare' && state.by === 'person';
  if ((CAR_TABS.includes(effectiveTab) || isPersonCompare) && state.car) {
    params.set('car', state.car);
  }

  if (canManage) {
    if (
      BRANCH_TABS.includes(effectiveTab) &&
      state.branch &&
      String(state.branch).toLowerCase() !== 'all'
    ) {
      params.set('branch', state.branch);
    }

    if (effectiveTab === 'compare') {
      if (state.from) params.set('from', state.from);
      if (isPersonCompare) params.set('by', 'person');
    }

    if (
      effectiveTab === 'kpi_board' &&
      state.subtab &&
      VALID_SUBTABS.includes(state.subtab) &&
      state.subtab !== 'overview'
    ) {
      params.set('subtab', state.subtab);
    }
  }

  // Only sections that differ from the tab's own first page need to be in the link
  if (state.mtab && getMobilePage(effectiveTab, state.mtab) === state.mtab && state.mtab !== getMobilePage(effectiveTab)) {
    params.set('mtab', state.mtab);
  }

  const qs = params.toString();
  return qs ? `${normBase}?${qs}` : normBase;
}
