// Aggregation helpers shared by the overview, compare, person and driver pages
import { THAI_MONTH_SHORT_NAMES, THAI_MONTH_FULL_NAMES } from './annualExcellenceParser.js';

export const PASS_PERCENT = 85;
export const GROUP_NAMES = ['งานจัดส่ง', 'งานบริการ', 'เอกสารและผลิตภัณฑ์', 'ภาพลักษณ์แบรนด์'];
const BIG_DROP_POINTS = 10;
export const NEAR_PASS_POINTS = 5;

/** '2569-10' -> { year: '2569', short: 'ต.ค.', full: 'ตุลาคม', label: 'ตุลาคม 2569' } */
export function describeMonth(monthKey) {
  const [year = '', month = ''] = String(monthKey || '').split('-');
  const index = Number(month) - 1;
  const full = THAI_MONTH_FULL_NAMES[index] || String(monthKey || '');
  return { year, short: THAI_MONTH_SHORT_NAMES[index] || full, full, label: `${full} ${year}`.trim() };
}

/** Months of one Buddhist year, oldest first. */
export function getMonthsOfYear(allMonths, year) {
  return allMonths.filter((m) => m.key.startsWith(`${year}-`)).sort((a, b) => a.key.localeCompare(b.key));
}

/** Closest older month that has data (allMonths is sorted newest first). */
export function getPreviousMonth(allMonths, monthKey) {
  return allMonths.find((m) => m.key < monthKey) || null;
}

const mean = (list, pick) => list.reduce((sum, item) => sum + pick(item), 0) / list.length;
export const getGroupPercents = (vehicle) => [1, 2, 3, 4].map((n) => vehicle.groups[`group${n}`]?.percent || 0);

/** Totals for a list of cars, or null when there are none. */
export function summarizeVehicles(vehicles) {
  if (!vehicles?.length) return null;
  const passCount = vehicles.filter((v) => v.totals.totalPercent >= PASS_PERCENT).length;
  return {
    count: vehicles.length,
    score: mean(vehicles, (v) => v.totals.totalPercent),
    passCount,
    lowCount: vehicles.length - passCount,
    reward: vehicles.reduce((sum, v) => sum + v.totals.totalReward, 0),
    delivered: vehicles.reduce((sum, v) => sum + v.general.totalDelivered, 0),
    groups: [0, 1, 2, 3].map((i) => mean(vehicles, (v) => getGroupPercents(v)[i])),
  };
}

export function filterByBranch(vehicles = [], branch = 'all') {
  return branch === 'all' ? vehicles : vehicles.filter((v) => v.general.branch === branch);
}

/** Same person in another month: match the employee ID, and prefer the same car when they drove several. */
export function findSamePerson(vehicles = [], person) {
  if (!person?.general?.empId) return null;
  const matches = vehicles.filter((v) => v.general.empId === person.general.empId);
  return matches.find((v) => v.general.carCode === person.general.carCode) || matches[0] || null;
}

/** People present in both months with their score change, biggest drop first. */
export function getScoreChanges(vehicles = [], previousVehicles = []) {
  return vehicles
    .map((vehicle) => {
      const before = findSamePerson(previousVehicles, vehicle);
      if (!before) return null;
      const from = before.totals.totalPercent;
      const to = vehicle.totals.totalPercent;
      return { vehicle, from, to, change: to - from };
    })
    .filter(Boolean)
    .sort((a, b) => a.change - b.change);
}

/** People just below the pass mark, closest first; the easiest ones to help over the line. */
export function getNearPass(vehicles = []) {
  return vehicles
    .map((vehicle) => ({ vehicle, to: vehicle.totals.totalPercent }))
    .filter(({ to }) => to < PASS_PERCENT && to >= PASS_PERCENT - NEAR_PASS_POINTS)
    .sort((a, b) => b.to - a.to);
}

export function getFollowUps(changes) {
  return {
    bigDrops: changes.filter((c) => c.change <= -BIG_DROP_POINTS),
    lowTwice: changes.filter((c) => c.from < PASS_PERCENT && c.to < PASS_PERCENT).sort((a, b) => a.to - b.to),
  };
}

/** "G1".."G4" entries report a whole group below target rather than a single topic. */
const isGroupDefect = (defect) => /^G\d/.test(defect.code);
export const getDefectTitle = (defect) => (isGroupDefect(defect) ? defect.title : `${defect.code} ${defect.title}`);

/** Topics failed by the most cars; each car counts once per topic. */
export function getTopFailedTopics(vehicles = [], limit = 5) {
  const topics = new Map();
  vehicles.forEach((vehicle) => {
    const seen = new Set();
    vehicle.defects.forEach((defect) => {
      const { code, title } = defect;
      if (isGroupDefect(defect) || seen.has(code)) return;
      seen.add(code);
      const topic = topics.get(code) || { code, count: 0, titles: new Map() };
      topic.count += 1;
      topic.titles.set(title, (topic.titles.get(title) || 0) + 1);
      topics.set(code, topic);
    });
  });
  return [...topics.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(({ code, count, titles }) => ({
      code,
      count,
      title: [...titles.entries()].sort((a, b) => b[1] - a[1])[0][0],
    }));
}

/** Lines that add up to the net reward, including the bonus and deductions the group cards leave out. */
export function getRewardBreakdown(vehicle) {
  const { groups, totals } = vehicle;
  const percents = getGroupPercents(vehicle);
  const lines = GROUP_NAMES.map((label, i) => ({
    label,
    percent: percents[i],
    amount: groups[`group${i + 1}`]?.reward || 0,
  }));
  lines.push({ label: 'โบนัสพิเศษ', amount: totals.specialBonus || 0 });
  if (totals.unhandledDeduction36) lines.push({ label: 'ปรับลดกรณีข้อ 3.6', amount: totals.unhandledDeduction36 });

  const rest = totals.totalReward - lines.reduce((sum, line) => sum + line.amount, 0);
  if (Math.abs(rest) >= 0.5) {
    const isCarriedOver = rest > 0 && Math.abs(rest - totals.pendingDeduction) < 0.5;
    lines.push({ label: isCarriedOver ? 'ยกยอดไปหักเดือนถัดไป' : 'ปรับยอดตามชีต', amount: rest });
  }
  return lines;
}

const formatNumber = (value) => Math.round(value).toLocaleString('en-US');
export const formatCount = formatNumber;
export const formatScore = (value) => value.toFixed(1);
export const formatBaht = (value) => `${value < 0 ? '−' : ''}฿${formatNumber(Math.abs(value))}`;

export function formatChange(value, { decimals = 1, unit = '' } = {}) {
  const rounded = Number(value.toFixed(decimals));
  if (rounded === 0) return 'เท่าเดิม';
  const amount = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${rounded > 0 ? '▲' : '▼'} ${amount}${unit ? ` ${unit}` : ''}`;
}

export function getChangeColor(value) {
  if (Math.abs(value) < 0.05) return 'text-mut';
  return value > 0 ? 'text-sea' : 'text-warn';
}
