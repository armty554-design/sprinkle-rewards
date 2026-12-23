import React, { useMemo } from 'react';
import { useParsedMonths } from '../../hooks/useParsedMonths';
import { getCachedParsedMonth } from '../../utils/parser';
import {
  PASS_PERCENT,
  describeMonth,
  findSamePerson,
  formatBaht,
  formatCount,
  formatScore,
  getDefectTitle,
  getMonthsOfYear,
  getPreviousMonth,
} from '../../utils/dashboardData';
import { Card } from './ui';
import RewardLines from './RewardLines';

const FAILED_PREVIEW = 3;

/** Phone summary of one person's month: reward first, then what to fix, then where the money came from. */
export default function DriverSummary({ vehicle, allMonths, selectedMonthKey, isSelf, onShowFailed, onPrint }) {
  const { general, totals } = vehicle;
  const { year } = describeMonth(selectedMonthKey);
  const previousMonth = getPreviousMonth(allMonths, selectedMonthKey);
  const before = previousMonth ? findSamePerson(getCachedParsedMonth(previousMonth)?.vehicles, vehicle) : null;

  let comparison = 'ไม่มีเดือนก่อนให้เทียบ';
  if (before) {
    const difference = totals.totalReward - before.totals.totalReward;
    comparison =
      difference === 0
        ? 'เท่ากับเดือนก่อน'
        : `${difference < 0 ? 'น้อยกว่า' : 'มากกว่า'}เดือนก่อน ${formatBaht(Math.abs(difference))}`;
  }

  const yearMonths = useMemo(() => getMonthsOfYear(allMonths, year), [allMonths, year]);
  const parsedMonths = useParsedMonths(yearMonths);
  const failed = vehicle.defects;
  const isPass = totals.totalPercent >= PASS_PERCENT;

  return (
    <div className="space-y-4">
      <section className="bg-sea text-white rounded-2xl p-6">
        <h1 className="font-medium">เงินรางวัล{isSelf ? 'ของคุณ' : ''} {describeMonth(selectedMonthKey).label}</h1>
        <div className="text-[52px] leading-tight font-bold">{formatBaht(totals.totalReward)}</div>
        <div>{comparison}</div>
        <div className="mt-4 pt-4 border-t border-white/40 flex justify-between gap-3">
          <span>คะแนนรวม</span>
          <span className="font-semibold">{formatScore(totals.totalPercent)}% {isPass ? 'ผ่านเกณฑ์' : 'ต่ำกว่าเกณฑ์'}</span>
        </div>
        <div className="mt-1 flex justify-between gap-3">
          <span>ยอดส่ง</span>
          <span className="font-semibold">{formatCount(general.totalDelivered)} ถัง</span>
        </div>
      </section>

      {!general.qualified && (
        <Card>
          <p className="font-semibold text-warn">ยอดส่งไม่ถึงเกณฑ์ 3,000 ถัง</p>
          <p className="text-sm text-mut">เดือนนี้ส่งได้ {formatCount(general.totalDelivered)} ถัง</p>
        </Card>
      )}
      {totals.pendingDeduction > 0 && (
        <Card>
          <div className="flex justify-between gap-3">
            <span>ยอดค้างรอหักเดือนถัดไป</span>
            <span className="font-semibold text-warn">{formatBaht(totals.pendingDeduction)}</span>
          </div>
        </Card>
      )}

      <Card title={failed.length ? `จุดที่ตกเกณฑ์ ${failed.length} ข้อ` : 'ผ่านเกณฑ์ทุกข้อ'}>
        {failed.slice(0, FAILED_PREVIEW).map((topic, i) => (
          <div key={`${topic.code}-${i}`} className="py-3 border-t border-line">
            <div className="font-semibold">{getDefectTitle(topic)}</div>
            <div className="text-sm text-mut">{topic.detail}</div>
            <div className="text-sm font-semibold text-warn">{topic.impact}</div>
          </div>
        ))}
        {failed.length > FAILED_PREVIEW && (
          <button type="button" onClick={onShowFailed} className="w-full min-h-11 mt-1 rounded-lg border border-edge font-semibold cursor-pointer">
            ดูครบทั้ง {failed.length} ข้อ
          </button>
        )}
      </Card>

      <Card title="เงินรางวัลมาจากไหน">
        <RewardLines vehicle={vehicle} />
      </Card>

      <Card title={`คะแนนปี ${year}`}>
        {!parsedMonths && <p className="py-6 text-center text-sm text-mut">กำลังโหลดข้อมูลรายเดือน</p>}
        {parsedMonths && (
          <div className="space-y-2 text-sm">
            {yearMonths.map((m, i) => {
              const percent = findSamePerson(parsedMonths[i], vehicle)?.totals.totalPercent;
              const isCurrent = m.key === selectedMonthKey;
              return (
                <div key={m.key} className={`grid grid-cols-[44px_minmax(0,1fr)_56px] gap-2 items-center ${isCurrent ? 'font-bold' : ''}`}>
                  <span>{describeMonth(m.key).short}</span>
                  <div
                    className={`h-3 rounded-[3px] ${isCurrent ? 'bg-sea' : 'bg-[#B4C6D8]'}`}
                    style={{ width: `${Math.min(100, Math.max(0, percent || 0))}%` }}
                  />
                  <span className="text-right">{percent === undefined ? 'ไม่มี' : formatScore(percent)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <button type="button" onClick={() => onPrint(vehicle)} className="w-full min-h-12 rounded-xl bg-ink text-white font-semibold cursor-pointer">
        พิมพ์สลิปผลงาน (PDF)
      </button>
    </div>
  );
}
