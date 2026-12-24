// Plain-language figures for the mobile pages
import { isComplaintDefect } from './complaints.js';

export const PASS_PERCENT = 85;

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const GROUPS = [
  { key: 'group1', label: 'งานจัดส่ง' },
  { key: 'group2', label: 'งานบริการ' },
  { key: 'group3', label: 'งานเอกสารและคูปอง' },
  { key: 'group4', label: 'ภาพลักษณ์และความปลอดภัย' },
];

// Short names and what to do about each topic. The advice only restates the scoring rule.
const TOPICS = {
  '1.1': ['จัดส่งตรงเวลา', 'ส่งให้ตรงเวลาทุกราย'],
  '1.2': ['ตกรอบส่ง', 'ส่งให้ครบทุกรายในรอบ'],
  '1.3': ['ข้อร้องเรียนเรื่องจัดส่ง (01)', 'ส่งให้ครบตามนัด ไม่ให้สมาชิกต้องร้องเรียน'],
  '1.4': ['ส่งไม่ครบหรือทำรายการไม่ตรง', 'ส่งให้ครบจำนวน และทำรายการให้ตรงกับที่ส่งจริง'],
  '1.5': ['GPS ไม่เกิน 100 เมตร', 'ทำรายการที่บ้านสมาชิก ห่างไม่เกิน 100 เมตร'],
  '1.6': ['ตกรอบส่งซ้ำ', 'รายที่เคยตกรอบ ต้องส่งให้ได้ในรอบถัดไป'],
  '1.7': ['ส่งด่วนภายใน 3 วัน', 'ส่งงานด่วนให้เสร็จภายใน 3 วัน'],
  '1.8': ['ประเภทการรับน้ำ', 'เลือกประเภทการรับน้ำให้ถูกต้องทุกครั้ง'],
  '2.1': ['ส่งตรงเวลานัดหมาย', 'ส่งให้ตรงเวลาที่นัดกับสมาชิก'],
  '2.2': ['ข้อร้องเรียนที่เป็นเท็จ (01)', 'ทำรายการตามความเป็นจริงทุกครั้ง'],
  '2.3': ['สมาชิกยกเลิกเพราะบริการ', 'ดูแลบริการไม่ให้สมาชิกยกเลิก'],
  '2.4': ['คำชมจากสมาชิกใหม่', 'บริการสมาชิกใหม่ให้ประทับใจ'],
  '2.5': ['ความพึงพอใจหลังจัดส่ง', 'บริการให้สมาชิกพอใจทุกครั้ง'],
  '2.8': ['ติดตามหลังย้ายรอบถาวร', 'ส่งรายที่ย้ายรอบถาวรให้ครบ'],
  '3.1': ['ส่งคูปองและเก็บเงิน', 'ส่งคูปองพร้อมเก็บเงินให้ครบทุกราย'],
  '3.2': ['ทำรายการผิดขั้นตอน (SPD)', 'ทำรายการในเครื่องให้ถูกขั้นตอนทุกครั้ง'],
  '3.3': ['คูปองค้างเกิน 7 วัน', 'เก็บคูปองค้างให้เสร็จภายใน 7 วัน'],
  '3.4': ['เก็บเงินตรงรอบ (Postpaid)', 'เก็บเงินให้ตรงรอบฝากเก็บ'],
  '3.5': ['รับคืนตัวอย่างคุณภาพน้ำ', 'รับคืนตัวอย่างน้ำให้ครบ'],
  '3.6': ['ตรวจสอบสิ่งปลอมปน', 'ตรวจถังและกำจัดสิ่งปลอมปนให้ครบ'],
  '3.7': ['สมาชิกไม่รับคูปอง', 'แจ้งสมาชิกเรื่องคูปองก่อนส่งมอบ'],
  '3.8': ['สมาชิกร้องเรียนไม่มีคูปอง', 'ส่งมอบคูปองให้ครบทุกราย'],
  '4.1': ['ความสะอาดของรถ', 'ดูแลรถให้สะอาดในระดับ "ดีมาก"'],
  '4.2': ['ความพร้อมของรถ', 'ดูแลรถให้พร้อมใช้ในระดับ "ดีมาก"'],
  '4.3': ['การแต่งกาย', 'แต่งกายถูกระเบียบในระดับ "ดีมาก"'],
  '4.4': ['ข้อร้องเรียนเรื่องพฤติกรรม', 'พูดจาและปฏิบัติกับสมาชิกอย่างสุภาพ'],
  '4.5': ['ข้อร้องเรียนเรียกค่าเสียหาย', 'ระวังไม่ให้ทรัพย์สินของสมาชิกเสียหาย'],
  '4.6': ['ไม่กลับมาคืนน้ำภายในวัน', 'กลับมาคืนน้ำภายในวัน'],
  '4.7': ['ขับขี่ปลอดภัย', 'ขับขี่ตามกฎและระวังอุบัติเหตุ'],
};

export const formatNumber = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const formatBaht = (n) => `${n < 0 ? '−' : ''}฿${formatNumber(Math.abs(n))}`;
const roundPercent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** '2569-11' -> { short: 'พ.ย.', label: 'พ.ย. 69' } */
export function describeMonth(key) {
  const [year = '', month = ''] = String(key || '').split('-');
  const short = MONTHS[Number(month) - 1] || String(key || '');
  return { short, label: `${short} ${year.slice(-2)}`.trim() };
}

