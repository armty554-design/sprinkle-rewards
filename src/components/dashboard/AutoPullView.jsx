import React, { useEffect, useMemo, useState } from 'react';
import { callServer, describeServerError } from '../../utils/server';
import { getCachedParsedMonth } from '../../utils/parser';
import { describeMonth, formatCount } from '../../utils/dashboardData';
import { buildCarDirectory, describeRows, isScoredMonth, readReportFile } from '../../utils/onTimeReport';
import { downloadCsv } from '../../utils/exportCsv';
import { BranchField, Card, ChoiceButtons, EmptyState, INPUT, KeyFigures, MonthField, PLAIN_BUTTON, PRIMARY_BUTTON, PageHeading, formatTime } from './ui';

const FIRST_MONTH = '2569-01';
// Every car code starts with one of these, so together they cover all branches
const ALL_CARS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const CSV_HEADERS = ['เบอร์รถ', 'ชื่อ', 'สาขา', 'งานทั้งหมด', 'ส่งตรงเวลา', '% ตรงเวลา', 'คะแนน 1.1', '% ในเว็บ', 'ยกเว้นตั้งแต่', 'ยกเว้นถึง'];

/** Months from FIRST_MONTH to the current one in Thailand, newest first. */
function listMonths() {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date()).split('-').map(Number);
  const months = [];
  for (let y = year + 543, m = month; ; m -= 1) {
    if (m === 0) {
      y -= 1;
      m = 12;
    }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key < FIRST_MONTH) return months;
    months.push({ key });
  }
}

const formatPercent = (value) => (value === null ? 'ไม่มี' : value.toFixed(2));

function DateField({ label, monthKey, value, onChange }) {
  const [year, month] = monthKey.split('-').map(Number);
  const start = `${year - 543}-${String(month).padStart(2, '0')}`;
  const lastDay = new Date(year - 543, month, 0).getDate();
  return (
    <label className="flex flex-col gap-1 text-sm text-mut flex-1 md:flex-none md:w-44">
      {label}
      <input type="date" min={`${start}-01`} max={`${start}-${lastDay}`} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
    </label>
  );
}

