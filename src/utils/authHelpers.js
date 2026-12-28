// Centralized authentication, role-resolution, and RBAC isolation helpers
import { getServerConfig, isSuspended } from './server.js';

export const AUTH_SESSION_VERSION = 3;

// Menus an admin can turn on or off per group (saved in sprinkle-server.gs, which holds the same keys)
export const GROUP_TABS = [
  { key: 'compare', label: 'เปรียบเทียบ' },
  { key: 'excellence_annual', label: 'ยอดเยี่ยมประจำปี' },
  { key: 'kpi_board', label: 'KPI 36 หัวข้อ' },
  { key: 'complaints', label: 'ข้อร้องเรียน' },
  { key: 'audit', label: 'ตรวจบันทึกข้อมูล' },
];
const BASIC_TABS = ['overview', 'person', 'single'];
const ALL_GROUP_TABS = GROUP_TABS.map((tab) => tab.key);

// Rights a main admin can give to other admins (the server checks the last three)
export const ADMIN_PERMISSIONS = [
  { key: 'uploadData', label: 'เพิ่มข้อมูล' },
  { key: 'deleteData', label: 'จัดการและลบข้อมูล' },
  { key: 'approveUsers', label: 'อนุมัติผู้ใช้' },
  { key: 'viewLog', label: 'ดูประวัติการเข้าใช้งาน' },
  { key: 'manageSettings', label: 'ตั้งค่าสิทธิ์กลุ่ม' },
];

const SELF_ONLY_ACCESS = { label: 'พี่สปริงเคิล', tabs: ['single'], permissions: [], homeTab: 'single' };
const OFFICE_ACCESS = {
  label: 'ออฟฟิศ',
  group: 'office',
  groupTabs: ALL_GROUP_TABS,
  permissions: ['syncData', 'uploadData'],
  homeTab: 'overview',
};

// Single source of truth for what each role can open and do. Buttons are hidden (not disabled) when a
// role lacks the tab or permission, so change access here rather than in individual components.
// `groupTabs` are the defaults until an admin saves other menus for the group.
const ROLE_ACCESS = {
  admin: { label: 'แอดมิน', homeTab: 'overview' },
  executive: {
    label: 'ผู้บริหาร',
    group: 'executive',
    groupTabs: ALL_GROUP_TABS.filter((tab) => tab !== 'audit'),
    permissions: ['syncData'],
    homeTab: 'overview',
  },
  office: OFFICE_ACCESS,
  supervisor: OFFICE_ACCESS,
  contractor: SELF_ONLY_ACCESS,
  driver: SELF_ONLY_ACCESS,
};

/** Menus currently open to a group ('office' or 'executive') besides the basic ones. */
export function getGroupTabs(group) {
  return getServerConfig().groupTabs?.[group] || ROLE_ACCESS[group].groupTabs;
}

function getRoleAccess(user) {
  return (user && Object.hasOwn(ROLE_ACCESS, user.role) && ROLE_ACCESS[user.role]) || SELF_ONLY_ACCESS;
}

export function isSelfOnlyRole(user) {
  return user?.role === 'contractor' || user?.role === 'driver';
}

export function isManagementRole(user) {
  return (
    user?.role === 'admin' ||
    user?.role === 'executive' ||
    user?.role === 'supervisor' ||
    user?.role === 'office'
  );
}

export function getAllowedTabs(user) {
  if (user?.role === 'admin') {
    return [
      ...BASIC_TABS,
      ...ALL_GROUP_TABS,
      'settings',
      ...(hasPermission(user, 'viewLog') ? ['login_log'] : []),
      ...(hasPermission(user, 'uploadData') ? ['auto_pull'] : []),
    ];
  }
  const access = getRoleAccess(user);
  return access.group ? [...BASIC_TABS, ...getGroupTabs(access.group)] : access.tabs;
}

export function hasPermission(user, permission) {
  if (user?.role === 'admin') return permission === 'syncData' || Boolean(user.permissions?.includes(permission));
  return getRoleAccess(user).permissions.includes(permission);
}

export function getAccessLabel(user) {
  return getRoleAccess(user).label;
}

/** First page after login. */
export function getHomeTab(user) {
  return getRoleAccess(user).homeTab;
}

export function canAccessTab(user, tabKey) {
  return getAllowedTabs(user).includes(tabKey);
}

export function isValidSessionUser(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.sessionVersion !== AUTH_SESSION_VERSION) return false;
  const empId = String(user.empId || '').trim();
  if (!empId) return false;
  // Admin sessions from before admins had their own accounts carry no token and must sign in again
  if (user.role === 'admin' && !user.token) return false;
  return (
    user.role === 'admin' ||
    user.role === 'executive' ||
    user.role === 'supervisor' ||
    user.role === 'office' ||
    user.role === 'contractor' ||
    user.role === 'driver'
  );
}

export function filterVehiclesForUser(vehicles = [], user) {
  if (!Array.isArray(vehicles)) return [];
  if (!user) return [];
  if (isManagementRole(user)) return vehicles;
  if (isSelfOnlyRole(user)) {
    const myEmpId = String(user.empId || '').trim();
    if (!myEmpId) return [];
    return vehicles.filter(
      (v) => String(v?.general?.empId || '').trim() === myEmpId
    );
  }
  return [];
}

