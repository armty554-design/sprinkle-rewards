// Criterion 1.1 (on-time delivery): reads the customreport .xls file, scores it and compares it with the month in the app

const FULL_SCORE = 25;
const NEXT_SCORES = [23.5, 22, 20.5, 19, 17, 10];
// The first number must be exceeded for full score; the rest are the lowest % for each of NEXT_SCORES
const THRESHOLDS = {
  1: [93.5, 91.01, 88.51, 86.01, 83.51, 80.51, 78],
  2: [94.5, 92.01, 89.01, 86.51, 84.01, 81.51, 79],
  3: [95.5, 93.01, 90.01, 87.51, 85.01, 82.51, 80],
  4: [96.5, 94.01, 91.51, 89.01, 86.51, 84.01, 81.5],
  5: [97.5, 95.01, 92.51, 90.01, 87.51, 85.01, 82.5],
};
THRESHOLDS[6] = THRESHOLDS[5];

// January to March 2569 were scored with other thresholds
const FIRST_SCORED_MONTH = '2569-04';
export const isScoredMonth = (monthKey) => monthKey >= FIRST_SCORED_MONTH;

/** Score out of 25, or null when the car has no % or no known group. */
export function getOnTimeScore(percent, group, monthKey) {
  const limits = THRESHOLDS[group];
  if (percent === null || !limits || !isScoredMonth(monthKey)) return null;
  if (percent > limits[0]) return FULL_SCORE;
  const step = limits.slice(1).findIndex((lowest) => percent >= lowest);
  return step < 0 ? 0 : NEXT_SCORES[step];
}

const COLUMNS = { car: 'เบอร์รถ', jobs: 'จำนวนงานที่ทำรายการผ่าน tablet', onTime: 'จัดส่งตรงเวลา', percent: 'คิดจัดส่งตรงเวลาเป็น %' };
const TOTAL_ROW = 'รวม';

/** One report file (base64 .xls) -> [{ car, jobs, onTime, percent }]. Throws when the report layout has changed. */
export function readReportFile(XLSX, base64) {
  const workbook = XLSX.read(base64, { type: 'base64' });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '' });
  const headerIndex = rows.findIndex((row) => row[0] === COLUMNS.car);
  const header = rows[headerIndex] || [];
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, title]) => [key, header.indexOf(title)]));
  if (Object.values(at).includes(-1)) throw new Error('unknown report layout');
  return rows
    .slice(headerIndex + 1)
    .filter((row) => row[at.car] && row[at.car] !== TOTAL_ROW)
    .map((row) => ({
      car: String(row[at.car]).trim(),
      jobs: Number(row[at.jobs]),
      onTime: Number(row[at.onTime]),
      percent: row[at.percent] === '' ? null : Number(row[at.percent]),
    }));
}

const getBranchCode = (car) => car.slice(0, 2);

/** What the app knows about cars: from the month itself, or the closest earlier month when it has no data yet. */
export function buildCarDirectory(vehicles) {
  const cars = new Map();
  const branchByCode = new Map();
  vehicles.forEach(({ general, groups }) => {
    const percent = parseFloat(groups.group1.items.find((item) => item.code === '1.1')?.result);
    if (!cars.has(general.carCode)) {
      cars.set(general.carCode, {
        name: general.fullName,
        group: general.groupNumber,
        percent: Number.isNaN(percent) ? null : percent,
      });
    }
    branchByCode.set(getBranchCode(general.carCode), general.branch);
  });
  return {
    cars,
    getBranch: (car) => branchByCode.get(getBranchCode(car)) || 'ไม่ทราบสาขา',
    getCodes: (branch) => [...branchByCode].filter(([, name]) => name === branch).map(([code]) => code),
    branches: [...new Set(branchByCode.values())].sort((a, b) => a.localeCompare(b, 'th')),
  };
}

/** Report rows with name, branch, score and whether the % differs from the app (only when the app has that month). */
export function describeRows(rows, directory, monthKey, hasMonth) {
  return rows
    .map((row) => {
      const known = directory.cars.get(row.car);
      const appPercent = hasMonth && known ? known.percent : null;
      return {
        ...row,
        name: known?.name || '',
        branch: directory.getBranch(row.car),
        score: getOnTimeScore(row.percent, known?.group, monthKey),
        appPercent,
        isInApp: Boolean(hasMonth && known),
        isDifferent: Boolean(hasMonth && known) && row.percent !== appPercent,
      };
    })
    .sort((a, b) => a.car.localeCompare(b.car));
}
