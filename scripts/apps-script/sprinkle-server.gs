/**
 * ที่เก็บกลางของเว็บ Sprinkle Delivery Rewards: รหัสผ่านและสิทธิ์แอดมิน คำขอสมัคร และประวัติการเข้าใช้งาน
 * วิธีติดตั้งอยู่ในหัวข้อ 4.6 ของ docs/USER_MANUAL.md
 *
 * ตั้งแอดมินหลักคนแรก: ตรวจ FIRST_ADMIN ด้านล่าง เลือกฟังก์ชัน createFirstAdmin กด "เรียกใช้" แล้วดูรหัสชั่วคราวในบันทึกการดำเนินการ
 * ถ้าแอดมินหลักลืมรหัสผ่านทุกคน: เลือกฟังก์ชัน resetMainAdminPasswords ด้านบน กด "เรียกใช้" แล้วดูรหัสชั่วคราวในบันทึกการดำเนินการ
 */

const FIRST_ADMIN = { empId: '171938', name: 'นาย วุฒิชัย จีปน' };

// SHA-256 of the shared "admin" password. It only opens the first-time setup, and stops working once an admin exists.
const SETUP_PASSWORD_SHA256 = '9cf2d1aae79b5cc5c0c52621f86c7bb6c9353830b89e536b08aff50151927ef5';

const PERMISSIONS = {
  uploadData: 'เพิ่มข้อมูล',
  deleteData: 'จัดการและลบข้อมูล',
  approveUsers: 'อนุมัติผู้ใช้',
  viewLog: 'ดูประวัติการเข้าใช้งาน',
  manageSettings: 'ตั้งค่าสิทธิ์กลุ่ม',
};
const GROUPS = { office: 'ออฟฟิศ', executive: 'ผู้บริหาร' };
const GROUP_TABS = {
  compare: 'เปรียบเทียบ',
  excellence_annual: 'ยอดเยี่ยมประจำปี',
  kpi_board: 'KPI 36 หัวข้อ',
  complaints: 'ข้อร้องเรียน',
  audit: 'ตรวจบันทึกข้อมูล',
};

const LOG = { name: 'ประวัติการเข้าใช้งาน', headers: ['เวลา', 'เหตุการณ์', 'รหัสพนักงาน', 'ชื่อ', 'กลุ่มผู้ใช้', 'สาขา', 'อุปกรณ์'] };
const USERS = { name: 'ผู้ใช้ออฟฟิศ', headers: ['รหัสพนักงาน', 'ชื่อ', 'ตำแหน่ง', 'สาขา', 'สถานะ', 'วันที่สมัคร', 'วันที่พิจารณา', 'ผู้พิจารณา', 'เหตุผล'] };
const ON_TIME_HEADERS = ['เบอร์รถ', 'งานที่ทำรายการผ่าน tablet', 'จัดส่งตรงเวลา', '% จัดส่งตรงเวลา', 'ยกเว้นตั้งแต่', 'ยกเว้นถึง', 'ดึงเมื่อ', 'ผู้ดึง'];
const onTimeTable = (monthKey) => ({ name: '1.1_' + monthKey, headers: ON_TIME_HEADERS });
const CHANGES = { name: 'ประวัติการตั้งค่า', headers: ['เวลา', 'ผู้แก้ไข', 'รายการ'] };

const MAX_ROWS_RETURNED = 2000;
const MAX_PENDING = 300;
const MIN_PASSWORD_LENGTH = 6;
const SESSION_DAYS = 7;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_SECONDS = 300;
const MAX_CARS = 900; // A new sheet has 1,000 rows
const REPORT_SITE = 'https://customreport.sprinkle-th.work';
const ON_TIME_REPORT = 'delivery_on_time_car_code';
const CARS_PER_REPORT = 6; // The report form has six car-code boxes; each matches every car starting with that text
const EMP_ID = /^[A-Za-z0-9_-]{2,20}$/;

