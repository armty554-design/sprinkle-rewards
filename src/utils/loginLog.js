// Login history, stored through sprinkle-server.gs
import { getAccessLabel } from './authHelpers.js';
import { callServer } from './server.js';

const LAST_SENT_KEY = 'sprinkle_login_log_sent';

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
  if (!user?.empId) return;
  const today = todayFor(user);
  try {
    if (event === 'open' && localStorage.getItem(LAST_SENT_KEY) === today) return;
    const entry = {
      event,
      empId: user.empId,
      name: user.name,
      role: getAccessLabel(user),
      branch: user.branch || '',
      device: describeDevice(),
    };
    const { ok } = await callServer('add', { entry }, { keepalive: true });
    if (ok) localStorage.setItem(LAST_SENT_KEY, today);
  } catch {
    // Storage blocked: the visit may be recorded again on the next open
  }
}
