// Who counts as office staff: the official roster, plus people an admin approved (kept in sprinkle-server.gs)
import { OFFICE_STAFF_LIST, findOfficeStaffByEmpId, OFFICE_BRANCH_LIST, OFFICE_POSITION_LIST } from '../data/officeStaffData';
import { normalizeBranchName } from './parser.js';

export { findOfficeStaffByEmpId, OFFICE_BRANCH_LIST, OFFICE_POSITION_LIST };

// Approvals made before they moved to the server; they only ever applied to the browser they were made in
const STORAGE_OLD_USERS = 'sprinkle_registered_users';

const EXECUTIVE_POSITIONS = new Set([
  'กรรมการบริหาร',
  'ผู้ช่วยกรรมการบริหาร',
  'ผู้อำนวยการฝ่ายบริการจัดส่ง',
  'รองผู้อำนวยการฝ่ายบริการจัดส่ง',
  'ผู้ช่วยผู้อำนวยการฝ่ายบริการจัดส่ง',
  'ผู้จัดการเขต',
]);

// Executive access comes only from the official roster, never from a self-typed registration position
const toRosterUser = (staff) => ({
  ...staff,
  role: EXECUTIVE_POSITIONS.has(String(staff.position || '').trim()) ? 'executive' : 'office',
});

function readOldApprovals() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_OLD_USERS));
    return Array.isArray(saved) ? saved.filter((u) => u?.empId && u.status === 'approved') : [];
  } catch {
    return [];
  }
}

export function findOfficeUser(empId) {
  const wanted = String(empId || '').trim().toLowerCase();
  const onRoster = OFFICE_STAFF_LIST.find((staff) => staff.empId.toLowerCase() === wanted);
  if (onRoster) return toRosterUser(onRoster);
  const old = readOldApprovals().find((u) => u.empId.toLowerCase() === wanted);
  return old ? { ...old, branch: normalizeBranchName(old.branch), role: 'office' } : null;
}
