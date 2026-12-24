import React, { useMemo, useState } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useParsedMonths } from '../../hooks/useParsedMonths';
import { getCachedParsedMonth } from '../../utils/parser';
import {
  NEAR_PASS_POINTS,
  PASS_PERCENT,
  describeMonth,
  filterByBranch,
  formatBaht,
  formatChange,
  formatCount,
  formatScore,
  getChangeColor,
  getFollowUps,
  getMonthsOfYear,
  getNearPass,
  getPreviousMonth,
  getScoreChanges,
  getTopFailedTopics,
  summarizeVehicles,
} from '../../utils/dashboardData';
import { downloadPeopleCsv } from '../../utils/exportCsv';
import { BranchField, Card, ChoiceButtons, EmptyState, KeyFigures, MonthField, PageHeading, ScoreTrend } from './ui';

const WATCH_LIMIT = 5;
// Branches are ranked by share of cars that pass, on every page
const passRate = (summary) => summary.passCount / summary.count;
const formatPassRate = (summary) => `${Math.round(passRate(summary) * 100)}%`;
const SORTS = {
  passHigh: { label: 'ผ่านเกณฑ์มากสุด', compare: (a, b) => passRate(b.now) - passRate(a.now) || b.now.score - a.now.score },
  passLow: { label: 'ผ่านเกณฑ์น้อยสุด', compare: (a, b) => passRate(a.now) - passRate(b.now) || a.now.score - b.now.score },
  drop: { label: 'คะแนนลดลงมากสุด', compare: (a, b) => (a.change ?? Infinity) - (b.change ?? Infinity) },
};
const SORT_OPTIONS = Object.entries(SORTS).map(([value, { label }]) => ({ value, label }));

