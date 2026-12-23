import React, { useState, useMemo, useEffect } from 'react';
import { RAW_ANNUAL_EXCELLENCE_CSV } from '../data/annualExcellenceData.js';
import { THAI_MONTH_SHORT_NAMES, parseAnnualExcellenceData } from '../utils/annualExcellenceParser.js';
import { idbSetItem, idbGetItem } from '../utils/idbStorage.js';
import { formatBaht, formatCount, formatScore } from '../utils/dashboardData.js';
import { BranchField, Card, ChoiceButtons, EmptyState, KeyFigures, PageHeading, SelectField } from './dashboard/ui';

const CACHE_KEY = 'sprinkle_annual_excellence_csv';
const SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1GdiQEkdAUT8JLMQEnaFOlV6o5goWm2j_v1HXney7hZc/export?format=csv&gid=1363027079';
const MIN_CSV_LENGTH = 500;
const EXCELLENT_PERCENT = 95;
const PAGE_SIZE = 15;

const FILTER_OPTIONS = [
  { value: 'full', label: 'มีสิทธิ์ครบทุกเดือน' },
  { value: 'all', label: 'ทั้งหมด' },
];
const SORT_OPTIONS = [
  { value: 'score', label: 'คะแนนสูงสุด' },
  { value: 'reward', label: 'เงินรางวัลสูงสุด' },
];
const byScore = (a, b) => b.summary.avgPercent - a.summary.avgPercent;
const byReward = (a, b) => b.summary.totalAnnualReward - a.summary.totalAnnualReward;

const LEGEND = [
  { label: 'มีสิทธิ์', className: 'bg-sea border-sea' },
  { label: 'ไม่มีสิทธิ์', className: 'bg-white border-warn' },
  { label: 'ยังไม่มีข้อมูล', className: 'bg-track border-track' },
];
const getMonthMark = (m) => LEGEND[!m.isRecorded ? 2 : m.isEligible ? 0 : 1];
const countPeople = (drivers) => new Set(drivers.map((d) => d.empId)).size;

function EligibilityStrip({ driver }) {
  return (
    <span
      role="img"
      aria-label={`มีสิทธิ์ ${driver.summary.eligibleMonthsCount} จาก ${driver.recordedMonthsCount} เดือน`}
      className="inline-flex gap-[3px] align-middle"
    >
      {driver.months.map((m) => (
        <span key={m.monthNumber} className={`w-3 h-3 md:w-3.5 md:h-3.5 rounded-[3px] border-[1.5px] ${getMonthMark(m).className}`} />
      ))}
    </span>
  );
}

