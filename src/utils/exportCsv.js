import { sanitizeCsvCell } from './parser.js';
import { GROUP_NAMES, describeMonth, getRewardBreakdown } from './dashboardData.js';

const HEADERS = [
  'เดือน', 'สาขา', 'เบอร์รถ', 'รหัสพนักงาน', 'ชื่อ', 'ยอดส่ง (ถัง)', 'คะแนนรวม (%)',
  ...GROUP_NAMES.flatMap((name) => [`${name} (%)`, `${name} (บาท)`]),
  'โบนัสและรายการปรับ (บาท)', 'เงินรางวัลสุทธิ (บาท)',
];

function toRow(vehicle, monthLabel) {
  const { general, totals } = vehicle;
  const lines = getRewardBreakdown(vehicle);
  const groups = lines.slice(0, GROUP_NAMES.length);
  const others = lines.slice(GROUP_NAMES.length).reduce((sum, line) => sum + line.amount, 0);
  return [
    monthLabel, general.branch, general.carCode, general.empId, general.fullName, general.totalDelivered, totals.totalPercent,
    ...groups.flatMap((line) => [line.percent, line.amount]),
    others, totals.totalReward,
  ];
}

// Numbers stay numbers in Excel; only text needs protection against formulas
const toCell = (value) =>
  typeof value === 'number' ? String(value) : `"${String(sanitizeCsvCell(value ?? '')).replace(/"/g, '""')}"`;

/** One row per car for the month and branch on screen. The BOM makes Excel read Thai correctly. */
export function downloadPeopleCsv(vehicles, monthKey, branch) {
  const { label } = describeMonth(monthKey);
  const text = [HEADERS, ...vehicles.map((v) => toRow(v, label))].map((row) => row.map(toCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `รางวัลมาตรฐาน_${monthKey}_${branch === 'all' ? 'ทุกสาขา' : branch}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start reading the file before it is released
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