// Actions anyone can call. Everything else needs a signed-in admin.
const PUBLIC_ACTIONS = { add: addVisit, config: getConfig, lookup: lookupUser, register: registerUser, login: login, setup: setupFirstAdmin };
// Actions for signed-in admins, with the permission each one needs (null = any admin, 'main' = main admins only)
const ADMIN_ACTIONS = {
  me: [null, describeMe],
  changePassword: [null, changePassword],
  listLog: ['viewLog', listVisits],
  pullOnTime: ['uploadData', pullOnTime],
  saveOnTime: ['uploadData', saveOnTime],
  getOnTime: ['uploadData', getOnTime],
  listUsers: ['approveUsers', listUsers],
  saveUser: ['approveUsers', saveUser],
  saveGroupTabs: ['manageSettings', saveGroupTabs],
  listChanges: ['manageSettings', listChanges],
  listAdmins: ['main', listAdmins],
  saveAdmin: ['main', saveAdmin],
  resetAdminPassword: ['main', resetAdminPassword],
  removeAdmin: ['main', removeAdmin],
};

// These wait on another website and change nothing here, so they must not hold the lock everyone else needs
const UNLOCKED_ACTIONS = ['pullOnTime'];

function doPost(e) {
  let result;
  const lock = LockService.getScriptLock();
  try {
    const request = JSON.parse(e.postData.contents);
    if (UNLOCKED_ACTIONS.indexOf(request.action) < 0) lock.waitLock(20000);
    result = handle(request);
    SpreadsheetApp.flush();
  } catch (error) {
    result = fail(error && error.code ? error.code : 'server_error');
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function handle(request) {
  const action = String(request.action || '');
  if (Object.prototype.hasOwnProperty.call(PUBLIC_ACTIONS, action)) return PUBLIC_ACTIONS[action](request);
  if (!Object.prototype.hasOwnProperty.call(ADMIN_ACTIONS, action)) return fail('bad_request');

  const admin = readSession(request.token);
  if (!admin) return fail('signed_out');
  if (admin.mustChange && action !== 'changePassword') return fail('must_change_password');
  const [needed, run] = ADMIN_ACTIONS[action];
  if (needed === 'main' ? !admin.isMain : needed && !can(admin, needed)) return fail('forbidden');
  return run(request, admin);
}

// ---------- รหัสผ่านและการเข้าสู่ระบบของแอดมิน ----------

function login(request) {
  const empId = String(request.empId || '').trim();
  const password = String(request.password || '');
  if (!EMP_ID.test(empId) || !password) return fail('wrong_password');

  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + empId.toLowerCase();
  const failed = Number(cache.get(failKey)) || 0;
  if (failed >= MAX_FAILED_LOGINS) return fail('locked');

  const isSetup = empId.toLowerCase() === 'admin' && needsSetup();
  const admin = isSetup ? null : getAdmin(empId);
  const isCorrect = isSetup ? sha256(password) === SETUP_PASSWORD_SHA256 : Boolean(admin) && isPasswordOf(admin, password);
  if (!isCorrect) {
    cache.put(failKey, String(failed + 1), LOCKOUT_SECONDS);
    return fail('wrong_password');
  }
  cache.remove(failKey);
  if (isSetup) return { ok: true, needsSetup: true };
  return { ok: true, token: createSession(admin), admin: publicAdmin(admin) };
}

/** ใช้ได้ครั้งเดียว ตอนยังไม่มีแอดมินในระบบ */
function setupFirstAdmin(request) {
  if (!needsSetup()) return fail('already_set_up');
  const check = login({ empId: 'admin', password: request.setupPassword });
  if (!check.ok) return check;
  const empId = readEmpId(request.empId);
  const password = readNewPassword(request.password, empId);
  if (sha256(password) === SETUP_PASSWORD_SHA256) return fail('same_password');
  const admin = { empId: empId, name: readName(request.name), isMain: true, permissions: [], mustChange: false };
  setPassword(admin, password);
  saveAdminRecord(admin);
  recordChange(admin, 'ตั้งค่าระบบครั้งแรก และเป็นแอดมินหลัก');
  return { ok: true, token: createSession(admin), admin: publicAdmin(admin) };
}

function changePassword(request, admin) {
  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + admin.empId.toLowerCase();
  const failed = Number(cache.get(failKey)) || 0;
  if (failed >= MAX_FAILED_LOGINS) return fail('locked');
  if (!isPasswordOf(admin, String(request.oldPassword || ''))) {
    cache.put(failKey, String(failed + 1), LOCKOUT_SECONDS);
    return fail('wrong_password');
  }
  const password = readNewPassword(request.password, admin.empId);
  if (isPasswordOf(admin, password)) return fail('same_password');
  cache.remove(failKey);
  setPassword(admin, password);
  admin.mustChange = false;
  saveAdminRecord(admin);
  recordChange(admin, 'เปลี่ยนรหัสผ่านของตนเอง');
  return { ok: true, token: createSession(admin), admin: publicAdmin(admin) };
}

function describeMe(request, admin) {
  return { ok: true, admin: publicAdmin(admin), pendingCount: can(admin, 'approveUsers') ? countPending() : 0 };
}

// ---------- รายชื่อแอดมิน ----------

function listAdmins() {
  return { ok: true, admins: getAdmins().map(publicAdmin) };
}

function saveAdmin(request, by) {
  const empId = readEmpId(request.empId);
  if (empId.toLowerCase() === 'admin') return fail('bad_emp_id');
  const existing = getAdmin(empId);
  const isMain = request.isMain === true;
  if (existing && existing.isMain && !isMain && isLastMain(existing)) return fail('last_main_admin');

  const admin = existing || { empId: empId };
  admin.name = readName(request.name);
  admin.isMain = isMain;
  admin.permissions = Object.keys(PERMISSIONS).filter((key) => Array.isArray(request.permissions) && request.permissions.indexOf(key) >= 0);
  const temporaryPassword = existing ? null : setTemporaryPassword(admin);
  saveAdminRecord(admin);
  const rights = isMain ? 'แอดมินหลัก' : admin.permissions.map((key) => PERMISSIONS[key]).join(', ') || 'ไม่มีสิทธิ์เพิ่ม';
  recordChange(by, (existing ? 'แก้สิทธิ์แอดมิน ' : 'เพิ่มแอดมิน ') + admin.name + ' (' + admin.empId + '): ' + rights);
  return { ok: true, admins: getAdmins().map(publicAdmin), temporaryPassword: temporaryPassword };
}

function resetAdminPassword(request, by) {
  const admin = getAdmin(request.empId);
  if (!admin) return fail('not_found');
  if (admin.empId === by.empId) return fail('use_change_password');
  const temporaryPassword = setTemporaryPassword(admin);
  saveAdminRecord(admin);
  recordChange(by, 'ตั้งรหัสผ่านชั่วคราวให้ ' + admin.name + ' (' + admin.empId + ')');
  return { ok: true, admins: getAdmins().map(publicAdmin), temporaryPassword: temporaryPassword };
}

function removeAdmin(request, by) {
  const admin = getAdmin(request.empId);
  if (!admin) return fail('not_found');
  if (admin.isMain && isLastMain(admin)) return fail('last_main_admin');
  store().deleteProperty(adminKey(admin.empId));
  recordChange(by, 'ถอนแอดมิน ' + admin.name + ' (' + admin.empId + ')');
  return { ok: true, admins: getAdmins().map(publicAdmin) };
}

// 2 ฟังก์ชันนี้เรียกจากหน้า Apps Script เท่านั้น เว็บเรียกไม่ได้

function createFirstAdmin() {
  if (!needsSetup()) {
    Logger.log('มีแอดมินอยู่แล้ว ถ้าลืมรหัสผ่านให้ใช้ resetMainAdminPasswords');
    return;
  }
  saveAdminRecord({ empId: FIRST_ADMIN.empId, name: FIRST_ADMIN.name, isMain: true, permissions: [] });
  resetMainAdminPasswords();
}

function resetMainAdminPasswords() {
  getAdmins().filter((admin) => admin.isMain).forEach((admin) => {
    const temporaryPassword = setTemporaryPassword(admin);
    saveAdminRecord(admin);
    CacheService.getScriptCache().remove('fail_' + admin.empId.toLowerCase());
    recordChange({ name: 'เจ้าของชีต', empId: '-' }, 'ตั้งรหัสผ่านชั่วคราวให้ ' + admin.name + ' (' + admin.empId + ')');
    Logger.log(admin.name + ' (' + admin.empId + ') รหัสผ่านชั่วคราว: ' + temporaryPassword);
  });
}

// ---------- ผู้ใช้ออฟฟิศและสิทธิ์กลุ่ม ----------

/** ข้อมูลที่หน้าเว็บต้องรู้ก่อนล็อกอิน มีแค่รหัสพนักงาน ไม่มีชื่อ */
function getConfig() {
  const users = readUsers();
  const idsWith = (status) => users.filter((user) => user.status === status).map((user) => user.empId);
  return { ok: true, needsSetup: needsSetup(), groupTabs: getGroupTabs(), approved: idsWith('approved'), suspended: idsWith('rejected') };
}

function lookupUser(request) {
  const user = findUser(request.empId);
  if (!user) return { ok: true, user: null };
  return { ok: true, user: { empId: user.empId, name: user.name, position: user.position, branch: user.branch, status: user.status, reason: user.reason } };
}

function registerUser(request) {
  const empId = readEmpId(request.empId);
  const existing = findUser(empId);
  if (existing && existing.status !== 'rejected') return fail('already_' + existing.status);
  if (countPending() >= MAX_PENDING) return fail('too_many_requests');
  const user = { empId: empId, name: readName(request.name), position: clean(request.position), branch: clean(request.branch), status: 'pending', requestedAt: now() };
  writeUser(user, existing);
  return { ok: true };
}

function listUsers() {
  return { ok: true, users: readUsers().map(withoutRow) };
}

function saveUser(request, by) {
  const empId = readEmpId(request.empId);
  if (['approved', 'rejected', 'removed'].indexOf(request.status) < 0) return fail('bad_request');
  const existing = findUser(empId);
  const label = { approved: 'อนุมัติผู้ใช้ ', rejected: 'ระงับหรือปฏิเสธผู้ใช้ ', removed: 'ลบรายการผู้ใช้ ' }[request.status];

  if (request.status === 'removed') {
    if (!existing) return fail('not_found');
    openSheet(USERS).deleteRow(existing.row);
    recordChange(by, label + existing.name + ' (' + empId + ')');
    return listUsers();
  }
  const user = {
    empId: empId,
    name: readName(request.name || (existing && existing.name)),
    position: clean(request.position || (existing && existing.position)),
    branch: clean(request.branch || (existing && existing.branch)),
    status: request.status,
    requestedAt: (existing && existing.requestedAt) || now(),
    decidedAt: now(),
    decidedBy: by.name,
    reason: request.status === 'rejected' ? clean(request.reason) : '',
  };
  writeUser(user, existing);
  recordChange(by, label + user.name + ' (' + empId + ')');
  return listUsers();
}

function saveGroupTabs(request, by) {
  const wanted = request.groupTabs || {};
  const groupTabs = {};
  Object.keys(GROUPS).forEach((group) => {
    groupTabs[group] = Object.keys(GROUP_TABS).filter((tab) => Array.isArray(wanted[group]) && wanted[group].indexOf(tab) >= 0);
  });
  store().setProperty('group_tabs', JSON.stringify(groupTabs));
  const summary = Object.keys(GROUPS).map((group) => GROUPS[group] + ' = ' + (groupTabs[group].map((tab) => GROUP_TABS[tab]).join(', ') || 'เมนูพื้นฐาน'));
  recordChange(by, 'ตั้งเมนูของกลุ่ม: ' + summary.join(' | '));
  return { ok: true, groupTabs: groupTabs };
}

function getGroupTabs() {
  const saved = store().getProperty('group_tabs');
  return saved ? JSON.parse(saved) : null;
}

// ---------- ข้อ 1.1 จัดส่งตรงเวลา ----------

/** ล็อกอินเว็บรายงานแล้วส่งไฟล์ .xls กลับให้หน้าเว็บอ่าน เพราะ Apps Script เปิดไฟล์ .xls เองไม่ได้ */
function pullOnTime(request) {
  const monthKey = readMonthKey(request.monthKey);
  const exempt = readExemptDates(request);
  const cars = request.cars;
  if (!Array.isArray(cars) || !cars.length || cars.length > 30 || !cars.every((car) => /^\d{1,2}$/.test(car))) return fail('bad_request');

  const [year, month] = monthKey.split('-').map(Number);
  const lastDay = new Date(year - 543, month, 0).getDate();
  const monthText = ('0' + month).slice(-2) + '/' + (year - 543);
  const forms = [];
  for (let i = 0; i < cars.length; i += CARS_PER_REPORT) {
    const part = cars.slice(i, i + CARS_PER_REPORT);
    forms.push({
      uri: ON_TIME_REPORT,
      fromDate: '01/' + monthText,
      toDate: lastDay + '/' + monthText,
      carCode: part[0],
      carTwo: part[1] || '',
      carThree: part[2] || '',
      carFour: part[3] || '',
      carFive: part[4] || '',
      carSix: part[5] || '',
      exempfromDate: toReportDate(exempt.from),
      exemptoDate: toReportDate(exempt.to),
    });
  }
  return { ok: true, files: downloadReports(ON_TIME_REPORT, forms) };
}

function saveOnTime(request, by) {
  const monthKey = readMonthKey(request.monthKey);
  const rows = request.rows;
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_CARS) return fail('bad_request');
  const values = rows.map((row) => {
    const isNumber = (value) => typeof value === 'number' && isFinite(value) && value >= 0;
    if (!/^[0-9A-Za-z]{3,10}$/.test(row.car) || !isNumber(row.jobs) || !isNumber(row.onTime)) reject('bad_request');
    if (row.percent !== null && !(isNumber(row.percent) && row.percent <= 100)) reject('bad_request');
    const exempt = readExemptDates(row);
    return [row.car, row.jobs, row.onTime, row.percent === null ? '' : row.percent.toFixed(2), exempt.from, exempt.to, clean(row.pulledAt), clean(row.pulledBy)];
  });

  const sheet = openSheet(onTimeTable(monthKey));
  const oldRows = sheet.getLastRow() - 1;
  sheet.getRange(2, 1, values.length, ON_TIME_HEADERS.length).setNumberFormat('@').setValues(values);
  if (oldRows > values.length) sheet.getRange(values.length + 2, 1, oldRows - values.length, ON_TIME_HEADERS.length).clearContent();
  recordChange(by, 'ดึงข้อมูลข้อ 1.1 เดือน ' + monthKey + ' (' + clean(request.scope) + ')');
  return { ok: true };
}

function getOnTime(request) {
  const table = onTimeTable(readMonthKey(request.monthKey));
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(table.name)) return { ok: true, rows: [] };
  const rows = readRows(table)
    .filter(({ values }) => values[0])
    .map(({ values: [car, jobs, onTime, percent, exemptFrom, exemptTo, pulledAt, pulledBy] }) => ({
      car, jobs: Number(jobs), onTime: Number(onTime), percent: percent === '' ? null : Number(percent), exemptFrom, exemptTo, pulledAt, pulledBy,
    }));
  return { ok: true, rows: rows };
}

