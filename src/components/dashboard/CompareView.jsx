import React, { useMemo } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useParsedMonths } from '../../hooks/useParsedMonths';
import { getCachedParsedMonth } from '../../utils/parser';
import {
  GROUP_NAMES,
  describeMonth,
  filterByBranch,
  findSamePerson,
  formatBaht,
  formatChange,
  formatCount,
  formatScore,
  getChangeColor,
  getMonthsOfYear,
  summarizeVehicles,
} from '../../utils/dashboardData';
import { BranchField, Card, MonthField, ScoreTrend } from './ui';
import PersonPicker from './PersonPicker';

const MODES = [
  { value: 'branch', label: 'รายสาขา' },
  { value: 'person', label: 'รายบุคคล' },
];

function Side({ monthKey, summary, isPerson, className }) {
  const detail =
    summary &&
    (isPerson
      ? `ส่ง ${formatCount(summary.delivered)} ถัง`
      : `ผ่านเกณฑ์ ${summary.passCount} จาก ${summary.count} คัน`);
  return (
    <div className={`bg-white border-t-4 px-4 py-3.5 md:px-6 md:py-5 ${className}`}>
      <div className="font-semibold max-md:text-sm">{describeMonth(monthKey).label}</div>
      <div className="text-[28px] md:text-[44px] leading-tight font-semibold">
        {summary ? `${formatScore(summary.score)}%` : 'ไม่มีข้อมูล'}
      </div>
      {summary && <div className="mt-1 text-sm text-mut">เงินรางวัล {formatBaht(summary.reward)} · {detail}</div>}
    </div>
  );
}

