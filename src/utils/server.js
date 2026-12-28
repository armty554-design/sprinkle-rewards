// Client for the web app in scripts/apps-script/sprinkle-server.gs: admin accounts, office users, group menus, login history
const SERVER_URL =
  import.meta.env?.VITE_LOGIN_LOG_URL ||
  'https://script.google.com/macros/s/AKfycbwftzvXVmZztpDLQApE14XIUmUCnfPu0X-2tBJSDtxn9iJc92-I1GWGz46CmqcHem_6Iw/exec';
const STORAGE_CONFIG = 'sprinkle_server_config';
const CONFIG_TIMEOUT_MS = 8000;

const ERRORS = {
  wrong_password: 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง',
  locked: 'ใส่รหัสผิดหลายครั้ง กรุณารอ 5 นาทีแล้วลองใหม่',
  weak_password: 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัว',
  password_has_emp_id: 'รหัสผ่านต้องไม่มีรหัสพนักงานอยู่ข้างใน',
  same_password: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม',
  bad_emp_id: 'รหัสพนักงานไม่ถูกต้อง ใช้ได้เฉพาะตัวเลขและตัวอักษรอังกฤษ',
  bad_name: 'กรุณาระบุชื่อ',
  last_main_admin: 'ต้องมีแอดมินหลักที่ใช้งานได้อย่างน้อย 1 คน',
  use_change_password: 'เปลี่ยนรหัสของตนเองได้ที่ส่วนรหัสผ่านของฉัน',
  already_set_up: 'ระบบตั้งค่าไปแล้ว กรุณาล็อกอินด้วยรหัสพนักงาน',
  already_pending: 'รหัสพนักงานนี้ส่งคำขอไว้แล้ว กรุณารอแอดมินอนุมัติ',
  already_approved: 'รหัสพนักงานนี้ได้รับอนุมัติแล้ว เข้าสู่ระบบได้ทันที',
  too_many_requests: 'มีคำขอรออนุมัติจำนวนมาก กรุณาติดต่อแอดมิน',
  forbidden: 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้',
  not_found: 'ไม่พบรายการนี้ อาจถูกลบไปแล้ว',
  report_not_set_up: 'ยังไม่ได้ใส่รหัสเข้าเว็บรายงานใน Apps Script (ดูคู่มือหัวข้อ 4.7)',
  report_login_failed: 'เข้าเว็บรายงานไม่ได้ รหัสอาจถูกเปลี่ยน กรุณาแก้ใน Apps Script (ดูคู่มือหัวข้อ 4.7)',
  report_unavailable: 'เว็บรายงานไม่ตอบ กรุณาลองใหม่อีกครั้ง',
  bad_exempt_dates: 'กรุณาใส่วันยกเว้น KPI ให้ครบทั้งวันเริ่มและวันสิ้นสุด',
  signed_out: 'หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่',
  // The script answers this for actions it does not know, which means an older copy is still deployed
  bad_request: 'Apps Script ยังเป็นเวอร์ชันเก่า กรุณาวางโค้ดใหม่แล้วเลือก "เวอร์ชันใหม่"',
  offline: 'เชื่อมต่อ Google Sheet ไม่ได้ กรุณาลองใหม่อีกครั้ง',
};

export const describeServerError = (error) => ERRORS[error] || 'ทำรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';

/** Always resolves to `{ ok, error?, ... }`; a network problem is `error: 'offline'`. */
export async function callServer(action, payload = {}, options = {}) {
  try {
    // A plain-text body keeps this a simple cross-origin request, the only kind Apps Script accepts
    const response = await fetch(SERVER_URL, { method: 'POST', body: JSON.stringify({ ...payload, action }), ...options });
    if (!response.ok) return { ok: false, error: 'offline' };
    return await response.json();
  } catch {
    return { ok: false, error: 'offline' };
  }
}

function readSavedConfig() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_CONFIG)) || {};
  } catch {
    return {};
  }
}

// { needsSetup, groupTabs, approved: [empId], suspended: [empId] }. The last copy is kept for when Google is unreachable.
let config = readSavedConfig();

export const getServerConfig = () => config;

export function updateServerConfig(changes) {
  config = { ...config, ...changes };
  try {
    localStorage.setItem(STORAGE_CONFIG, JSON.stringify(config));
  } catch {
    // Storage full or blocked: the settings still apply until the page is closed
  }
}

export async function refreshServerConfig() {
  const { ok, needsSetup, groupTabs, approved, suspended } = await callServer('config', {}, { signal: AbortSignal.timeout(CONFIG_TIMEOUT_MS) });
  if (ok) updateServerConfig({ needsSetup, groupTabs, approved, suspended });
  return ok;
}

const includesId = (list, empId) => (list || []).some((id) => id.toLowerCase() === String(empId || '').trim().toLowerCase());
export const isApprovedOnServer = (empId) => includesId(config.approved, empId);
export const isSuspended = (empId) => includesId(config.suspended, empId);