function MonthDetails({ driver }) {
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-sm text-mut">
        รหัสพนักงาน {driver.empId} · {driver.vehicleType} · ยอดส่งเฉลี่ย {formatCount(driver.summary.avgVolume)} ถัง
      </p>
      <table className="w-full text-sm">
        <thead className="text-mut">
          <tr>
            {['เดือน', 'ยอดส่ง', 'คะแนน', 'คิดเป็น', 'เงินรางวัล', 'สิทธิ์'].map((title, i) => (
              <th
                key={title}
                scope="col"
                className={`py-1.5 pl-2 first:pl-0 font-medium whitespace-nowrap ${i ? 'text-right' : 'text-left'} ${title === 'คะแนน' ? 'max-md:hidden' : ''}`}
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {driver.months.filter((m) => m.isRecorded).map((m) => (
            <tr key={m.monthNumber} className="border-t border-line">
              <th scope="row" className="py-1.5 text-left font-medium">{m.shortName}</th>
              <td className="py-1.5 pl-2 text-right">{formatCount(m.deliveryVolume)}</td>
              <td className="max-md:hidden py-1.5 pl-2 text-right">{formatScore(m.totalScore)}</td>
              <td className="py-1.5 pl-2 text-right">{formatScore(m.scorePercent)}%</td>
              <td className="py-1.5 pl-2 text-right">{formatBaht(m.reward)}</td>
              <td className={`py-1.5 pl-2 text-right ${m.isEligible ? '' : 'text-warn font-semibold'}`}>{m.isEligible ? 'มี' : 'ไม่มี'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AnnualExcellenceView({ selectedBranch, onSelectBranch, canSync }) {
  const [syncedCsv, setSyncedCsv] = useState(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      return cached && cached.length > MIN_CSV_LENGTH ? cached : null;
    } catch {
      return null;
    }
  });

  // Hydrate from IndexedDB (bypasses 5MB limit)
  useEffect(() => {
    idbGetItem(CACHE_KEY).then((saved) => {
      if (saved && saved.length > MIN_CSV_LENGTH) setSyncedCsv(saved);
    });
  }, []);

  // One dataset per year: when the sheet moves on to a new year, the bundled year stays available
  const datasets = useMemo(() => {
    const byYear = {};
    [RAW_ANNUAL_EXCELLENCE_CSV, syncedCsv].forEach((csv) => {
      const parsed = csv && parseAnnualExcellenceData(csv);
      if (parsed?.year && parsed.drivers.length) byYear[parsed.year] = parsed;
    });
    return byYear;
  }, [syncedCsv]);
  const dataYears = Object.keys(datasets).sort();
  const latestYear = dataYears[dataYears.length - 1];

  const [pickedYear, setPickedYear] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState('full');
  const [sort, setSort] = useState('score');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openDriverId, setOpenDriverId] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncNotice, setSyncNotice] = useState(null);

  const year = pickedYear || latestYear;
  const yearOptions = [];
  for (let y = Number(latestYear) + 1; y >= Number(dataYears[0]) - 1; y--) yearOptions.push(String(y));

  const dataset = datasets[year];
  const inBranch = useMemo(
    () => (dataset?.drivers || []).filter((d) => selectedBranch === 'all' || d.branch === selectedBranch),
    [dataset, selectedBranch]
  );
  const full = useMemo(
    () => inBranch.filter((d) => d.summary.eligibleMonthsCount >= dataset.recordedMonths),
    [inBranch, dataset]
  );
  const excellent = full.filter((d) => d.summary.avgPercent >= EXCELLENT_PERCENT);

  // Rank before searching, so a search result keeps its real position
  const ranked = useMemo(() => {
    const compare = sort === 'score' ? [byScore, byReward] : [byReward, byScore];
    return [...(filter === 'full' ? full : inBranch)]
      .sort((a, b) => compare[0](a, b) || compare[1](a, b))
      .map((driver, i) => ({ driver, rank: i + 1 }));
  }, [filter, sort, full, inBranch]);
  const found = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ranked;
    return ranked.filter(({ driver }) => [driver.carCode, driver.fullName, driver.empId].some((field) => field.toLowerCase().includes(q)));
  }, [ranked, searchQuery]);

  const change = (setter) => (value) => {
    setter(value);
    setVisibleCount(PAGE_SIZE);
  };

  const handleSyncFromSheet = async () => {
    setIsRefreshing(true);
    setSyncNotice(null);
    try {
      const res = await fetch(SHEET_CSV_URL);
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const text = await res.text();
      if (!parseAnnualExcellenceData(text).drivers.length) throw new Error('ข้อมูลจากชีตไม่สมบูรณ์');

      setSyncedCsv(text);
      await idbSetItem(CACHE_KEY, text);
      try {
        localStorage.setItem(CACHE_KEY, text);
      } catch {
        // LocalStorage quota reached, safely ignored since saved in IndexedDB & memory
      }
      setSyncNotice({ isError: false, msg: 'ซิงค์ข้อมูลล่าสุดเรียบร้อยแล้ว' });
    } catch (err) {
      setSyncNotice({ isError: true, msg: `ซิงค์ไม่สำเร็จ: ${err.message}` });
    } finally {
      setIsRefreshing(false);
    }
  };

  const branches = dataset?.branches || datasets[latestYear]?.branches || [];
  const period = dataset ? `ม.ค. ถึง ${THAI_MONTH_SHORT_NAMES[dataset.recordedMonths - 1]}` : '';
  const averageOfFull = full.length ? full.reduce((sum, d) => sum + d.summary.avgPercent, 0) / full.length : null;

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading
        eyebrow={`มาตรฐานยอดเยี่ยม · ${selectedBranch === 'all' ? 'ทุกสาขา' : `สาขา${selectedBranch}`} · ปี ${year}`}
        title={
          dataset
            ? `${excellent.length} คนมีสิทธิ์ครบทุกเดือนและได้คะแนนเฉลี่ย ${EXCELLENT_PERCENT}% ขึ้นไป`
            : `ยังจัดอันดับปี ${year} ไม่ได้`
        }
      >
        <SelectField label="ปี" value={year} onChange={change(setPickedYear)} className="md:w-52">
          {yearOptions.map((y) => (
            <option key={y} value={y}>ปี {y}{datasets[y] ? '' : ' (ยังไม่มีข้อมูล)'}</option>
          ))}
        </SelectField>
        <BranchField branches={branches} value={selectedBranch} onChange={change(onSelectBranch)} />
      </PageHeading>

      {!dataset && (
        <EmptyState title={`ยังไม่มีข้อมูลปี ${year}`}>
          เมื่อเพิ่มข้อมูลของปีนี้ใน Google Sheet แล้วกดซิงค์ อันดับจะแสดงที่หน้านี้
        </EmptyState>
      )}

      {dataset && (
        <>
          <KeyFigures
            items={[
              { label: 'มีสิทธิ์ครบทุกเดือน', value: `${full.length} คน`, note: `จาก ${countPeople(inBranch)} คนในชีต` },
              {
                label: `ครบและเฉลี่ย ${EXCELLENT_PERCENT}% ขึ้นไป`,
                value: `${excellent.length} คน`,
                note: full.length ? `${Math.round((excellent.length / full.length) * 100)}% ของคนที่มีสิทธิ์ครบ` : 'ไม่มีคนที่มีสิทธิ์ครบ',
              },
              { label: 'คะแนนเฉลี่ยของคนที่ครบ', value: averageOfFull === null ? 'ไม่มีข้อมูล' : `${formatScore(averageOfFull)}%`, note: period },
              {
                label: 'เงินรางวัลรวม',
                value: formatBaht(inBranch.reduce((sum, d) => sum + d.summary.totalAnnualReward, 0)),
                note: `ทุกคนในชีต ${period}`,
              },
            ]}
          />

          <Card
            title={`อันดับประจำปี ${year}`}
            note={`${formatCount(found.length)} รายการ ข้อมูล ${period}`}
            actions={
              <div className="flex flex-wrap gap-2 max-md:w-full">
                <input
                  type="search"
                  aria-label="ค้นหาชื่อ รหัส หรือเบอร์รถ"
                  placeholder="ชื่อ รหัส หรือเบอร์รถ"
                  value={searchQuery}
                  onChange={(e) => change(setSearchQuery)(e.target.value)}
                  className="min-h-11 px-3 max-md:w-full md:w-52 rounded-lg border border-edge text-base placeholder:text-mut"
                />
                <ChoiceButtons label="ตัวกรอง" options={FILTER_OPTIONS} value={filter} onChange={change(setFilter)} className="grid grid-cols-2 max-md:w-full" />
                <ChoiceButtons label="เรียงตาม" options={SORT_OPTIONS} value={sort} onChange={change(setSort)} className="grid grid-cols-2 max-md:w-full" />
              </div>
            }
          >
            <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2 text-sm text-mut">
              {LEGEND.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className={`w-3.5 h-3.5 rounded-[3px] border-[1.5px] ${item.className}`} />
                  {item.label}
                </span>
              ))}
            </div>

            <div className="max-md:hidden grid grid-cols-[56px_84px_minmax(0,1.5fr)_minmax(0,1fr)_96px_210px_96px_64px] gap-3 py-2 text-sm text-mut">
              <span className="text-right">อันดับ</span>
              <span>เบอร์รถ</span>
              <span>ชื่อ</span>
              <span>สาขา</span>
              <span className="text-right">คะแนนเฉลี่ย</span>
              <span>สิทธิ์ ม.ค. ถึง ธ.ค.</span>
              <span className="text-right">เงินรางวัล</span>
              <span />
            </div>
            <ul>
              {found.slice(0, visibleCount).map(({ driver, rank }) => {
                const isOpen = openDriverId === driver.id;
                return (
                  <li key={driver.id} className="border-t border-line">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenDriverId(isOpen ? null : driver.id)}
                      className="w-full py-3 text-left cursor-pointer hover:bg-ground grid items-center gap-x-3 gap-y-1 grid-cols-[32px_minmax(0,1fr)_auto] md:grid-cols-[56px_84px_minmax(0,1.5fr)_minmax(0,1fr)_96px_210px_96px_64px]"
                    >
                      <span className={`md:text-right ${rank <= 3 ? 'font-bold' : ''}`}>{rank}</span>
                      <span className="max-md:hidden font-semibold">{driver.carCode}</span>
                      <span className="font-semibold md:font-normal truncate">{driver.fullName}</span>
                      <span className="max-md:hidden">{driver.branch}</span>
                      <span className="text-right font-semibold max-md:text-lg">{formatScore(driver.summary.avgPercent)}%</span>
                      <span className="md:hidden col-start-2 text-sm text-mut">รถ {driver.carCode} · {driver.branch}</span>
                      <span className="md:hidden text-right text-sm text-mut">{formatBaht(driver.summary.totalAnnualReward)}</span>
                      <span className="max-md:col-start-2"><EligibilityStrip driver={driver} /></span>
                      <span className="max-md:hidden text-right font-semibold">{formatBaht(driver.summary.totalAnnualReward)}</span>
                      <span className="text-right text-sm font-semibold text-sea">{isOpen ? 'ซ่อน' : 'รายเดือน'}</span>
                    </button>
                    {isOpen && <div className="mb-4 p-4 rounded-lg bg-ground"><MonthDetails driver={driver} /></div>}
                  </li>
                );
              })}
            </ul>
            {found.length === 0 && <p className="py-6 border-t border-line text-center text-mut">ไม่พบรายการที่ตรงกับตัวเลือกนี้</p>}
            {found.length > visibleCount && (
              <button
                type="button"
                onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}
                className="min-h-11 mt-3 px-5 max-md:w-full rounded-lg border border-edge font-semibold cursor-pointer hover:bg-ground"
              >
                แสดงเพิ่ม
              </button>
            )}
          </Card>
        </>
      )}

      {canSync && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSyncFromSheet}
            disabled={isRefreshing}
            className="min-h-11 px-4 rounded-lg border border-edge bg-white font-semibold cursor-pointer hover:bg-ground disabled:opacity-60"
          >
            {isRefreshing ? 'กำลังซิงค์' : 'ซิงค์ข้อมูลจาก Google Sheet'}
          </button>
          {syncNotice && (
            <p role="status" className={`text-sm ${syncNotice.isError ? 'text-warn font-semibold' : 'text-mut'}`}>{syncNotice.msg}</p>
          )}
        </div>
      )}
    </div>
  );
}