function ResultTable({ rows, hasScore, hasMonth }) {
  const cell = 'py-2.5 px-2 text-right tabular-nums';
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm md:text-base">
        <thead>
          <tr className="text-sm text-mut text-right">
            <th scope="col" className="py-2 pr-2 text-left font-medium">รถ</th>
            <th scope="col" className="px-2 font-medium">ตรงเวลา / ทั้งหมด</th>
            <th scope="col" className="px-2 font-medium">% ตรงเวลา</th>
            {hasScore && <th scope="col" className="px-2 font-medium">คะแนน</th>}
            {hasMonth && <th scope="col" className="px-2 font-medium">% ในเว็บ</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.car} className="border-t border-line">
              <th scope="row" className="py-2.5 pr-2 text-left font-normal min-w-40">
                <span className="font-semibold">{row.car}</span> {row.name}
                <span className="block text-sm text-mut">
                  {row.branch}
                  {row.exemptFrom && ` · ยกเว้นวันที่ ${Number(row.exemptFrom.slice(8))}–${Number(row.exemptTo.slice(8))}`}
                </span>
              </th>
              <td className={cell}>{formatCount(row.onTime)} / {formatCount(row.jobs)}</td>
              <td className={`${cell} font-semibold`}>{formatPercent(row.percent)}</td>
              {hasScore && <td className={cell}>{row.score ?? '–'}</td>}
              {hasMonth && (
                <td className={`${cell} ${row.isDifferent ? 'text-warn font-semibold' : 'text-mut'}`}>
                  {row.isInApp ? formatPercent(row.appPercent) : 'ไม่มีรถนี้'}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AutoPullView({ currentUser, allMonths, initialMonthKey, onSignedOut }) {
  const { token } = currentUser;
  const months = useMemo(listMonths, []);
  const [monthKey, setMonthKey] = useState(() => (months.some((m) => m.key === initialMonthKey) ? initialMonthKey : months[0].key));
  const [branch, setBranch] = useState('all');
  const [exemptFrom, setExemptFrom] = useState('');
  const [exemptTo, setExemptTo] = useState('');
  const [saved, setSaved] = useState({ monthKey: null, rows: [] });
  const [isPulling, setIsPulling] = useState(false);
  const [error, setError] = useState('');
  const [show, setShow] = useState('all');

  const showError = (code) => (code === 'signed_out' ? onSignedOut() : setError(describeServerError(code)));

  useEffect(() => {
    let isCurrent = true;
    callServer('getOnTime', { token, monthKey }).then((result) => {
      if (!isCurrent) return;
      setSaved({ monthKey, rows: result.ok ? result.rows : [], isUnreadable: !result.ok });
      if (!result.ok) showError(result.error);
    });
    return () => {
      isCurrent = false;
    };
    // Reloads only for another month
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey]);

  const { directory, hasMonth } = useMemo(() => {
    const source = allMonths.filter((m) => m.csv && m.key <= monthKey).sort((a, b) => b.key.localeCompare(a.key))[0];
    return { directory: buildCarDirectory(getCachedParsedMonth(source)?.vehicles || []), hasMonth: source?.key === monthKey };
  }, [allMonths, monthKey]);

  const isLoading = saved.monthKey !== monthKey;
  const rows = useMemo(
    () => (isLoading ? [] : describeRows(saved.rows, directory, monthKey, hasMonth)),
    [isLoading, saved, directory, monthKey, hasMonth]
  );
  const inBranch = branch === 'all' ? rows : rows.filter((row) => row.branch === branch);
  const different = inBranch.filter((row) => row.isDifferent);
  const shown = show === 'different' ? different : inBranch;

  const selectMonth = (key) => {
    setMonthKey(key);
    setExemptFrom('');
    setExemptTo('');
    setShow('all');
    setError('');
  };

  const pull = async () => {
    setError('');
    if (Boolean(exemptFrom) !== Boolean(exemptTo) || exemptFrom > exemptTo) {
      showError('bad_exempt_dates');
      return;
    }
    setIsPulling(true);
    try {
      const cars = branch === 'all' ? ALL_CARS : directory.getCodes(branch);
      const result = await callServer('pullOnTime', { token, monthKey, cars, exemptFrom, exemptTo });
      if (!result.ok) {
        showError(result.error);
        return;
      }
      const XLSX = await import('@e965/xlsx');
      const stamp = { exemptFrom, exemptTo, pulledAt: new Date().toISOString(), pulledBy: currentUser.name };
      const pulled = result.files.flatMap((file) => readReportFile(XLSX, file)).map((row) => ({ ...row, ...stamp }));
      if (pulled.length === 0) {
        setError('เว็บรายงานยังไม่มีข้อมูลของเดือนและสาขานี้');
        return;
      }
      // Pulling one branch keeps the other branches as they were
      const others = branch === 'all' ? [] : saved.rows.filter((row) => directory.getBranch(row.car) !== branch);
      const next = [...others, ...pulled];
      setSaved({ monthKey, rows: next });
      const stored = await callServer('saveOnTime', { token, monthKey, rows: next, scope: branch === 'all' ? 'ทุกสาขา' : branch });
      if (stored.error === 'signed_out') onSignedOut();
      else if (!stored.ok) setError('ดึงข้อมูลได้แล้ว แต่บันทึกลง Google Sheet ไม่สำเร็จ กรุณากดดึงอีกครั้ง');
    } catch {
      setError('อ่านไฟล์จากเว็บรายงานไม่ได้ รูปแบบรายงานอาจเปลี่ยนไป');
    } finally {
      setIsPulling(false);
    }
  };

  const jobs = inBranch.reduce((sum, row) => sum + row.jobs, 0);
  const onTime = inBranch.reduce((sum, row) => sum + row.onTime, 0);
  const lastPull = inBranch.reduce((latest, row) => (row.pulledAt > latest.pulledAt ? row : latest), { pulledAt: '' });
  const hasScore = isScoredMonth(monthKey);
  const { label } = describeMonth(monthKey);

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading eyebrow="ดึงข้อมูลอัตโนมัติ" title="1.1 จัดส่งตรงเวลา">
        <fieldset disabled={isPulling} className="contents">
          <MonthField months={months} value={monthKey} onChange={selectMonth} />
          <BranchField branches={directory.branches} value={branch} onChange={setBranch} />
        </fieldset>
        <button
          type="button"
          // A branch pull is merged into the saved rows, so those must have loaded first
          disabled={isPulling || isLoading || (branch !== 'all' && saved.isUnreadable)}
          onClick={pull}
          className={`${PRIMARY_BUTTON} self-end max-md:w-full`}
        >
          {isPulling ? 'กำลังดึงข้อมูล' : 'ดึงข้อมูล'}
        </button>
      </PageHeading>

      <details className="bg-white border border-line rounded-xl px-4 md:px-6">
        <summary className="min-h-11 py-2.5 font-semibold cursor-pointer">วันยกเว้น KPI (ถ้ามี)</summary>
        <fieldset disabled={isPulling} className="pb-4 flex flex-wrap items-end gap-3 md:gap-4">
          <DateField label="ตั้งแต่วันที่" monthKey={monthKey} value={exemptFrom} onChange={setExemptFrom} />
          <DateField label="ถึงวันที่" monthKey={monthKey} value={exemptTo} onChange={setExemptTo} />
          <p className="basis-full text-sm text-mut">
            ใช้กับ{branch === 'all' ? 'ทุกสาขา ถ้ายกเว้นเฉพาะบางสาขา ให้เลือกสาขานั้นก่อนกดดึง' : `สาขา${branch}เท่านั้น สาขาอื่นไม่เปลี่ยน`}
          </p>
        </fieldset>
      </details>

      {error && <p role="alert" className="text-warn font-semibold">{error}</p>}

      {inBranch.length === 0 ? (
        <EmptyState title={isLoading ? 'กำลังเปิดข้อมูล' : `ยังไม่ได้ดึงข้อมูล${label}`}>
          {!isLoading && 'กดดึงข้อมูลครั้งเดียว ระบบจะดึง คิดคะแนน และบันทึกให้'}
        </EmptyState>
      ) : (
        <>
          <KeyFigures
            items={[
              { label: 'รถที่ดึงได้', value: `${inBranch.length} คัน`, note: branch === 'all' ? 'ทุกสาขา' : branch },
              { label: 'ส่งตรงเวลา', value: jobs ? `${((onTime / jobs) * 100).toFixed(2)}%` : 'ไม่มี', note: `${formatCount(onTime)} จาก ${formatCount(jobs)} งาน` },
              hasScore
                ? { label: 'ได้คะแนนเต็ม 25', value: `${inBranch.filter((row) => row.score === 25).length} คัน`, note: 'ตามเกณฑ์แต่ละกลุ่ม' }
                : { label: 'คะแนน', value: 'ไม่คิด', note: 'เดือนนี้ใช้เกณฑ์ชุดเก่า' },
              hasMonth
                ? { label: 'ไม่ตรงกับในเว็บ', value: `${different.length} คัน`, note: 'เทียบ % ของรถคันเดียวกัน', noteClass: different.length ? 'text-warn' : undefined }
                : { label: 'เทียบกับในเว็บ', value: 'ยังไม่ได้', note: 'เว็บยังไม่มีเดือนนี้' },
            ]}
          />
          <Card
            title={label}
            note={`ดึงล่าสุด ${formatTime(lastPull.pulledAt)} โดย ${lastPull.pulledBy}${hasScore && !hasMonth ? ' · คะแนนใช้กลุ่มรถจากเดือนล่าสุดที่มีในเว็บ' : ''}`}
            actions={
              <div className="flex flex-wrap gap-2">
                {hasMonth && (
                  <ChoiceButtons
                    label="เลือกรายการที่แสดง"
                    options={[{ value: 'all', label: 'ทั้งหมด' }, { value: 'different', label: 'ไม่ตรงกับในเว็บ' }]}
                    value={show}
                    onChange={setShow}
                  />
                )}
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      `1.1_${monthKey}_${branch === 'all' ? 'ทุกสาขา' : branch}.csv`,
                      CSV_HEADERS,
                      shown.map((r) => [r.car, r.name, r.branch, r.jobs, r.onTime, r.percent, r.score, r.appPercent, r.exemptFrom, r.exemptTo])
                    )
                  }
                  className={PLAIN_BUTTON}
                >
                  ดาวน์โหลด
                </button>
              </div>
            }
          >
            {shown.length ? (
              <ResultTable rows={shown} hasScore={hasScore} hasMonth={hasMonth} />
            ) : (
              <p className="py-6 text-center text-mut">ตรงกับในเว็บทุกคัน</p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
