import React, { useMemo, useState } from 'react';
import { describeMonth, filterByBranch, formatScore } from '../../utils/dashboardData';
import { isComplaintDefect } from '../../utils/complaints';
import { BranchField, Card, EmptyState, MonthField, PageHeading, SelectField } from './ui';

export default function ComplaintsView({
  vehicles,
  allMonths,
  selectedMonthKey,
  onSelectMonth,
  branches,
  selectedBranch,
  onSelectBranch,
  onSelectPerson,
}) {
  const [topic, setTopic] = useState('all');
  const month = describeMonth(selectedMonthKey);

  const records = useMemo(
    () =>
      filterByBranch(vehicles, selectedBranch).flatMap((vehicle) =>
        vehicle.defects.filter(isComplaintDefect).map((defect) => ({ vehicle, defect }))
      ),
    [vehicles, selectedBranch]
  );
  const topics = useMemo(() => {
    const byCode = new Map();
    records.forEach(({ defect }) => {
      const entry = byCode.get(defect.code) || { title: defect.title, count: 0 };
      entry.count += 1;
      byCode.set(defect.code, entry);
    });
    return [...byCode].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  }, [records]);

  // A topic picked earlier may not exist in the newly chosen branch or month
  const shownTopic = topics.some(([code]) => code === topic) ? topic : 'all';
  const shown = shownTopic === 'all' ? records : records.filter((r) => r.defect.code === shownTopic);
  const peopleCount = new Set(shown.map((r) => r.vehicle.id)).size;

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading
        eyebrow={`${selectedBranch === 'all' ? 'ทุกสาขา' : `สาขา${selectedBranch}`} · ${month.label}`}
        title={shown.length ? `ข้อร้องเรียน ${shown.length} รายการ จากรถ ${peopleCount} คัน` : 'ไม่มีข้อร้องเรียน'}
      >
        <BranchField branches={branches} value={selectedBranch} onChange={onSelectBranch} />
        <MonthField months={allMonths} value={selectedMonthKey} onChange={onSelectMonth} />
        <SelectField label="หัวข้อ" value={shownTopic} onChange={setTopic} className="md:w-72 max-md:basis-full">
          <option value="all">ทุกหัวข้อ</option>
          {topics.map(([code, { title, count }]) => (
            <option key={code} value={code}>{code} {title} ({count})</option>
          ))}
        </SelectField>
      </PageHeading>

      {shown.length === 0 ? (
        <EmptyState title="ไม่พบข้อร้องเรียน">ลองเลือกสาขาหรือเดือนอื่น</EmptyState>
      ) : (
        <Card>
          {shown.map(({ vehicle, defect }, i) => (
            <button
              key={`${vehicle.id}-${defect.code}-${i}`}
              type="button"
              onClick={() => onSelectPerson(vehicle)}
              className="w-full py-3 grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-6 gap-y-1 text-left border-t border-line first:border-t-0 cursor-pointer hover:bg-ground"
            >
              <span>
                <span className="block font-semibold">{vehicle.general.carCode} {vehicle.general.fullName}</span>
                <span className="block text-sm text-mut">
                  สาขา{vehicle.general.branch} · คะแนนรวม {formatScore(vehicle.totals.totalPercent)}%
                </span>
              </span>
              <span>
                <span className="block font-semibold">{defect.code} {defect.title}</span>
                <span className="block text-sm text-mut">{defect.detail}</span>
                {defect.impact && <span className="block text-sm font-semibold text-warn">{defect.impact}</span>}
              </span>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
