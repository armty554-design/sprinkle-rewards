import React, { useState, useMemo, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import Navbar, { MAIN_TABS } from './components/Navbar';
import SingleVehicleView from './components/SingleVehicleView';
import MobileVehicleView from './components/MobileVehicleView';
import LoginScreen from './components/LoginScreen';
import { MonthField } from './components/dashboard/ui';
import { useIsMobile } from './hooks/useIsMobile';
import { findSamePerson, getPreviousMonth } from './utils/dashboardData';
import { parseCSVData, getCachedParsedMonth } from './utils/parser';
import { 
  getAllMonths, 
  getMonthData, 
  saveNewMonth, 
  mergeBranchIntoMonth,
  syncLookerMonthsToStorage,
  syncMasterWorkbookFromRemote,
  getLastAutoSyncTime,
  clearAndResetToLookerMonths,
  getSelectedMonthKey, 
  setSelectedMonthKey,
  initStorage,
  syncMultiBranchMonthFromSheets
} from './utils/monthStorage';
import {
  isSelfOnlyRole,
  isSuspendedUser,
  toAdminSession,
  isManagementRole,
  isValidSessionUser,
  filterVehiclesForUser,
  canAccessTab,
  hasPermission,
  getHomeTab,
} from './utils/authHelpers';
import {
  parseUrlState,
  sanitizeUrlStateForUser,
  buildCanonicalUrl,
  normalizeBasePath,
  getMobilePage,
  getTabForMobilePage,
} from './utils/urlState';
import { recordVisit } from './utils/loginLog';
import { callServer, refreshServerConfig } from './utils/server';
import { AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';

// Lazy-loaded management views & modals (keeps LoginScreen and driver mobile view fast and lightweight)
const OverviewView = lazy(() => import('./components/dashboard/OverviewView'));
const CompareView = lazy(() => import('./components/dashboard/CompareView'));
const ComplaintsView = lazy(() => import('./components/dashboard/ComplaintsView'));
const LoginLogView = lazy(() => import('./components/dashboard/LoginLogView'));
const AutoPullView = lazy(() => import('./components/dashboard/AutoPullView'));
const PersonView = lazy(() => import('./components/dashboard/PersonView'));
const UploadNewMonthModal = lazy(() => import('./components/UploadNewMonthModal'));
const VehiclePrintSlip = lazy(() => import('./components/VehiclePrintSlip'));
const KpiBoardView = lazy(() => import('./components/KpiBoardView'));
const BranchSubmissionAuditView = lazy(() => import('./components/BranchSubmissionAuditView'));
const AnnualExcellenceView = lazy(() => import('./components/AnnualExcellenceView'));
const SettingsView = lazy(() => import('./components/settings/SettingsView'));
const AdminDataManagerModal = lazy(() => import('./components/AdminDataManagerModal'));

const STORAGE_AUTH_USER = 'sprinkle_auth_user';
const MAIN_TAB_KEYS = MAIN_TABS.map((tab) => tab.key);
const PAGE_LOADING = <div className="py-16 text-center text-sm text-mut">กำลังโหลดข้อมูลหน้านี้...</div>;

/** Office staff start on their own branch; everyone else, and head-office staff with no delivery branch, see all. */
function getHomeBranch(user, vehicles) {
  if (user?.role !== 'office' && user?.role !== 'supervisor') return 'all';
  return vehicles.some((v) => v.general.branch === user.branch) ? user.branch : 'all';
}

export default function App() {
  const isMobile = useIsMobile(768);

  // Authentication State (invalidate legacy or malformed sessions cleanly)
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_AUTH_USER);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (!isValidSessionUser(parsed)) {
        localStorage.removeItem(STORAGE_AUTH_USER);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const isSelfOnly = isSelfOnlyRole(currentUser);
  const canManage = isManagementRole(currentUser);
  const canUpload = hasPermission(currentUser, 'uploadData');
  const canAudit = canAccessTab(currentUser, 'audit');
  const canSync = hasPermission(currentUser, 'syncData');

  // Initial Deep-Link URL parsing (preserved across LoginScreen until authenticated)
  const initialUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return { tab: null, month: null, car: null, branch: null, subtab: null, mtab: null, from: null, by: null, hasParams: false };
    }
    return parseUrlState(window.location.search, window.location.pathname);
  }, []);
  const hasUrlMonthOverrideRef = useRef(Boolean(initialUrl.month));
  const historyPushPendingRef = useRef(false);

  // Current selected month (URL ?month= takes precedence over localStorage fallback)
  const [selectedMonthKey, setSelectedMonthState] = useState(() => {
    const months = getAllMonths();
    if (initialUrl.month && months.some((m) => m.key === initialUrl.month)) {
      return initialUrl.month;
    }
    const k = getSelectedMonthKey();
    if (!k || String(k).startsWith('sprinkle_') || String(k).includes('sync_time')) {
      const fallbackKey = months[0]?.key || '';
      if (fallbackKey) setSelectedMonthKey(fallbackKey);
      return fallbackKey;
    }
    return k;
  });
  const [allMonthsList, setAllMonthsList] = useState(() => getAllMonths());
  const [lastSyncTime, setLastSyncTime] = useState(() => getLastAutoSyncTime());

  // Active view tab & deep-linked sub-states (before login the link's tab is kept until the role is known)
  const [initialTab] = useState(() =>
    initialUrl.tab && (!currentUser || canAccessTab(currentUser, initialUrl.tab))
      ? initialUrl.tab
      : getHomeTab(currentUser)
  );
  const [activeTab, setActiveTab] = useState(initialTab); // 'overview', 'compare', 'person', ...
  const [kpiSubTab, setKpiSubTab] = useState(() =>
    initialUrl.subtab === 'monthly' ? 'monthly' : 'overview'
  );
  const [compareFrom, setCompareFrom] = useState(initialUrl.from); // null = the month before the selected one
  const [compareMode, setCompareMode] = useState(initialUrl.by || 'branch'); // 'branch', 'person'
  const [isSelfDetailOpen, setIsSelfDetailOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState(initialUrl.mtab || 'summary');

  // Current Month Data (guaranteed to always return valid object with csv)
  const currentMonthObj = useMemo(() => {
    if (allMonthsList.length === 0) {
      return { key: '', label: 'ไม่มีข้อมูลเดือน', csv: '' };
    }
    const found = getMonthData(selectedMonthKey);
    if (found && found.csv) return found;
    const fallback = allMonthsList.find(m => m && m.csv) || allMonthsList[0] || { key: '', label: 'ไม่มีข้อมูลเดือน', csv: '' };
    return fallback;
  }, [selectedMonthKey, allMonthsList]);

  // Parse CSV for current month via shared LRU cache (avoids duplicate re-parsing across views)
  const data = useMemo(() => {
    if (currentMonthObj && currentMonthObj.csv) {
      const parsed = getCachedParsedMonth(currentMonthObj);
      if (parsed) return parsed;
    }
    const fallback = allMonthsList.find(m => m && m.csv);
    return (fallback && getCachedParsedMonth(fallback)) || parseCSVData('');
  }, [currentMonthObj, allMonthsList]);

  // Scoped vehicles strictly isolated by user role (self-only users never receive other employees' vehicles)
  const visibleVehicles = useMemo(() => {
    return filterVehiclesForUser(data.vehicles, currentUser);
  }, [data.vehicles, currentUser]);

  // Branch filter shared by the car, overview, analytics, KPI and comparison pages
  const [selectedBranch, setSelectedBranch] = useState(
    () => initialUrl.branch || (initialUrl.tab ? 'all' : getHomeBranch(currentUser, data.vehicles))
  );

  // Selected vehicle for Single Vehicle View (carCode kept stable across month switches & URL deep links)
  const [selectedCarCode, setSelectedCarCode] = useState(() => initialUrl.car || null);
  const [singleViewCarId, setSingleViewCarId] = useState(null);

  // Enforce tab guard if user role restricts navigation
  const isTabAllowed = canAccessTab(currentUser, activeTab);
  useEffect(() => {
    if (currentUser && !isTabAllowed) {
      setActiveTab(getHomeTab(currentUser));
    }
  }, [currentUser, isTabAllowed]);

  // Current selected vehicle object (strictly from scoped visibleVehicles; resolves selectedCarCode synchronously)
  const currentSelectedVehicle = useMemo(() => {
    if (visibleVehicles.length === 0) return null;
    if (selectedCarCode) {
      const byCode = visibleVehicles.find(
        (v) =>
          String(v?.general?.carCode || '').trim() === selectedCarCode ||
          v.id === selectedCarCode
      );
      if (byCode) return byCode;
    }
    if (singleViewCarId) {
      const byId = visibleVehicles.find((v) => v.id === singleViewCarId);
      if (byId) return byId;
    }
    return visibleVehicles.find((v) => v.general.branch === selectedBranch) || visibleVehicles[0] || null;
  }, [visibleVehicles, selectedCarCode, singleViewCarId, selectedBranch]);

  // Keep selected vehicle ID & carCode strictly aligned with user's scoped visibleVehicles
  useEffect(() => {
    if (!currentUser) return;
    if (!currentSelectedVehicle) {
      if (singleViewCarId !== null) setSingleViewCarId(null);
      return;
    }
    if (singleViewCarId !== currentSelectedVehicle.id) {
      setSingleViewCarId(currentSelectedVehicle.id);
    }
    const resolvedCarCode = String(currentSelectedVehicle?.general?.carCode || '').trim() || null;
    if (isSelfOnly && selectedCarCode && selectedCarCode !== resolvedCarCode) {
      setSelectedCarCode(resolvedCarCode);
    }
  }, [currentUser, isSelfOnly, currentSelectedVehicle, singleViewCarId, selectedCarCode]);

  const safeActiveTab = isTabAllowed ? activeTab : getHomeTab(currentUser);
  const mobilePage = getMobilePage(safeActiveTab, mobileTab);

  const [linkCopied, setLinkCopied] = useState(false);

  // Modals & Settings Popover
  const [printVehicle, setPrintVehicle] = useState(null);
  const [isUploadNewMonthOpen, setIsUploadNewMonthOpen] = useState(false);
  const [isDataManagerOpen, setIsDataManagerOpen] = useState(false);
  const [dataManagerInitialTab, setDataManagerInitialTab] = useState('months');
  const [pendingUsersCount, setPendingUsersCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notification, setNotification] = useState(null);

  const canDeleteData = hasPermission(currentUser, 'deleteData');
  const openDataManager = (tab = 'months') => {
    setDataManagerInitialTab(tab);
    setIsDataManagerOpen(true);
  };

  // Someone already signed in when the page opens; new logins are recorded in handleLogin
  const returningUserRef = useRef(currentUser);
  useEffect(() => {
    recordVisit(returningUserRef.current, 'open');
  }, []);

  const showNotification = useCallback((msg, type = 'info') => {
    setNotification({ msg, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  }, []);

  // Initialize persistent IndexedDB storage on mount (does NOT download 16.7MB XLSX while unauthenticated on LoginScreen)
  useEffect(() => {
    let cancelled = false;
    initStorage().then(() => {
      if (cancelled) return;
      const list = getAllMonths();
      setAllMonthsList(list);
      if (
        hasUrlMonthOverrideRef.current &&
        initialUrl.month &&
        list.some((m) => m.key === initialUrl.month)
      ) {
        setSelectedMonthState(initialUrl.month);
        setSelectedMonthKey(initialUrl.month);
      } else {
        setSelectedMonthState(getSelectedMonthKey());
      }
    });

    return () => {
      cancelled = true;
    };
  }, [initialUrl.month]);

  // Run background sync ONLY after user is authenticated, using visibilitychange (no duplicate focus event)
  const isAuthenticated = Boolean(currentUser);
  useEffect(() => {
    if (!isAuthenticated) return;

    runMasterSync({ silent: true, force: false });

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        runMasterSync({ silent: true, force: false });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated]);

  // Sync months on custom months update
  useEffect(() => {
    const handleMonthsUpdate = () => {
      const updated = getAllMonths();
      setAllMonthsList(updated);
      if (!hasUrlMonthOverrideRef.current) {
        setSelectedMonthState(getSelectedMonthKey());
      }
    };
    window.addEventListener('sprinkle_months_updated', handleMonthsUpdate);
    return () => window.removeEventListener('sprinkle_months_updated', handleMonthsUpdate);
  }, []);

  // Browser Back / Forward navigation sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseUrlState(window.location.search, window.location.pathname);
      historyPushPendingRef.current = false;
      const monthKeys = getAllMonths().map((m) => m.key);
      const sanitized = sanitizeUrlStateForUser(parsed, currentUser, {
        visibleVehicles,
        availableMonthKeys: monthKeys,
      });
      if (sanitized.month) {
        hasUrlMonthOverrideRef.current = true;
        setSelectedMonthState(sanitized.month);
        setSelectedMonthKey(sanitized.month);
      }
      setActiveTab(sanitized.tab || 'single');
      setSelectedCarCode(sanitized.car || null);
      setSelectedBranch(sanitized.branch || 'all');
      if (sanitized.tab === 'kpi_board') {
        setKpiSubTab(sanitized.subtab === 'monthly' ? 'monthly' : 'overview');
      }
      setCompareFrom(sanitized.from || null);
      setCompareMode(sanitized.by || 'branch');
      setMobileTab(sanitized.mtab || 'summary');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentUser, visibleVehicles]);

  // Keep browser address bar synchronized with authenticated + RBAC-sanitized state
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;
    const monthKeys = allMonthsList.map((m) => m.key);
    const currentRawState = {
      tab: safeActiveTab,
      month: selectedMonthKey,
      car: currentSelectedVehicle?.general?.carCode || null,
      branch: selectedBranch !== 'all' ? selectedBranch : null,
      subtab: kpiSubTab,
      mtab: mobilePage,
      from: compareFrom,
      by: compareMode,
    };
    const sanitized = sanitizeUrlStateForUser(currentRawState, currentUser, {
      visibleVehicles,
      availableMonthKeys: monthKeys,
    });
    const targetUrl = buildCanonicalUrl(sanitized, currentUser);
    const base = normalizeBasePath();
    const normPath =
      base !== '/' && window.location.pathname === base.slice(0, -1)
        ? base
        : window.location.pathname || '/';
    const currentUrl = `${normPath}${window.location.search}` || base;

    if (currentUrl !== targetUrl) {
      if (historyPushPendingRef.current) {
        window.history.pushState(null, '', targetUrl);
      } else {
        window.history.replaceState(null, '', targetUrl);
      }
    }
    historyPushPendingRef.current = false;
  }, [
    currentUser,
    safeActiveTab,
    selectedMonthKey,
    currentSelectedVehicle,
    selectedBranch,
    kpiSubTab,
    mobilePage,
    compareFrom,
    compareMode,
    allMonthsList,
    visibleVehicles,
  ]);

  const saveSession = (user) => {
    setCurrentUser(user);
    localStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(user));
  };

  // Login handler (honors incoming deep-link URL after RBAC sanitization)
  const handleLogin = (user) => {
    if (typeof window !== 'undefined') {
      const parsed = parseUrlState(window.location.search, window.location.pathname);
      const monthKeys = allMonthsList.map((m) => m.key);
      if (parsed.month && monthKeys.includes(parsed.month)) {
        hasUrlMonthOverrideRef.current = true;
        setSelectedMonthState(parsed.month);
        setSelectedMonthKey(parsed.month);
      }
      // A link to a page this role cannot open is treated like a plain login: start on the role's home page
      const linkedTab = parsed.tab && canAccessTab(user, parsed.tab) ? parsed.tab : null;
      const startTab = linkedTab || getHomeTab(user);
      setActiveTab(startTab);
      if (isManagementRole(user)) {
        if (parsed.car) setSelectedCarCode(parsed.car);
        if (parsed.from && monthKeys.includes(parsed.from)) setCompareFrom(parsed.from);
        if (parsed.by) setCompareMode(parsed.by);
        setSelectedBranch(parsed.branch || (linkedTab ? 'all' : getHomeBranch(user, data.vehicles)));
        if (parsed.tab === 'kpi_board') {
          setKpiSubTab(parsed.subtab === 'monthly' ? 'monthly' : 'overview');
        }
        setMobileTab(parsed.mtab || 'summary');
      } else {
        setSelectedBranch('all');
        setKpiSubTab('overview');
        setMobileTab(parsed.mtab || 'summary');
      }
    }
    saveSession(user);
    recordVisit(user, 'login');
    showNotification(`ยินดีต้อนรับ ${user.name}`, 'success');
  };

  // Logout handler (resets view state and clears URL params for next user)
  const handleLogout = () => {
    setCurrentUser(null);
    setPendingUsersCount(0);
    localStorage.removeItem(STORAGE_AUTH_USER);
    setActiveTab('single');
    setMobileTab('summary');
    setSelectedBranch('all');
    setKpiSubTab('overview');
    setCompareFrom(null);
    setCompareMode('branch');
    setIsSelfDetailOpen(false);
    setSelectedCarCode(null);
    setSingleViewCarId(null);
    hasUrlMonthOverrideRef.current = false;
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', normalizeBasePath());
    }
    showNotification('ออกจากระบบเรียบร้อยแล้ว', 'info');
  };

  const handleSignedOut = () => {
    handleLogout();
    showNotification('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่', 'info');
  };

  // Group menus and suspensions can change on another device: check them each time the page opens.
  // Without a connection the last known settings stay in use.
  const [, setConfigVersion] = useState(0);
  useEffect(() => {
    const user = returningUserRef.current;
    refreshServerConfig().then((isFresh) => {
      if (!isFresh) return;
      if (isSuspendedUser(user)) handleLogout();
      else setConfigVersion((version) => version + 1);
    });
    // Only when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const adminToken = currentUser?.role === 'admin' ? currentUser.token : null;
  useEffect(() => {
    if (!adminToken) return undefined;
    let isStale = false;
    callServer('me', { token: adminToken }).then((result) => {
      if (isStale) return;
      if (result.ok) {
        saveSession(toAdminSession({ token: adminToken, admin: result.admin }));
        setPendingUsersCount(result.pendingCount);
      } else if (['signed_out', 'must_change_password'].includes(result.error)) {
        handleSignedOut();
      }
    });
    return () => {
      isStale = true;
    };
    // Once per admin session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  // Navigation helpers (push clean browser history entries)
  const navigateTab = useCallback(
    (tab) => {
      if (!canAccessTab(currentUser, tab)) return;
      historyPushPendingRef.current = true;
      setActiveTab(tab);
      setMobileTab('summary');
    },
    [currentUser]
  );

  const handleSelectVehicle = useCallback(
    (v, targetTab = null) => {
      if (!v) return;
      historyPushPendingRef.current = true;
      setSingleViewCarId(v.id);
      setSelectedCarCode(String(v?.general?.carCode || '').trim() || null);
      if (targetTab && canAccessTab(currentUser, targetTab)) {
        setActiveTab(targetTab);
      }
    },
    [currentUser]
  );

  // Pick a person on the new pages; the branch field follows when they belong to another branch
  const handleSelectPerson = useCallback(
    (v, targetTab = null) => {
      if (!v) return;
      if (selectedBranch !== 'all' && isManagementRole(currentUser)) setSelectedBranch(v.general.branch);
      handleSelectVehicle(v, targetTab);
    },
    [currentUser, selectedBranch, handleSelectVehicle]
  );

  const handleSelectBranchState = useCallback(
    (branchVal) => {
      if (!isManagementRole(currentUser)) return;
      historyPushPendingRef.current = true;
      const norm =
        !branchVal || String(branchVal).toLowerCase() === 'all' ? 'all' : branchVal;
      setSelectedBranch(norm);
    },
    [currentUser]
  );

  // Pages that show one person move on to the first person of the newly chosen branch
  const handleSelectPersonBranch = useCallback(
    (branchVal) => {
      handleSelectBranchState(branchVal);
      if (branchVal !== 'all' && currentSelectedVehicle?.general.branch !== branchVal) {
        setSelectedCarCode(null);
        setSingleViewCarId(null);
      }
    },
    [handleSelectBranchState, currentSelectedVehicle]
  );

  const handleSelectKpiSubTab = useCallback(
    (subtab) => {
      if (!isManagementRole(currentUser)) return;
      historyPushPendingRef.current = true;
      setKpiSubTab(subtab === 'monthly' ? 'monthly' : 'overview');
    },
    [currentUser]
  );

  const handleChangeMobileTab = useCallback(
    (nextMtab) => {
      const tab = getTabForMobilePage(nextMtab, currentUser);
      if (!canAccessTab(currentUser, tab)) return;
      historyPushPendingRef.current = true;
      setMobileTab(nextMtab);
      setActiveTab(tab);
    },
    [currentUser]
  );

  const handleCopyPageLink = useCallback(async () => {
    if (!currentUser || typeof window === 'undefined') return;
    const monthKeys = allMonthsList.map((m) => m.key);
    const sanitized = sanitizeUrlStateForUser(
      {
        tab: safeActiveTab,
        month: selectedMonthKey,
        car: currentSelectedVehicle?.general?.carCode || null,
        branch: selectedBranch !== 'all' ? selectedBranch : null,
        subtab: kpiSubTab,
        mtab: mobilePage,
        from: compareFrom,
        by: compareMode,
      },
      currentUser,
      { visibleVehicles, availableMonthKeys: monthKeys }
    );
    const shareUrl = `${window.location.origin}${buildCanonicalUrl(sanitized, currentUser)}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setLinkCopied(true);
      showNotification('คัดลอกลิงค์หน้านี้เรียบร้อยแล้ว', 'success');
      setTimeout(() => setLinkCopied(false), 2500);
    } catch {
      showNotification('ไม่สามารถคัดลอกลิงค์อัตโนมัติได้ กรุณาคัดลอกจากแถบที่อยู่', 'error');
    }
  }, [
    currentUser,
    allMonthsList,
    safeActiveTab,
    selectedMonthKey,
    currentSelectedVehicle,
    selectedBranch,
    kpiSubTab,
    mobilePage,
    compareFrom,
    compareMode,
    visibleVehicles,
    showNotification,
  ]);

  // Month select handler
  const handleSelectMonth = (key) => {
    if (key === '') {
      setSelectedMonthState('');
      setSelectedMonthKey('');
      return;
    }
    if (!key || String(key).startsWith('sprinkle_') || String(key).includes('sync_time')) {
      return;
    }
    hasUrlMonthOverrideRef.current = false;
    historyPushPendingRef.current = true;
    // Follow the person, not the car: the same car can belong to someone else in another month
    const samePerson = findSamePerson(getCachedParsedMonth(getMonthData(key))?.vehicles, currentSelectedVehicle);
    if (samePerson) setSelectedCarCode(samePerson.general.carCode);
    setSelectedMonthState(key);
    setSelectedMonthKey(key);
    if (currentSelectedVehicle && !samePerson && (safeActiveTab === 'person' || (safeActiveTab === 'compare' && compareMode === 'person'))) {
      showNotification(`ไม่มีข้อมูลของ ${currentSelectedVehicle.general.fullName} ในเดือนนี้ จึงแสดงคนอื่นแทน`, 'info');
      return;
    }
    if (MAIN_TAB_KEYS.includes(safeActiveTab)) return;
    showNotification(`สลับข้อมูลเป็นเดือน: ${getMonthData(key)?.label || key}`, 'info');
  };

  // New month added handler supporting merge, replace, and multi-month Looker CSV modes
  const handleMonthAdded = async (key, label, csvText, note, importMode = 'merge') => {
    if (importMode === 'looker_multi') {
      const { syncedKeys } = await syncLookerMonthsToStorage(csvText);
      if (syncedKeys.length > 0) {
        setAllMonthsList(getAllMonths());
        const latest = syncedKeys[syncedKeys.length - 1];
        setSelectedMonthState(latest);
        showNotification(`ซิงค์ข้อมูล Looker ครบ ${syncedKeys.length} เดือน (${syncedKeys[0]} – ${latest}) เรียบร้อยแล้ว`, 'success');
      } else {
        showNotification('ไม่พบข้อมูลเดือนที่นำเข้าได้ในไฟล์ Looker', 'error');
      }
      return;
    }

    let saved = null;
    if (importMode === 'merge') {
      saved = mergeBranchIntoMonth(key, csvText, label, note);
    } else {
      saved = saveNewMonth(key, label, csvText, note);
    }

    if (saved) {
      const updatedList = getAllMonths();
      setAllMonthsList(updatedList);
      setSelectedMonthState(saved.key || key);
      showNotification(`นำเข้าข้อมูลเดือน ${saved.label || label} เรียบร้อยแล้ว`, 'success');
    } else {
      showNotification('ไม่สามารถรวมข้อมูลรูปแบบต่างกันได้ กรุณาเลือกนำเข้าแบบแทนที่ทั้งเดือน', 'error');
    }
  };

  // Automatic + manual sync of all detailed monthly sheets (`01-2569` .. `12-2569`+) from Google Sheet
  const runMasterSync = async ({ silent = false, force = false } = {}) => {
    if (!silent) setIsRefreshing(true);
    try {
      const result = await syncMasterWorkbookFromRemote({
        force,
        autoSelectNew: force || !hasUrlMonthOverrideRef.current,
      });
      if (result.syncedAt) setLastSyncTime(result.syncedAt);
      if (result.skipped) return;

      if (!result.syncedKeys || result.syncedKeys.length === 0) {
        throw new Error('ไม่พบแผ่นงานรายเดือน (เช่น 01-2569 – 12-2569) ในไฟล์ Google Sheet');
      }

      setAllMonthsList(getAllMonths());
      if (force || !hasUrlMonthOverrideRef.current) {
        setSelectedMonthState(getSelectedMonthKey());
      }

      const latest = result.syncedKeys[result.syncedKeys.length - 1];
      if (result.addedKeys.length > 0) {
        const addedText = result.addedKeys.join(', ');
        showNotification(`อัปเดตเดือนใหม่อัตโนมัติ (${addedText}) ครบ ${result.syncedKeys.length} เดือนจาก Google Sheet แล้ว!`, 'success');
      } else if (result.updatedKeys.length > 0) {
        showNotification(`ซิงค์และอัปเดตข้อมูลล่าสุด ${result.updatedKeys.length} เดือน (${result.syncedKeys[0]} – ${latest}) สำเร็จแล้ว!`, 'success');
      } else if (!silent) {
        showNotification(`ข้อมูลเป็นปัจจุบันแล้ว (ครบ ${result.syncedKeys.length} เดือน: ${result.syncedKeys[0]} – ${latest})`, 'info');
      }
    } catch (err) {
      if (!silent) {
        showNotification('ไม่สามารถซิงค์จาก Google Sheet ได้: ' + err.message, 'error');
      } else {
        console.info('Auto-sync deferred (offline/network):', err.message);
      }
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  const handleRefreshCurrentMonth = async () => {
    if (Array.isArray(currentMonthObj?.branchSheets) && currentMonthObj.branchSheets.length > 0) {
      setIsRefreshing(true);
      try {
        const res = await syncMultiBranchMonthFromSheets(
          currentMonthObj.key,
          currentMonthObj.branchSheets,
          currentMonthObj.label
        );
        if (!res.success) {
          throw new Error('ไม่สามารถดึงข้อมูลจาก Google Sheets ได้');
        }
        setAllMonthsList(getAllMonths());
        setSelectedMonthState(currentMonthObj.key);
        const partialMsg = res.failedBranches.length > 0
          ? ` (ไม่สำเร็จ ${res.failedBranches.length} คลัง: ${res.failedBranches.map(b => b.branch).join(', ')})`
          : '';
        showNotification(
          `ซิงค์ข้อมูลเดือน ${currentMonthObj.label} สำเร็จ (${res.syncedBranches.length}/${currentMonthObj.branchSheets.length} คลัง, ${res.totalVehicles} คัน)${partialMsg}`,
          res.failedBranches.length > 0 ? 'info' : 'success'
        );
      } catch (err) {
        showNotification('ไม่สามารถซิงค์ได้: ' + err.message, 'error');
      } finally {
        setIsRefreshing(false);
      }
      return;
    }
    await runMasterSync({ silent: false, force: true });
  };

  const handleResetToLooker = async () => {
    setIsRefreshing(true);
    try {
      hasUrlMonthOverrideRef.current = false;
      const latestKey = await clearAndResetToLookerMonths({ dispatch: true });
      setAllMonthsList(getAllMonths());
      setSelectedMonthState(latestKey);
      setLastSyncTime(0);
      showNotification('ล้างแคชข้อมูลเก่าทั้งหมด และรีเซ็ตเป็นชุดข้อมูลรายเดือนหลักเรียบร้อยแล้ว', 'success');
    } finally {
      setIsRefreshing(false);
    }
  };

  const branches = useMemo(() => {
    if (!canManage) return [];
    return Array.from(new Set(data.vehicles.map(v => v.general.branch).filter(Boolean))).sort();
  }, [canManage, data]);

  // 1. IF NOT LOGGED IN, SHOW LOGIN SCREEN
  if (!currentUser) {
    return (
      <LoginScreen
        vehicles={data.vehicles}
        allMonths={allMonthsList}
        onLogin={handleLogin}
        currentMonthLabel={currentMonthObj.label}
      />
    );
  }

  const baseMonthKey =
    compareFrom || getPreviousMonth(allMonthsList, selectedMonthKey)?.key || selectedMonthKey;
  const goHome = () => (canManage ? navigateTab(getHomeTab(currentUser)) : setIsSelfDetailOpen(false));

  const reportItems = [
    { key: 'kpi_board', label: 'KPI 36 หัวข้อ' },
    { key: 'complaints', label: 'ข้อร้องเรียน' },
    { key: 'audit', label: 'ตรวจบันทึกข้อมูล' },
    { key: 'auto_pull', label: 'ดึงข้อมูลอัตโนมัติ' },
    { key: 'login_log', label: 'ประวัติการเข้าใช้งาน' },
  ]
    .filter(({ key }) => canAccessTab(currentUser, key))
    .map(({ key, label }) => ({ label, isActive: safeActiveTab === key, onClick: () => navigateTab(key) }));

  const accountItems = [
    canUpload && { label: 'เพิ่มเดือน', onClick: () => setIsUploadNewMonthOpen(true) },
    canSync && {
      label: isRefreshing ? 'กำลังซิงค์ข้อมูล' : 'ซิงค์จาก Google Sheet',
      onClick: () => !isRefreshing && handleRefreshCurrentMonth(),
    },
    canDeleteData && { label: 'จัดการข้อมูลและสาขา', onClick: () => openDataManager('months') },
    canDeleteData && { label: 'ลบข้อมูล (เดือน / สาขา)', onClick: () => openDataManager('delete_data') },
    canAccessTab(currentUser, 'settings') && {
      label: 'ตั้งค่าระบบ',
      badge: pendingUsersCount,
      onClick: () => navigateTab('settings'),
    },
    { label: linkCopied ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกลิงก์หน้านี้', onClick: handleCopyPageLink },
    { label: 'ออกจากระบบ', onClick: handleLogout },
  ].filter(Boolean);

  const isMainPage = canManage && (MAIN_TAB_KEYS.includes(safeActiveTab) || ['complaints', 'login_log', 'auto_pull', 'settings'].includes(safeActiveTab));
  const mainPage = isMainPage && (
    <Suspense fallback={PAGE_LOADING}>
      {safeActiveTab === 'overview' && (
        <OverviewView
          vehicles={visibleVehicles}
          allMonths={allMonthsList}
          selectedMonthKey={selectedMonthKey}
          onSelectMonth={handleSelectMonth}
          branches={branches}
          selectedBranch={selectedBranch}
          onSelectBranch={handleSelectBranchState}
          onSelectPerson={(v) => handleSelectPerson(v, 'person')}
        />
      )}
      {safeActiveTab === 'compare' && (
        <CompareView
          vehicles={visibleVehicles}
          allMonths={allMonthsList}
          selectedMonthKey={selectedMonthKey}
          onSelectMonth={handleSelectMonth}
          baseMonthKey={baseMonthKey}
          onSelectBaseMonth={setCompareFrom}
          mode={compareMode}
          onSelectMode={setCompareMode}
          branches={branches}
          selectedBranch={selectedBranch}
          onSelectBranch={handleSelectPersonBranch}
          person={currentSelectedVehicle}
          onSelectPerson={handleSelectPerson}
        />
      )}
      {safeActiveTab === 'person' && (
        <PersonView
          vehicles={visibleVehicles}
          person={currentSelectedVehicle}
          onSelectPerson={handleSelectPerson}
          allMonths={allMonthsList}
          selectedMonthKey={selectedMonthKey}
          onSelectMonth={handleSelectMonth}
          branches={branches}
          selectedBranch={selectedBranch}
          onSelectBranch={handleSelectPersonBranch}
          onShowDetail={() => {
            navigateTab('single');
          }}
          onPrint={setPrintVehicle}
        />
      )}
      {safeActiveTab === 'excellence_annual' && (
        <AnnualExcellenceView selectedBranch={selectedBranch} onSelectBranch={handleSelectBranchState} canSync={canSync} />
      )}
      {safeActiveTab === 'login_log' && <LoginLogView token={currentUser.token} onSignedOut={handleSignedOut} />}
      {safeActiveTab === 'auto_pull' && (
        <AutoPullView currentUser={currentUser} allMonths={allMonthsList} initialMonthKey={selectedMonthKey} onSignedOut={handleSignedOut} />
      )}
      {safeActiveTab === 'settings' && (
        <SettingsView
          currentUser={currentUser}
          onSession={saveSession}
          onSignedOut={handleSignedOut}
          onPendingCount={setPendingUsersCount}
        />
      )}
      {safeActiveTab === 'complaints' && (
        <ComplaintsView
          vehicles={visibleVehicles}
          allMonths={allMonthsList}
          selectedMonthKey={selectedMonthKey}
          onSelectMonth={handleSelectMonth}
          branches={branches}
          selectedBranch={selectedBranch}
          onSelectBranch={handleSelectBranchState}
          onSelectPerson={(v) => handleSelectPerson(v, 'person')}
        />
      )}
    </Suspense>
  );

  const notificationToast = notification && (
    <div role="status" className="fixed bottom-20 md:bottom-4 inset-x-4 md:left-auto z-50 no-print">
      <div className={`p-4 rounded-xl shadow-lg flex items-center gap-3 text-white ${notification.type === 'error' ? 'bg-warn' : 'bg-ink'}`}>
        {notification.type === 'success' ? (
          <CheckCircle2 className="w-5 h-5 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0" />
        )}
        <span className="text-sm font-medium">{notification.msg}</span>
      </div>
    </div>
  );

  // 2. IF MOBILE DEVICE, RENDER MOBILE-OPTIMIZED UI
  if (isMobile) {
    return (
      <>
        {notificationToast}
        <MobileVehicleView
          vehicle={currentSelectedVehicle}
          allVehicles={visibleVehicles}
          currentMonthData={data}
          onSelectVehicle={(v) => handleSelectVehicle(v)}
          currentUser={currentUser}
          onLogout={handleLogout}
          currentMonthLabel={currentMonthObj.label}
          allMonths={allMonthsList}
          selectedMonthKey={selectedMonthKey}
          onSelectMonth={handleSelectMonth}
          onPrint={(v) => setPrintVehicle(v)}
          pendingUsersCount={pendingUsersCount}
          onOpenDataManager={canDeleteData ? () => openDataManager('months') : null}
          onOpenDeleteData={canDeleteData ? () => openDataManager('delete_data') : null}
          onOpenUploadModal={canUpload ? () => setIsUploadNewMonthOpen(true) : null}
          onSync={canSync ? handleRefreshCurrentMonth : null}
          isSyncing={isRefreshing}
          activeTab={mobilePage}
          onChangeTab={handleChangeMobileTab}
          onCopyLink={handleCopyPageLink}
          linkCopied={linkCopied}
          dashboardPage={mainPage}
          branches={branches}
          selectedBranch={selectedBranch}
          onSelectBranch={handleSelectBranchState}
        />

        <Suspense fallback={null}>
          {printVehicle && (
            <VehiclePrintSlip
              vehicle={printVehicle}
              onClose={() => setPrintVehicle(null)}
            />
          )}

          {canUpload && isUploadNewMonthOpen && (
            <UploadNewMonthModal
              onClose={() => setIsUploadNewMonthOpen(false)}
              onMonthAdded={handleMonthAdded}
              currentUser={currentUser}
            />
          )}

          {canDeleteData && isDataManagerOpen && (
            <AdminDataManagerModal
              isOpen={isDataManagerOpen}
              onClose={() => setIsDataManagerOpen(false)}
              currentMonthKey={selectedMonthKey}
              onSelectMonth={handleSelectMonth}
              onOpenUploadModal={() => setIsUploadNewMonthOpen(true)}
              currentUser={currentUser}
              currentMonthData={data}
              initialTab={dataManagerInitialTab}
              onDataChanged={(newKey) => {
                const updated = getAllMonths();
                setAllMonthsList(updated);
                if (newKey !== undefined) {
                  setSelectedMonthState(newKey);
                  setSelectedMonthKey(newKey);
                } else if (!updated.some(m => m.key === selectedMonthKey)) {
                  const fallbackKey = updated[0]?.key || '';
                  setSelectedMonthState(fallbackKey);
                  setSelectedMonthKey(fallbackKey);
                }
              }}
              onSyncAllFromLooker={() => runMasterSync({ silent: false, force: true })}
              onResetToLooker={handleResetToLooker}
              isSyncingLooker={isRefreshing}
              lastSyncTime={lastSyncTime}
            />
          )}
        </Suspense>
      </>
    );
  }

  // 3. IF DESKTOP COMPUTER, RENDER FULL DESKTOP UI
  return (
    <div className="min-h-screen flex flex-col bg-ground text-ink font-sans tabular-nums">
      <Navbar
        activeTab={safeActiveTab}
        onSelectTab={navigateTab}
        onGoHome={goHome}
        currentUser={currentUser}
        reportItems={reportItems}
        accountItems={accountItems}
        pendingCount={pendingUsersCount}
        monthPicker={
          !isMainPage && !(isSelfOnly && !isSelfDetailOpen) && (
            <div className="flex items-center">
              <MonthField label="" months={allMonthsList} value={selectedMonthKey} onChange={handleSelectMonth} />
            </div>
          )
        }
      />

      {notificationToast}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-8 py-8">
        {mainPage}

        {/* TAB 1: SINGLE VEHICLE DRILLDOWN (ใช้ร่วมกันทั้งเจ้าหน้าที่และโหมดดูของตนเองสำหรับ ผปก./พนักงาน) */}
        {isSelfOnly && !isSelfDetailOpen && (
          <Suspense fallback={PAGE_LOADING}>
            <PersonView
              isSelf
              vehicles={visibleVehicles}
              person={currentSelectedVehicle}
              onSelectPerson={handleSelectVehicle}
              allMonths={allMonthsList}
              selectedMonthKey={selectedMonthKey}
              onSelectMonth={handleSelectMonth}
              onShowDetail={() => setIsSelfDetailOpen(true)}
              onPrint={setPrintVehicle}
            />
          </Suspense>
        )}
        {(canManage ? safeActiveTab === 'single' : isSelfDetailOpen) && (
          <button
            type="button"
            onClick={() => (canManage ? navigateTab('person') : setIsSelfDetailOpen(false))}
            className="min-h-11 mb-4 px-4 inline-flex items-center gap-2 rounded-lg border border-edge bg-white font-semibold cursor-pointer hover:bg-ground"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> กลับหน้าสรุป
          </button>
        )}
        {safeActiveTab === 'single' && (canManage || isSelfDetailOpen) && (
          <SingleVehicleView
            vehicles={visibleVehicles}
            selectedVehicleId={currentSelectedVehicle?.id || singleViewCarId}
            onSelectVehicle={(v) => handleSelectVehicle(v)}
            onPrint={(v) => setPrintVehicle(v)}
            currentMonthLabel={currentMonthObj.label}
            isSelfOnly={isSelfOnly}
            currentUserEmpId={currentUser?.empId}
            branchFilter={selectedBranch}
            onBranchFilterChange={handleSelectBranchState}
          />
        )}

        <Suspense fallback={PAGE_LOADING}>
          {/* TAB 3.5: KPI BOARD (36 STANDARD REWARD PERFORMANCE METRICS — MANAGEMENT ONLY) */}
          {canManage && safeActiveTab === 'kpi_board' && (
            <KpiBoardView
              data={data}
              allMonthsList={allMonthsList}
              selectedMonthKey={selectedMonthKey}
              onSelectMonth={handleSelectMonth}
              selectedBranch={selectedBranch}
              onSelectBranch={handleSelectBranchState}
              subTab={kpiSubTab}
              onSelectSubTab={handleSelectKpiSubTab}
              onSelectVehicle={(v) => handleSelectPerson(v, 'person')}
            />
          )}

          {/* TAB 5: BRANCH SUBMISSION AUDIT VIEW (MOVED UNDER SETTINGS ⚙️ — MANAGEMENT ONLY) */}
          {canAudit && safeActiveTab === 'audit' && (
            <div className="space-y-4">
              <BranchSubmissionAuditView
                data={data}
                allMonthsList={allMonthsList}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={handleSelectMonth}
                currentUser={currentUser}
                onOpenUploadModal={() => setIsUploadNewMonthOpen(true)}
                onFilterBranchAndNavigate={(branchName) => {
                  handleSelectBranchState(branchName);
                  navigateTab('person');
                }}
              />
            </div>
          )}

        </Suspense>

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500 no-print">
        <div className="max-w-7xl mx-auto px-4">
          <p>© {new Date().getFullYear()} ระบบตรวจสอบผลคะแนนและรางวัลมาตรฐานจัดส่ง Sprinkle</p>
          <p className="mt-1 text-slate-400">ตรวจสอบเงินรางวัลและวิเคราะห์หัวข้อที่ตกเกณฑ์รายเบอร์รถได้อย่างรวดเร็วและแม่นยำ</p>
        </div>
      </footer>

      {/* Modals */}
      <Suspense fallback={null}>
        {printVehicle && (
          <VehiclePrintSlip
            vehicle={printVehicle}
            onClose={() => setPrintVehicle(null)}
          />
        )}

        {canUpload && isUploadNewMonthOpen && (
          <UploadNewMonthModal
            onClose={() => setIsUploadNewMonthOpen(false)}
            onMonthAdded={handleMonthAdded}
            currentUser={currentUser}
          />
        )}

        {canDeleteData && isDataManagerOpen && (
          <AdminDataManagerModal
            isOpen={isDataManagerOpen}
            onClose={() => setIsDataManagerOpen(false)}
            currentMonthKey={selectedMonthKey}
            onSelectMonth={handleSelectMonth}
            onOpenUploadModal={() => setIsUploadNewMonthOpen(true)}
            currentUser={currentUser}
            currentMonthData={data}
            initialTab={dataManagerInitialTab}
            onDataChanged={(newKey) => {
              const updated = getAllMonths();
              setAllMonthsList(updated);
              if (newKey !== undefined) {
                setSelectedMonthState(newKey);
                setSelectedMonthKey(newKey);
              } else if (!updated.some(m => m.key === selectedMonthKey)) {
                const fallbackKey = updated[0]?.key || '';
                setSelectedMonthState(fallbackKey);
                setSelectedMonthKey(fallbackKey);
              }
            }}
            onSyncAllFromLooker={() => runMasterSync({ silent: false, force: true })}
            onResetToLooker={handleResetToLooker}
            isSyncingLooker={isRefreshing}
            lastSyncTime={lastSyncTime}
          />
        )}
      </Suspense>

    </div>
  );
}