function readMonthKey(value) {
  return /^25\d{2}-(0[1-9]|1[0-2])$/.test(value) ? value : reject('bad_request');
}

/** วันที่แบบ 2026-09-26 ต้องใส่ทั้งคู่หรือเว้นว่างทั้งคู่ */
function readExemptDates(source) {
  const from = String(source.exemptFrom || '');
  const to = String(source.exemptTo || '');
  if (!from && !to) return { from: '', to: '' };
  const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text);
  return isDate(from) && isDate(to) && from <= to ? { from: from, to: to } : reject('bad_exempt_dates');
}

const toReportDate = (date) => date.split('-').reverse().join('/');

// ---------- เว็บรายงาน customreport ----------

/**
 * เรียกจากหน้า Apps Script หนึ่งครั้งหลังใส่ REPORT_USER และ REPORT_PASSWORD ในคุณสมบัติของสคริปต์
 * เพื่ออนุญาตให้สคริปต์ติดต่อเว็บภายนอก และตรวจว่ารหัสใช้ได้
 */
function testReportLogin() {
  try {
    openReport(ON_TIME_REPORT);
    Logger.log('ล็อกอินเว็บรายงานได้แล้ว');
  } catch (error) {
    Logger.log(error.code === 'report_not_set_up' ? 'ยังไม่ได้ใส่ REPORT_USER หรือ REPORT_PASSWORD' : 'ล็อกอินไม่สำเร็จ: ' + error.message);
  }
}