export default function OverviewView({
  vehicles,
  allMonths,
  selectedMonthKey,
  onSelectMonth,
  branches,
  selectedBranch,
  onSelectBranch,
  onSelectPerson,
}) {
  const isMobile = useIsMobile();
  const [sort, setSort] = useState('passHigh');
  const [openList, setOpenList] = useState(null);

  const month = describeMonth(selectedMonthKey);
  const previousMonth = useMemo(() => getPreviousMonth(allMonths, selectedMonthKey), [allMonths, selectedMonthKey]);
  const previousName = previousMonth ? describeMonth(previousMonth.key).short : '';
  const previousVehicles = useMemo(
    () => (previousMonth && getCachedParsedMonth(previousMonth)?.vehicles) || [],
    [previousMonth]
  );

  const scoped = useMemo(() => filterByBranch(vehicles, selectedBranch), [vehicles, selectedBranch]);
  const now = useMemo(() => summarizeVehicles(scoped), [scoped]);
  const before = useMemo(
    () => summarizeVehicles(filterByBranch(previousVehicles, selectedBranch)),
    [previousVehicles, selectedBranch]
  );
  const changes = useMemo(() => getScoreChanges(scoped, previousVehicles), [scoped, previousVehicles]);
  const followUps = useMemo(() => getFollowUps(changes), [changes]);
  const nearPass = useMemo(() => getNearPass(scoped), [scoped]);
  const failedTopics = useMemo(() => getTopFailedTopics(scoped), [scoped]);

  const branchRows = useMemo(
    () =>
      branches.map((branch) => {
        const current = summarizeVehicles(filterByBranch(vehicles, branch));
        const earlier = summarizeVehicles(filterByBranch(previousVehicles, branch));
        return { branch, now: current, before: earlier, change: earlier ? current.score - earlier.score : null };
      }),
    [branches, vehicles, previousVehicles]
  );
  const sortedRows = useMemo(() => [...branchRows].sort(SORTS[sort].compare), [branchRows, sort]);

  const yearMonths = useMemo(() => getMonthsOfYear(allMonths, month.year), [allMonths, month.year]);
  const parsedMonths = useParsedMonths(yearMonths);
  const trend = useMemo(
    () =>
      parsedMonths &&
      yearMonths.map((m, i) => ({
        key: m.key,
        value: summarizeVehicles(filterByBranch(parsedMonths[i], selectedBranch))?.score ?? null,
      })),
    [parsedMonths, yearMonths, selectedBranch]
  );

  const isAll = selectedBranch === 'all';
  const watchItems = isAll
    ? branchRows
        .filter((r) => r.change !== null && r.change < 0)
        .sort(SORTS.drop.compare)
        .slice(0, WATCH_LIMIT)
        .map((r) => ({
          key: r.branch,
          title: r.branch,
          from: r.before.score,
          to: r.now.score,
          change: r.change,
          open: () => onSelectBranch(r.branch),
        }))
    : changes
        .filter((c) => c.change < 0)
        .slice(0, WATCH_LIMIT)
        .map((c) => ({
          key: c.vehicle.id,
          title: `${c.vehicle.general.carCode} ${c.vehicle.general.fullName}`,
          from: c.from,
          to: c.to,
          change: c.change,
          open: () => onSelectPerson(c.vehicle),
        }));

  const filters = (
    <>
      <BranchField branches={branches} value={selectedBranch} onChange={onSelectBranch} />
      <MonthField months={allMonths} value={selectedMonthKey} onChange={onSelectMonth} />
      {scoped.length > 0 && (
        <button
          type="button"
          onClick={() => downloadPeopleCsv(scoped, selectedMonthKey, selectedBranch)}
          className="self-end min-h-11 px-4 rounded-lg border border-edge bg-white font-semibold cursor-pointer hover:bg-ground"
        >
          ดาวน์โหลดเป็น Excel
        </button>
      )}
    </>
  );
  const eyebrow = `${isAll ? 'ทุกสาขา' : `สาขา${selectedBranch}`} · ${month.label}`;

  if (!now) {
    return (
      <div className="space-y-4 md:space-y-6">
        <PageHeading eyebrow={eyebrow} title="ยังไม่มีข้อมูลของเดือนนี้">{filters}</PageHeading>
        <EmptyState title="ไม่พบข้อมูล">ลองเลือกสาขาหรือเดือนอื่น</EmptyState>
      </div>
    );
  }

  const scoreChange = before ? now.score - before.score : null;
  const scoreText =
    scoreChange === null
      ? `คะแนนเฉลี่ย ${formatScore(now.score)}%`
      : Math.abs(scoreChange) < 0.05
        ? 'คะแนนเฉลี่ยเท่าเดือนก่อน'
        : `คะแนนเฉลี่ย${scoreChange < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} ${formatScore(Math.abs(scoreChange))} จุด`;
  const lowText = now.lowCount
    ? `และมี ${now.lowCount} จาก ${now.count} คันที่ต่ำกว่าเกณฑ์ ${PASS_PERCENT}%`
    : `และรถทุกคันผ่านเกณฑ์ ${PASS_PERCENT}%`;

  const figure = (label, value, pick, options) => {
    const change = before ? pick(now) - pick(before) : null;
    return {
      label,
      value,
      note: change === null ? 'ไม่มีเดือนก่อนให้เทียบ' : `${formatChange(change, options)} จาก ${previousName}`,
      noteClass: change === null ? 'text-mut' : getChangeColor(change),
    };
  };

  const followUpGroups = [
    { key: 'nearPass', list: nearPass, text: `คนที่ใกล้ผ่าน ขาดไม่เกิน ${NEAR_PASS_POINTS} จุด` },
    previousMonth && { key: 'bigDrops', list: followUps.bigDrops, text: `คนที่คะแนนลดลงตั้งแต่ 10 จุดจาก ${previousName}` },
    previousMonth && { key: 'lowTwice', list: followUps.lowTwice, text: 'คนที่ต่ำกว่าเกณฑ์ 2 เดือนติดกัน' },
  ].filter(Boolean);

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading eyebrow={eyebrow} title={`${scoreText} ${lowText}`}>{filters}</PageHeading>

      <KeyFigures
        items={[
          figure('คะแนนเฉลี่ย', `${formatScore(now.score)}%`, (s) => s.score, { unit: 'จุด' }),
          figure(`รถที่ผ่านเกณฑ์ ${formatPassRate(now)}`, `${now.passCount} / ${now.count} คัน`, (s) => s.passCount, { decimals: 0, unit: 'คัน' }),
          figure('เงินรางวัลรวม', formatBaht(now.reward), (s) => s.reward, { decimals: 0, unit: 'บาท' }),
          figure('ยอดส่ง', `${formatCount(now.delivered)} ถัง`, (s) => s.delivered, { decimals: 0, unit: 'ถัง' }),
        ]}
      />

      <div className="grid lg:grid-cols-[2fr_3fr] gap-4 md:gap-6">
        <Card title="ต้องดูก่อน" note={`${isAll ? 'สาขา' : 'พี่สปริงเคิล'}ที่คะแนนลดลงมากที่สุดจากเดือนก่อน`}>
          {watchItems.length === 0 && (
            <p className="py-3 border-t border-line text-mut">
              {before ? 'ไม่มีคะแนนที่ลดลงจากเดือนก่อน' : 'ไม่มีเดือนก่อนให้เทียบ'}
            </p>
          )}
          {watchItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.open}
              className="w-full min-h-11 py-2.5 border-t border-line grid grid-cols-[minmax(0,1fr)_auto_64px] gap-3 items-center text-left cursor-pointer hover:bg-ground"
            >
              <span className="font-semibold truncate">{item.title}</span>
              <span className="text-sm text-mut">{formatScore(item.from)} → {formatScore(item.to)}</span>
              <span className="text-right font-semibold text-warn">{formatChange(item.change)}</span>
            </button>
          ))}
        </Card>
        <Card title={`คะแนนเฉลี่ยปี ${month.year}`} note="ตัวเลขสีส้มคือเดือนที่ต่ำกว่าเกณฑ์">
          <ScoreTrend points={trend} marked={[selectedMonthKey]} isMobile={isMobile} label={`กราฟเส้นคะแนนเฉลี่ยรายเดือน ปี ${month.year}`} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-[2fr_1fr] gap-4 md:gap-6 items-start">
        <Card
          title="เทียบทุกสาขา"
          actions={<ChoiceButtons label="เรียงตาม" options={SORT_OPTIONS} value={sort} onChange={setSort} />}
        >
          <table className="w-full text-[15px]">
            <thead className="max-md:hidden text-sm text-mut">
              <tr>
                <th scope="col" className="py-2 px-3 text-left font-medium">สาขา</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">รถผ่านเกณฑ์</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">คะแนนเฉลี่ย</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">{previousName ? `คะแนนเทียบ ${previousName}` : 'คะแนนเปลี่ยนแปลง'}</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">เงินรางวัล</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((r) => (
                <tr key={r.branch} className={`border-t border-line ${r.branch === selectedBranch ? 'bg-pale' : ''}`}>
                  <th scope="row" className="py-1 md:px-3 text-left font-semibold">
                    <button type="button" onClick={() => onSelectBranch(r.branch)} className="min-h-9 text-left cursor-pointer hover:text-sea">
                      {r.branch}
                      <span className="md:hidden block text-sm font-normal text-mut">
                        ผ่าน {r.now.passCount} / {r.now.count} คัน · {formatBaht(r.now.reward)}
                      </span>
                    </button>
                  </th>
                  <td className="max-md:hidden py-1 px-3 text-right whitespace-nowrap">
                    <span className="font-semibold">{formatPassRate(r.now)}</span>
                    <span className="text-sm text-mut"> ({r.now.passCount} / {r.now.count})</span>
                  </td>
                  <td className={`py-1 md:px-3 text-right font-semibold max-md:text-lg ${r.now.score < PASS_PERCENT ? 'text-warn' : ''}`}>
                    {formatScore(r.now.score)}
                  </td>
                  <td className={`py-1 pl-2 md:px-3 text-right whitespace-nowrap ${r.change === null ? 'text-mut' : getChangeColor(r.change)}`}>
                    {r.change === null ? 'ไม่มี' : formatChange(r.change)}
                  </td>
                  <td className="max-md:hidden py-1 px-3 text-right">{formatBaht(r.now.reward)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="space-y-4 md:space-y-6 min-w-0">
          <Card title="หัวข้อที่ตกเกณฑ์มากที่สุด" note={`นับจากรถ ${now.count} คันในเดือน${month.full}`}>
            <div className="space-y-4">
              {failedTopics.length === 0 && <p className="text-mut">ไม่มีหัวข้อที่ตกเกณฑ์</p>}
              {failedTopics.map((t) => (
                <div key={t.code}>
                  <div className="flex justify-between gap-3">
                    <span>{t.code} {t.title}</span>
                    <span className="font-semibold whitespace-nowrap">{t.count} คัน</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded bg-track">
                    <div className="h-2 rounded bg-sea" style={{ width: `${(t.count / now.count) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
          {(previousMonth || nearPass.length > 0) && (
            <Card title="พี่สปริงเคิลที่ควรติดตาม">
              {followUpGroups.map(({ key, list, text }) => (
                <div key={key} className="border-t border-line py-2">
                  <button
                    type="button"
                    disabled={list.length === 0}
                    aria-expanded={openList === key}
                    onClick={() => setOpenList(openList === key ? null : key)}
                    className="w-full grid grid-cols-[56px_minmax(0,1fr)_auto] gap-3 items-center text-left enabled:cursor-pointer"
                  >
                    <span className="text-[28px] leading-snug font-semibold">{list.length}</span>
                    <span>{text}</span>
                    {list.length > 0 && <span className="text-sm font-semibold text-sea">{openList === key ? 'ซ่อน' : 'ดูรายชื่อ'}</span>}
                  </button>
                  {openList === key && (
                    <ul className="mt-1 max-h-72 overflow-y-auto">
                      {list.map((c) => (
                        <li key={c.vehicle.id}>
                          <button
                            type="button"
                            onClick={() => onSelectPerson(c.vehicle)}
                            className="w-full min-h-11 py-1.5 flex justify-between items-center gap-3 text-left text-sm border-t border-line cursor-pointer hover:bg-ground"
                          >
                            <span className="truncate">{c.vehicle.general.carCode} {c.vehicle.general.fullName}</span>
                            <span className="whitespace-nowrap font-semibold">{c.from === undefined ? '' : `${formatScore(c.from)} → `}{formatScore(c.to)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