export default function CompareView({
  vehicles,
  allMonths,
  selectedMonthKey,
  onSelectMonth,
  baseMonthKey,
  onSelectBaseMonth,
  mode,
  onSelectMode,
  branches,
  selectedBranch,
  onSelectBranch,
  person,
  onSelectPerson,
}) {
  const isMobile = useIsMobile();
  const isPerson = mode === 'person';
  const { year } = describeMonth(selectedMonthKey);

  const summarize = useMemo(
    () => (list) => {
      if (!isPerson) return summarizeVehicles(filterByBranch(list, selectedBranch));
      const match = findSamePerson(list, person);
      return match && summarizeVehicles([match]);
    },
    [isPerson, selectedBranch, person]
  );

  const baseMonth = allMonths.find((m) => m.key === baseMonthKey);
  const before = useMemo(() => summarize(getCachedParsedMonth(baseMonth)?.vehicles || []), [summarize, baseMonth]);
  const after = useMemo(() => summarize(vehicles), [summarize, vehicles]);

  const yearMonths = useMemo(() => getMonthsOfYear(allMonths, year), [allMonths, year]);
  const parsedMonths = useParsedMonths(yearMonths);
  const trend = useMemo(
    () => parsedMonths && yearMonths.map((m, i) => ({ key: m.key, value: summarize(parsedMonths[i])?.score ?? null })),
    [parsedMonths, yearMonths, summarize]
  );
  const personOptions = useMemo(() => filterByBranch(vehicles, selectedBranch), [vehicles, selectedBranch]);

  const isSameMonth = baseMonthKey === selectedMonthKey;
  const canCompare = Boolean(before && after) && !isSameMonth;
  const change = canCompare ? after.score - before.score : 0;
  const groups = GROUP_NAMES.map((name, i) => ({
    name,
    before: before?.groups[i] ?? null,
    after: after?.groups[i] ?? null,
    change: canCompare ? after.groups[i] - before.groups[i] : null,
  }));
  const scale = Math.max(100, ...groups.flatMap((g) => [g.before || 0, g.after || 0]));

  let headline = 'ไม่มีข้อมูลครบทั้ง 2 เดือน จึงเทียบไม่ได้';
  if (isSameMonth) headline = 'เลือกเดือนที่ต่างกันเพื่อดูการเปลี่ยนแปลง';
  else if (canCompare && Math.abs(change) < 0.05) headline = 'คะแนนเท่ากันทั้ง 2 เดือน';
  else if (canCompare) {
    const main = [...groups].sort((a, b) => (change < 0 ? a.change - b.change : b.change - a.change))[0];
    headline = `คะแนน${change < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} ${formatScore(Math.abs(change))} จุด กลุ่มที่เปลี่ยนมากที่สุดคือ${main.name}`;
  }

  let subject = selectedBranch === 'all' ? 'ทุกสาขา' : `สาขา${selectedBranch}`;
  if (isPerson) subject = person ? `${person.general.fullName} · รถ ${person.general.carCode} · สาขา${person.general.branch}` : '';

  return (
    <div className="space-y-4 md:space-y-6">
      <section aria-label="เลือกสิ่งที่จะเทียบ" className="flex flex-wrap items-end gap-3 md:gap-4">
        <div role="group" aria-label="เทียบแบบ" className="flex gap-1 p-1 rounded-[10px] bg-track max-md:basis-full">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={mode === m.value}
              onClick={() => onSelectMode(m.value)}
              className={`flex-1 min-h-11 px-5 whitespace-nowrap rounded-[7px] font-semibold cursor-pointer ${mode === m.value ? 'bg-white' : ''}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <BranchField branches={branches} value={selectedBranch} onChange={onSelectBranch} />
        {isPerson && (
          <PersonPicker vehicles={vehicles} options={personOptions} person={person} onSelect={onSelectPerson} />
        )}
        <div className="max-md:grid max-md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] md:flex gap-3 md:gap-4 max-md:basis-full">
          <MonthField label="เดือนที่ 1" months={allMonths} value={baseMonthKey} onChange={onSelectBaseMonth} />
          <MonthField label="เดือนที่ 2" months={allMonths} value={selectedMonthKey} onChange={onSelectMonth} />
        </div>
      </section>

      <div>
        <p className="text-sm text-mut">{subject}</p>
        <h1 className="mt-1 text-[22px] md:text-[30px] leading-snug font-semibold text-balance">{headline}</h1>
      </div>

      <section aria-label="ผลสองเดือน" className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-6">
        <Side monthKey={baseMonthKey} summary={before} isPerson={isPerson} className="border-ash" />
        <Side monthKey={selectedMonthKey} summary={after} isPerson={isPerson} className="border-sea" />
        <div className="max-md:col-span-2 bg-ink text-white px-4 py-3.5 md:p-6">
          <div className="font-semibold">ต่างกัน</div>
          <div className="text-[28px] md:text-[44px] leading-tight font-semibold">
            {canCompare ? formatChange(change, { unit: 'จุด' }) : 'เทียบไม่ได้'}
          </div>
          {canCompare && (
            <div className="mt-1 text-sm text-[#D3DEEA]">
              เงินรางวัล {formatChange(after.reward - before.reward, { decimals: 0, unit: 'บาท' })}
            </div>
          )}
        </div>
      </section>

      <div className="grid lg:grid-cols-[4fr_5fr] gap-4 md:gap-6">
        <Card title="คะแนนแยก 4 กลุ่มงาน">
          <div className="flex flex-wrap gap-x-5 gap-y-1 mb-4 text-sm text-mut">
            {[[baseMonthKey, 'bg-ash'], [selectedMonthKey, 'bg-sea']].map(([key, color]) => (
              <span key={color} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={`w-3 h-3 rounded-[3px] ${color}`} />
                {describeMonth(key).label}
              </span>
            ))}
          </div>
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.name}>
                <div className="flex justify-between gap-3 mb-1.5 font-semibold">
                  <span>{g.name}</span>
                  {g.change !== null && <span className={getChangeColor(g.change)}>{formatChange(g.change)}</span>}
                </div>
                {[[g.before, 'bg-ash', ''], [g.after, 'bg-sea', 'font-semibold']].map(([value, color, weight]) => (
                  <div key={color} className="grid grid-cols-[minmax(0,1fr)_52px] gap-3 items-center text-sm">
                    <div className={`h-3 rounded-[3px] ${color}`} style={{ width: `${Math.max(0, ((value || 0) / scale) * 100)}%` }} />
                    <div className={`text-right ${weight}`}>{value === null ? 'ไม่มี' : formatScore(value)}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Card>
        <Card title={`แนวโน้มปี ${year}`} note="จุดทึบคือเดือนที่กำลังเทียบ ตัวเลขสีส้มคือต่ำกว่าเกณฑ์">
          <ScoreTrend points={trend} marked={[baseMonthKey, selectedMonthKey]} isMobile={isMobile} label={`กราฟเส้นคะแนนรายเดือน ปี ${year}`} />
        </Card>
      </div>
    </div>
  );
}