function downloadReports(report, forms) {
  const page = openReport(report);
  const responses = fetchSite(forms.map((form) => ({
    url: REPORT_SITE + '/customsql/excel/report',
    method: 'post',
    payload: Object.assign({ _csrf: page.csrf }, form),
    headers: { Cookie: page.cookie },
  })));
  return responses.map((response) => {
    const type = String(response.getHeaders()['Content-Type'] || '');
    if (response.getResponseCode() !== 200 || type.indexOf('excel') < 0) reject('report_unavailable');
    return Utilities.base64Encode(response.getContent());
  });
}

/** ล็อกอินแล้วเปิดหน้ารายงาน คืน cookie และรหัส csrf ที่ต้องส่งไปพร้อมคำขอไฟล์ */
function openReport(report) {
  const user = store().getProperty('REPORT_USER');
  const password = store().getProperty('REPORT_PASSWORD');
  if (!user || !password) reject('report_not_set_up');

  const cookies = {};
  const visit = (path, options) => {
    const headers = { Cookie: Object.keys(cookies).map((name) => name + '=' + cookies[name]).join('; ') };
    const response = fetchSite([Object.assign({ url: REPORT_SITE + path, headers: headers }, options)])[0];
    [].concat(response.getAllHeaders()['Set-Cookie'] || []).forEach((line) => {
      const [, name, value] = line.match(/^([^=;]+)=([^;]*)/) || [];
      if (name) cookies[name] = value;
    });
    return response;
  };
  const readCsrf = (response) => {
    const found = response.getContentText().match(/name="_csrf" (?:value|content)="([^"]+)"/);
    return found ? found[1] : reject('report_unavailable');
  };

  const csrf = readCsrf(visit('/login.html'));
  visit('/login.html', { method: 'post', payload: { _csrf: csrf, username: user, password: password } });
  const page = visit('/customsql/report/' + report);
  // A failed login is sent back to the login page
  if (page.getResponseCode() === 302) reject('report_login_failed');
  if (page.getResponseCode() !== 200) reject('report_unavailable');
  return { csrf: readCsrf(page), cookie: Object.keys(cookies).map((name) => name + '=' + cookies[name]).join('; ') };
}

