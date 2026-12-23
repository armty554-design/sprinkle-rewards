import React, { useMemo } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useParsedMonths } from '../../hooks/useParsedMonths';
import { getCachedParsedMonth } from '../../utils/parser';
import {
  describeMonth,
  filterByBranch,
  findSamePerson,
  formatBaht,
  formatScore,
  getDefectTitle,
  getMonthsOfYear,
  getPreviousMonth,
} from '../../utils/dashboardData';
import { BranchField, Card, EmptyState, MonthField, PageHeading, ScoreTrend, SelectField } from './ui';
import PersonPicker from './PersonPicker';
import RewardLines from './RewardLines';

/** One person's month. With `isSelf`, `vehicles` holds only the signed-in person's own cars. */
export default function PersonView({
  vehicles,
  person,
  onSelectPerson,
  allMonths,
  selectedMonthKey,
  onSelectMonth,
  branches = [],
  selectedBranch = 'all',
  onSelectBranch,
  isSelf = false,
  onShowDetail,
  onPrint,
}) {
  const isMobile = useIsMobile();
  const month = describeMonth(selectedMonthKey);
  const previousMonth = getPreviousMonth(allMonths, selectedMonthKey);
  const before = previousMonth && person ? findSamePerson(getCachedParsedMonth(previousMonth)?.vehicles, person) : null;

  const yearMonths = useMemo(() => getMonthsOfYear(allMonths, month.year), [allMonths, month.year]);
  const parsedMonths = useParsedMonths(yearMonths);
  const trend = useMemo(
    () =>
      parsedMonths &&
      yearMonths.map((m, i) => ({ key: m.key, value: findSamePerson(parsedMonths[i], person)?.totals.totalPercent ?? null })),
    [parsedMonths, yearMonths, person]
  );
  const options = useMemo(() => filterByBranch(vehicles, selectedBranch), [vehicles, selectedBranch]);

  const filters = (
    <>
      {!isSelf && <BranchField branches={branches} value={selectedBranch} onChange={onSelectBranch} />}
      {!isSelf && <PersonPicker vehicles={vehicles} options={options} person={person} onSelect={onSelectPerson} />}
      {isSelf && vehicles.length > 1 && (
        <SelectField label="รถของฉัน" value={person?.id || ''} onChange={(id) => onSelectPerson(vehicles.find((v) => v.id === id))}>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>{v.general.carCode}</option>
          ))}
        </SelectField>
      )}
      <MonthField months={allMonths} value={selectedMonthKey} onChange={onSelectMonth} />
    </>
  );

  if (!person) {
    return (
      <div className="space-y-4 md:space-y-6">
        <PageHeading eyebrow={month.label} title="ไม่พบข้อมูลในเดือนนี้">{filters}</PageHeading>
        <EmptyState title="ยังไม่มีผลคะแนน">ลองเลือกเดือนอื่นเพื่อดูผลคะแนนย้อนหลัง</EmptyState>
      </div>
    );
  }

  const { general, totals } = person;
  const change = before ? totals.totalPercent - before.totals.totalPercent : null;
  let changeText = '';
  if (change !== null) {
    changeText =
      Math.abs(change) < 0.05
        ? ' เท่ากับเดือนก่อน'
        : ` ${change < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} ${formatScore(Math.abs(change))} จุดจาก${describeMonth(previousMonth.key).full}`;
  }
  const failed = person.defects;

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading
        eyebrow={`${general.fullName} · รถ ${general.carCode} · สาขา${general.branch} · ${month.label}`}
        title={`ได้คะแนน ${formatScore(totals.totalPercent)}%${changeText} ได้เงินรางวัล ${formatBaht(totals.totalReward)}`}
      >
        {filters}
      </PageHeading>

      <div className="grid lg:grid-cols-[2fr_3fr] gap-4 md:gap-6">
        <Card title="เงินรางวัลมาจากไหน" className="max-lg:order-2">
          <RewardLines vehicle={person} />
        </Card>
        <Card title={`คะแนนปี ${month.year}`} note="ตัวเลขสีส้มคือเดือนที่ต่ำกว่าเกณฑ์">
          <ScoreTrend points={trend} marked={[selectedMonthKey]} isMobile={isMobile} label={`กราฟเส้นคะแนนรายเดือน ปี ${month.year}`} />
        </Card>
      </div>

      <Card
        title={failed.length ? `หัวข้อที่ตกเกณฑ์ ${failed.length} ข้อ` : 'ไม่มีหัวข้อที่ตกเกณฑ์'}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onShowDetail} className="min-h-11 px-4 rounded-lg border border-edge font-semibold cursor-pointer hover:bg-ground">
              ดูเกณฑ์ทุกข้อ
            </button>
            <button type="button" onClick={() => onPrint(person)} className="min-h-11 px-4 rounded-lg border border-edge font-semibold cursor-pointer hover:bg-ground">
              พิมพ์สลิป
            </button>
          </div>
        }
      >
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-x-8">
          {failed.map((topic, i) => (
            <div key={`${topic.code}-${i}`} className="py-3.5 border-t border-line">
              <div className="font-semibold">{getDefectTitle(topic)}</div>
              <div className="text-sm text-mut">{topic.detail}</div>
              <div className="text-sm font-semibold text-warn">{topic.impact}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
