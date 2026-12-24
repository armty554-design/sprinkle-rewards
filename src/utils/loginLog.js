// Login history kept in a Google Sheet through the web app in scripts/apps-script/login-log.gs
import { getAccessLabel } from './authHelpers.js';

// Web app address (https://script.google.com/macros/s/.../exec). Empty = nothing is recorded.
const LOGIN_LOG_URL =
  import.meta.env.VITE_LOGIN_LOG_URL ||
  'https://script.google.com/macros/s/AKfycbwftzvXVmZztpDLQApE14XIUmUCnfPu0X-2tBJSDtxn9iJc92-I1GWGz46CmqcHem_6Iw/exec';
const LAST_SENT_KEY = 'sprinkle_login_log_sent';

export const isLoginLogReady = Boolean(LOGIN_LOG_URL);

// Plain text keeps this a simple cross-origin request, which is the only kind Apps Script accepts
async function post(body, options) {
  const response = await fetch(LOGIN_LOG_URL, { method: 'POST', body: JSON.stringify(body), ...options });
  if (!response.ok) throw new Error('unreachable');
  return response.json();
}

function describeDevice() {
  const agent = navigator.userAgent;
  if (/iPhone|iPad/.test(agent)) return 'iPhone / iPad';
  if (/Android/.test(agent)) return 'มือถือ Android';
  return 'คอมพิวเตอร์';
}

const todayFor = (user) => `${user.empId}|${new Date().toLocaleDateString('en-CA')}`;

/**
 * Records a login, or the first time a signed-in person opens the site that day (sessions stay signed in,
 * so logins alone would miss most visits). Never blocks or interrupts the person using the site.
 */
export async function recordVisit(user, event) {
  if (!isLoginLogReady || !user?.empId) return;
  const today = todayFor(user);
  try {
    if (event === 'open' && localStorage.getItem(LAST_SENT_KEY) === today) return;
    const { ok } = await post(
      {
        action: 'add',
        entry: {
          event,
          empId: user.empId,
          name: user.name,
          role: getAccessLabel(user),
          branch: user.branch || '',
          device: describeDevice(),
        },
      },
      { keepalive: true }
    );
    if (ok) localStorage.setItem(LAST_SENT_KEY, today);
  } catch {
    // Offline or blocked: the visit is simply not recorded
  }
}

export const fetchLoginLog = (key) => post({ action: 'list', key });