function fetchSite(requests) {
  try {
    return UrlFetchApp.fetchAll(requests.map((request) => Object.assign({ followRedirects: false, muteHttpExceptions: true }, request)));
  } catch (error) {
    // Shown only by testReportLogin; the web page gets the code
    Logger.log(error.message);
    return reject('report_unavailable');
  }
}

// ---------- ประวัติ ----------

function addVisit(request) {
  const entry = request.entry || {};
  if (!EMP_ID.test(String(entry.empId || '').trim()) || ['login', 'open'].indexOf(entry.event) < 0) return fail('bad_request');
  appendTo(LOG, [now(), entry.event, entry.empId, entry.name, entry.role, entry.branch, entry.device]);
  return { ok: true };
}

function listVisits() {
  const entries = readRows(LOG).map(({ values: [time, event, empId, name, role, branch, device] }) => ({ time, event, empId, name, role, branch, device }));
  return { ok: true, entries: entries.reverse() };
}

function listChanges() {
  return { ok: true, changes: readRows(CHANGES).map(({ values: [time, by, text] }) => ({ time, by, text })).reverse() };
}

function recordChange(by, text) {
  appendTo(CHANGES, [now(), by.name + ' (' + by.empId + ')', text]);
}

// ---------- ส่วนช่วย: แอดมิน ----------