export function resolveVehiclePositionRole(vehicle) {
  const pos = String(vehicle?.general?.position || '').trim();
  const carType = String(vehicle?.general?.carType || '').trim();
  if (pos === 'ผู้ประกอบการ' || pos === 'พี่สปริงเคิล' || carType.includes('ผปก')) {
    return { role: 'contractor', roleLabel: 'ผู้ประกอบการ (ผปก.)' };
  }
  return { role: 'driver', roleLabel: 'พนักงานขับรถ' };
}

function* iterateMonthVehicleListsLazily(currentVehicles = [], allMonths = [], parseCSVFn) {
  if (Array.isArray(currentVehicles) && currentVehicles.length > 0) {
    yield currentVehicles;
  }
  if (Array.isArray(allMonths) && typeof parseCSVFn === 'function') {
    for (const m of allMonths) {
      if (!m?.csv) continue;
      try {
        const parsed = parseCSVFn(m);
        const list = parsed?.vehicles;
        if (Array.isArray(list) && list.length > 0 && list !== currentVehicles) {
          yield list;
        }
      } catch {
        // Ignore unparseable month blobs during credential scan
      }
    }
  }
}

export function toOfficeSession({ empId, fullName, name, position, branch, role }) {
  return {
    role: role === 'executive' ? 'executive' : 'office',
    empId,
    name: fullName || name,
    title: `${position || 'เจ้าหน้าที่จัดการ'} (${branch || 'สนญ.'})`,
    branch,
    sessionVersion: AUTH_SESSION_VERSION,
  };
}

export function toAdminSession({ token, admin }) {
  return {
    role: 'admin',
    empId: admin.empId,
    name: admin.name,
    title: admin.isMain ? 'แอดมินหลัก' : '',
    isMain: admin.isMain,
    permissions: admin.permissions,
    token,
    sessionVersion: AUTH_SESSION_VERSION,
  };
}

/** Office and executive accounts can be suspended by an admin; drivers always keep access to their own page. */
export const isSuspendedUser = (user) =>
  isManagementRole(user) && user.role !== 'admin' && isSuspended(user.empId);

/**
 * Resolves login strictly by Employee ID (`empId`), NEVER by `carCode` and NEVER via weak hardcoded backdoors.
 * Checks already-parsed `currentVehicles` FIRST (0ms, zero CSV re-parse) before lazily scanning older months.
 */
export function resolveLoginCredential({
  inputId,
  currentVehicles = [],
  allMonths = [],
  officeUser = null,
  parseCSVFn,
}) {
  const query = String(inputId || '').trim();
  if (!query) {
    return { status: 'error', message: 'กรุณาระบุรหัสพนักงาน' };
  }

  // Explicitly require password challenge if 'admin' is typed; never allow passwordless backdoors
  if (query.toLowerCase() === 'admin') {
    return { status: 'require_admin_password' };
  }

  // 1. Office staff on the roster, or approved by an admin
  if (officeUser) return { status: 'ok', user: toOfficeSession(officeUser) };

  // 2. Check current vehicles first (instant, 0 CSV parses), then scan older months lazily only if not found
  const matchSupervisorInList = (list) => {
    const sup = list.find(
      (v) =>
        String(v?.general?.supervisorLogisticsId || '').trim() === query ||
        String(v?.general?.supervisorAdminId || '').trim() === query
    );
    if (!sup) return null;
    const isLogistics = String(sup.general.supervisorLogisticsId || '').trim() === query;
    return {
      status: 'ok',
      user: {
        role: 'supervisor',
        empId: query,
        name: isLogistics ? sup.general.supervisorLogisticsName : sup.general.supervisorAdminName,
        title: isLogistics ? 'หัวหน้าโลจิสติกส์' : 'หัวหน้าธุรการ',
        branch: sup.general.branch || '',
        sessionVersion: AUTH_SESSION_VERSION,
      },
    };
  };

  const matchEmployeeInList = (list) => {
    const matched = list.find(
      (v) => String(v?.general?.empId || '').trim() === query
    );
    if (!matched) return null;
    const { role, roleLabel } = resolveVehiclePositionRole(matched);
    return {
      status: 'ok',
      user: {
        role,
        roleLabel,
        empId: String(matched.general.empId).trim(),
        name: matched.general.fullName,
        position: matched.general.position || '',
        carType: matched.general.carType || '',
        branch: matched.general.branch || '',
        sessionVersion: AUTH_SESSION_VERSION,
      },
    };
  };

  // Fast path: check already-parsed current month first for both supervisor and employee!
  if (Array.isArray(currentVehicles) && currentVehicles.length > 0) {
    const supNow = matchSupervisorInList(currentVehicles);
    if (supNow) return supNow;
    const empNow = matchEmployeeInList(currentVehicles);
    if (empNow) return empNow;
  }

  // Fallback path (only for employees/supervisors absent from current month): lazily inspect historical months
  const parseHelper = (m) => {
    if (typeof parseCSVFn !== 'function' || !m?.csv) return null;
    const res = parseCSVFn(m);
    if (res?.vehicles?.length) return res;
    return parseCSVFn(m.csv);
  };

  for (const list of iterateMonthVehicleListsLazily([], allMonths, parseHelper)) {
    const supResult = matchSupervisorInList(list);
    if (supResult) return supResult;
  }

  for (const list of iterateMonthVehicleListsLazily([], allMonths, parseHelper)) {
    const empResult = matchEmployeeInList(list);
    if (empResult) return empResult;
  }

  return {
    status: 'error',
    message: 'ไม่พบรหัสพนักงานนี้ในระบบ (กรุณาตรวจสอบรหัสพนักงานของท่าน)',
  };
}