/** True when b is the calendar month right after a. */
export function isNextMonth(a, b) {
  const index = (key) => {
    const [year, month] = String(key).split('-').map(Number);
    return year * 12 + month;
  };
  return index(b) - index(a) === 1;
}

/** Same person in another month, preferring the same car when they drove several. */
export function findSamePerson(vehicles, vehicle) {
  const matches = (vehicles || []).filter((v) => v.general.empId === vehicle.general.empId);
  return matches.find((v) => v.general.carCode === vehicle.general.carCode) || matches[0] || null;
}

/** Points still missing for a group to reach the pass mark, or null when the group passes or has no score. */
function getShortfall({ score, percent }) {
  if (!(percent > 0) || !(score > 0) || percent >= PASS_PERCENT) return null;
  // Every topic is worth a multiple of 5, which cancels out rounding in the sheet's percentage
  const full = Math.round((score / percent) * 20) * 5;
  const needed = Math.ceil((full * PASS_PERCENT) / 50 - 1e-6) / 2;
  return { score, full, needed, missing: needed - score };
}

export function getGroupResults(vehicle) {
  return GROUPS.map(({ key, label }) => {
    const group = vehicle.groups[key];
    return {
      key,
      label,
      group,
      percent: group.percent || 0,
      reward: group.reward || 0,
      passed: group.percent >= PASS_PERCENT,
      shortfall: getShortfall(group),
    };
  });
}

/** Everything outside the four groups that makes the lines add up to the net reward. */
export function getOtherRewardLines({ totals, groups }) {
  const lines = [
    { label: 'โบนัสพิเศษ', amount: totals.specialBonus || 0 },
    { label: 'หักเพิ่มเติม (ข้อ 3.6)', amount: totals.unhandledDeduction36 || 0 },
    { label: 'ยกไปหักเดือนถัดไป', amount: totals.pendingDeduction || 0 },
  ];
  const sum = [...GROUPS.map((g) => groups[g.key].reward || 0), ...lines.map((l) => l.amount)].reduce(
    (a, b) => a + b,
    0
  );
  lines.push({ label: 'ปรับยอดอื่น', amount: totals.totalReward - sum });
  return lines.filter((l) => Math.abs(l.amount) >= 0.5);
}

const hasNoData = (item) => !item.code.startsWith('4.') && /^ไม่่?มี/.test(String(item.result ?? ''));
const isBonusItem = (item) => item.code === '2.6' || item.code === '2.7';

/** Topics to fix: money deducted first, then points lost, then notes that are not tied to a topic. */
export function getThingsToFix(vehicle) {
  const items = GROUPS.flatMap(({ key }) => vehicle.groups[key].items)
    .filter((item) => !item.isGroupSummary && !isBonusItem(item) && !hasNoData(item))
    .map((item) => ({
      code: item.code,
      title: TOPICS[item.code]?.[0] || item.name,
      advice: TOPICS[item.code]?.[1] || '',
      result: String(item.result ?? ''),
      score: item.score,
      fullScore: item.fullScore,
      money: Math.min(0, item.reward || 0),
      lost: Math.max(0, (item.fullScore || 0) - item.score),
    }));
  const known = new Set(items.map((i) => i.code));

  return {
    money: items.filter((i) => i.money < 0).sort((a, b) => a.money - b.money),
    points: items.filter((i) => i.money === 0 && i.lost > 0).sort((a, b) => b.lost - a.lost),
    // G1–G4 only repeat a group's result, which the page already shows
    notes: vehicle.defects.filter((d) => !known.has(d.code) && !/^G\d/.test(d.code)),
  };
}

export function summarizeFleet(vehicles) {
  if (!vehicles?.length) return null;
  const count = vehicles.length;
  const passCount = vehicles.filter((v) => v.totals.totalPercent >= PASS_PERCENT).length;
  const reward = vehicles.reduce((sum, v) => sum + v.totals.totalReward, 0);
  return {
    count,
    passCount,
    passPercent: roundPercent(passCount, count),
    reward,
    avgReward: Math.round(reward / count),
    complaints: vehicles.reduce((sum, v) => sum + v.defects.filter(isComplaintDefect).length, 0),
  };
}

export function summarizeBranches(vehicles = []) {
  const byBranch = new Map();
  vehicles.forEach((v) => {
    const name = v.general.branch || 'ไม่ระบุสาขา';
    byBranch.set(name, [...(byBranch.get(name) || []), v]);
  });
  return [...byBranch].map(([name, list]) => ({ name, ...summarizeFleet(list) }));
}

/** Topics that hit the most cars; each car counts once per topic. */
export function getTopIssues(vehicles = [], limit = 3) {
  const counts = new Map();
  vehicles.forEach((v) => {
    new Map(v.defects.map((d) => [d.code, d.title])).forEach((title, code) => {
      if (!/^\d/.test(code)) return;
      const entry = counts.get(code) || { code, title: TOPICS[code]?.[0] || title, count: 0 };
      entry.count += 1;
      counts.set(code, entry);
    });
  });
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