function store() {
  return PropertiesService.getScriptProperties();
}

const adminKey = (empId) => 'admin_' + String(empId).trim().toLowerCase();

function getAdmin(empId) {
  const saved = store().getProperty(adminKey(empId));
  return saved ? JSON.parse(saved) : null;
}

function getAdmins() {
  const all = store().getProperties();
  return Object.keys(all).filter((key) => key.indexOf('admin_') === 0).sort().map((key) => JSON.parse(all[key]));
}

function saveAdminRecord(admin) {
  store().setProperty(adminKey(admin.empId), JSON.stringify(admin));
}

const needsSetup = () => getAdmins().length === 0;
const isLastMain = (admin) => !getAdmins().some((other) => other.isMain && !other.mustChange && other.empId !== admin.empId);
const can = (admin, permission) => admin.isMain || admin.permissions.indexOf(permission) >= 0;

function publicAdmin(admin) {
  return {
    empId: admin.empId,
    name: admin.name,
    isMain: admin.isMain,
    permissions: Object.keys(PERMISSIONS).filter((key) => can(admin, key)),
    mustChange: admin.mustChange,
  };
}

function getSecret() {
  let secret = store().getProperty('secret');
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    store().setProperty('secret', secret);
  }
  return secret;
}

const toHex = (bytes) => bytes.map((b) => ('0' + (b & 255).toString(16)).slice(-2)).join('');
const sha256 = (text) => toHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
const sign = (text) => toHex(Utilities.computeHmacSha256Signature(text, getSecret(), Utilities.Charset.UTF_8));

function hashPassword(password, salt) {
  const secret = getSecret();
  let hash = salt + password;
  for (let i = 0; i < 300; i++) hash = toHex(Utilities.computeHmacSha256Signature(hash + salt, secret, Utilities.Charset.UTF_8));
  return hash;
}

const isPasswordOf = (admin, password) => hashPassword(password, admin.salt) === admin.hash;

/** เปลี่ยน session ด้วยทุกครั้ง เครื่องอื่นที่ล็อกอินค้างไว้จึงต้องเข้าใหม่ */
function setPassword(admin, password) {
  admin.salt = Utilities.getUuid();
  admin.hash = hashPassword(password, admin.salt);
  admin.session = Utilities.getUuid();
}

function setTemporaryPassword(admin) {
  const random = Utilities.getUuid().slice(0, 8) + Utilities.getUuid().slice(0, 8);
  const password = random.match(/.{4}/g).join('-');
  setPassword(admin, password);
  admin.mustChange = true;
  return password;
}

function createSession(admin) {
  const body = [admin.empId, admin.session, Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000].join('.');
  return body + '.' + sign(body);
}

function readSession(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 4 || sign(parts.slice(0, 3).join('.')) !== parts[3] || Number(parts[2]) < Date.now()) return null;
  const admin = getAdmin(parts[0]);
  return admin && admin.session === parts[1] ? admin : null;
}

// ---------- ส่วนช่วย: ตรวจข้อมูลที่ส่งเข้ามา ----------

const now = () => new Date().toISOString();
const fail = (error) => ({ ok: false, error: error });

function reject(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}

function readEmpId(value) {
  const empId = String(value || '').trim();
  return EMP_ID.test(empId) ? empId : reject('bad_emp_id');
}

function readName(value) {
  return clean(value) || reject('bad_name');
}

function readNewPassword(value, empId) {
  const password = String(value || '');
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 100) reject('weak_password');
  if (password.toLowerCase().indexOf(empId.toLowerCase()) >= 0) reject('password_has_emp_id');
  return password;
}

/** ตัดข้อความยาวเกิน และกันข้อความที่ขึ้นต้นเหมือนสูตร */
function clean(value) {
  const text = String(value == null ? '' : value).trim().slice(0, 100);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

// ---------- ส่วนช่วย: ชีต ----------

function openSheet(table) {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  const existing = file.getSheetByName(table.name);
  if (existing) return existing;
  const sheet = file.insertSheet(table.name);
  sheet.appendRow(table.headers);
  sheet.setFrozenRows(1);
  return sheet;
}

function writeRow(sheet, row, values) {
  sheet.getRange(row, 1, 1, values.length).setNumberFormat('@').setValues([values]);
}

function appendTo(table, values) {
  const sheet = openSheet(table);
  // Setting text can hold a list of names, so it gets more room than the other cells
  writeRow(sheet, sheet.getLastRow() + 1, values.map((value) => (table === CHANGES ? String(value).slice(0, 400) : clean(value))));
}

/** แถวล่าสุดของตาราง เรียงตามลำดับในชีต */
function readRows(table) {
  const sheet = openSheet(table);
  const last = sheet.getLastRow();
  const count = Math.min(last - 1, MAX_ROWS_RETURNED);
  if (count < 1) return [];
  const first = last - count + 1;
  return sheet.getRange(first, 1, count, table.headers.length).getDisplayValues().map((values, i) => ({ row: first + i, values: values }));
}

function readUsers() {
  return readRows(USERS)
    .filter(({ values }) => values[0])
    .map(({ row, values: [empId, name, position, branch, status, requestedAt, decidedAt, decidedBy, reason] }) => ({ row, empId, name, position, branch, status, requestedAt, decidedAt, decidedBy, reason }));
}

const withoutRow = ({ row, ...user }) => user;
const countPending = () => readUsers().filter((user) => user.status === 'pending').length;

function findUser(empId) {
  const wanted = String(empId || '').trim().toLowerCase();
  return readUsers().find((user) => user.empId.toLowerCase() === wanted) || null;
}

function writeUser(user, existing) {
  const sheet = openSheet(USERS);
  const values = [user.empId, user.name, user.position, user.branch, user.status, user.requestedAt, user.decidedAt, user.decidedBy, user.reason];
  writeRow(sheet, existing ? existing.row : sheet.getLastRow() + 1, values.map((value) => value || ''));
}
