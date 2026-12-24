import React from 'react';
import { AlertTriangle, Check, ChevronRight } from 'lucide-react';
import { CARD, MonthBars, Row, Section } from './ui';
import {
  PASS_PERCENT,
  findSamePerson,
  formatBaht,
  formatNumber,
  getGroupResults,
  getOtherRewardLines,
  getThingsToFix,
  isNextMonth,
} from '../../utils/mobileInsights';

function describeChange(points) {
  const [before, now] = points.slice(-2);
  if (!now || before.value === null || now.value === null || !isNextMonth(before.key, now.key)) return null;
  const change = now.value - before.value;
  if (change === 0) return 'เท่ากับเดือนก่อน';
  return `${change > 0 ? 'มากกว่า' : 'น้อยกว่า'}เดือนก่อน ${formatBaht(Math.abs(change))}`;
}

export function DriverReward({ vehicle, recentMonths, onShowFixes }) {
  const { totals, general } = vehicle;
  const groups = getGroupResults(vehicle);
  const failed = groups.filter((g) => !g.passed);
  const fixes = getThingsToFix(vehicle);
  const fixCount = fixes.money.length + fixes.points.length;
  const passed = totals.totalPercent >= PASS_PERCENT;
  const points = recentMonths.map((m, i) => ({
    key: m.key,
    value:
      i === recentMonths.length - 1
        ? totals.totalReward
        : findSamePerson(m.vehicles, vehicle)?.totals.totalReward ?? null,
  }));
  const change = describeChange(points);
  const ResultIcon = passed ? Check : AlertTriangle;

  return (
    <div className="space-y-5">
      <section className="bg-[#0B5CAD] text-white rounded-3xl p-5 space-y-4">
        <div>
          <div className="text-[17px]">เดือนนี้ได้เงินรางวัล</div>
          <div className="text-6xl leading-tight font-bold">{formatBaht(totals.totalReward)}</div>
          {change && <div className="text-[17px]">{change}</div>}
        </div>
        <div
          className={`flex items-center gap-2 rounded-[14px] px-3.5 py-2.5 font-semibold ${
            passed ? 'bg-white text-[#0B5CAD]' : 'bg-[#FFF1DC] text-[#9A4A00]'
          }`}
        >
          <ResultIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>
            {passed ? 'ผ่านเกณฑ์' : 'ยังไม่ผ่านเกณฑ์'} ได้ {formatNumber(totals.totalPercent)}% (ต้องได้ {PASS_PERCENT}%)
          </span>
        </div>
        {points.length > 1 && <MonthBars points={points} format={formatNumber} />}
      </section>

      {!general.qualified && (
        <div className="bg-[#FFF1DC] border-2 border-[#E59A3C] rounded-[18px] p-4">
          <strong className="block font-semibold">เดือนนี้ยังไม่ครบเงื่อนไขรับรางวัล</strong>
          ยอดส่งต้องถึง 3,000 ถัง และอายุงานครบ (ส่งได้ {formatNumber(general.totalDelivered)} ถัง)
        </div>
      )}

      {(fixCount > 0 || failed.length > 0) ? (
        <button
          type="button"
          onClick={onShowFixes}
          className="w-full flex items-center gap-3 text-left bg-[#FFF1DC] border-2 border-[#E59A3C] rounded-[18px] p-4"
        >
          <AlertTriangle className="w-8 h-8 shrink-0 text-[#9A4A00]" aria-hidden="true" />
          <span className="flex-1">
            <strong className="block text-lg font-semibold">
              {failed.length > 0 ? `${failed.map((g) => g.label).join(', ')} ยังไม่ผ่าน` : `มี ${fixCount} เรื่องที่ทำได้ดีขึ้น`}
            </strong>
            {failed.length === 1 && failed[0].shortfall
              ? `ขาดอีก ${formatNumber(failed[0].shortfall.missing)} คะแนน ดูวิธีแก้`
              : 'แตะเพื่อดูวิธีแก้'}
          </span>
          <ChevronRight className="w-6 h-6 shrink-0" aria-hidden="true" />
        </button>
      ) : (
        <div className={`${CARD} p-4 flex items-center gap-3`}>
          <Check className="w-7 h-7 text-[#0B5CAD]" aria-hidden="true" />
          <strong className="font-semibold">ผ่านครบทุกข้อ</strong>
        </div>
      )}

      <Section title={`เงิน ${formatBaht(totals.totalReward)} มาจากอะไร`}>
        <div className={`${CARD} overflow-hidden`}>
          {groups.map((g) => (
            <Row
              key={g.key}
              label={g.label}
              value={<span className={`text-lg ${g.reward < 0 ? 'text-[#9A4A00]' : ''}`}>{formatBaht(g.reward)}</span>}
            >
              <span
                className={`flex items-center gap-1 text-sm font-medium ${g.passed ? 'text-[#0B5CAD]' : 'text-[#9A4A00]'}`}
              >
                {g.passed ? <Check className="w-4 h-4" aria-hidden="true" /> : <AlertTriangle className="w-4 h-4" aria-hidden="true" />}
                {g.passed ? 'ผ่าน' : 'ไม่ผ่าน'} {formatNumber(g.percent)}%
              </span>
            </Row>
          ))}
          {getOtherRewardLines(vehicle).map((line) => (
            <Row
              key={line.label}
              label={line.label}
              value={<span className={`text-lg ${line.amount < 0 ? 'text-[#9A4A00]' : ''}`}>{formatBaht(line.amount)}</span>}
            />
          ))}
          <div className="flex justify-between gap-3 px-4 py-3.5 bg-[#E8F1FB] text-lg font-semibold">
            <span>รวมสุทธิ</span>
            <span>{formatBaht(totals.totalReward)}</span>
          </div>
        </div>
        {totals.pendingDeduction > 0 && (
          <p className="text-[#51647A]">เดือนถัดไปจะถูกหักอีก {formatBaht(totals.pendingDeduction)}</p>
        )}
      </Section>

      <Section title="ผลงานเดือนนี้">
        <div className={CARD}>
          <Row label="ยอดส่ง" value={`${formatNumber(general.totalDelivered)} ถัง`} />
          <Row label="สมาชิก" value={`${formatNumber(general.totalMembers)} ราย`} />
          <Row label="ระยะทาง" value={`${formatNumber(general.distance)} กม.`} />
        </div>
      </Section>
    </div>
  );
}

function FixCard({ item, value }) {
  return (
    <article className={`${CARD} p-4 space-y-1.5`}>
      <div className="flex justify-between items-baseline gap-3 text-lg font-semibold">
        <h3>{item.title}</h3>
        <span className="shrink-0 text-[#9A4A00]">{value}</span>
      </div>
      <p className="text-[#51647A]">
        ข้อ {item.code} ผลงาน {item.result || '-'}
        {item.fullScore > 0
          ? ` ได้ ${formatNumber(item.score)} จาก ${formatNumber(item.fullScore)} คะแนน`
          : item.score < 0 && ` เสีย ${formatNumber(-item.score)} คะแนน`}
      </p>
      {item.advice && (
        <p>
          <strong className="font-semibold text-[#0B5CAD]">วิธีแก้:</strong> {item.advice}
        </p>
      )}
    </article>
  );
}

export function DriverFixes({ vehicle }) {
  const { money, points, notes } = getThingsToFix(vehicle);
  const failed = getGroupResults(vehicle).filter((g) => !g.passed);
  const major = points.filter((i) => i.lost >= 4);
  const minor = points.filter((i) => i.lost < 4);

  if (!money.length && !points.length && !notes.length && !failed.length) {
    return (
      <div className={`${CARD} p-8 text-center`}>
        <Check className="w-12 h-12 mx-auto text-[#0B5CAD]" aria-hidden="true" />
        <h2 className="text-xl font-semibold mt-2">ไม่มีเรื่องต้องแก้</h2>
        <p>เดือนนี้ผ่านครบทุกข้อ</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {failed.map(({ key, label, percent, shortfall }) => (
        <section key={key} className="bg-[#FFF1DC] border-2 border-[#E59A3C] rounded-3xl p-5 space-y-3">
          <div>
            <h2 className="text-lg font-semibold">{label}</h2>
            <div className="text-4xl leading-snug font-bold text-[#9A4A00]">
              {shortfall ? `ขาดอีก ${formatNumber(shortfall.missing)} คะแนน` : `ได้ ${formatNumber(percent)}%`}
            </div>
          </div>
          <div className="relative h-4 rounded-full bg-white" aria-hidden="true">
            <div className="h-4 rounded-full bg-[#9A4A00]" style={{ width: `${Math.max(0, percent)}%` }} />
            <div className="absolute -top-1 h-6 w-[3px] bg-[#10243A]" style={{ left: `${PASS_PERCENT}%` }} />
          </div>
          <div className="flex justify-between gap-3">
            <span>
              {shortfall ? `ได้ ${formatNumber(shortfall.score)} จาก ${formatNumber(shortfall.full)}` : 'ยังไม่ผ่าน'}
            </span>
            <strong className="font-semibold">
              ต้องได้ {shortfall ? formatNumber(shortfall.needed) : `${PASS_PERCENT}%`}
            </strong>
          </div>
        </section>
      ))}

      {money.length > 0 && (
        <Section title="โดนหักเงิน">
          {money.map((i) => (
            <FixCard key={i.code} item={i} value={formatBaht(i.money)} />
          ))}
        </Section>
      )}

      {major.length > 0 && (
        <Section title="เสียคะแนนมาก">
          {major.map((i) => (
            <FixCard key={i.code} item={i} value={`−${formatNumber(i.lost)} คะแนน`} />
          ))}
        </Section>
      )}

      {minor.length > 0 && (
        <Section title="เสียคะแนนเล็กน้อย">
          <div className={CARD}>
            {minor.map((i) => (
              <Row key={i.code} label={`${i.title} ${i.result}`} value={`−${formatNumber(i.lost)} คะแนน`} />
            ))}
          </div>
        </Section>
      )}

      {notes.length > 0 && (
        <Section title="เรื่องอื่นที่ควรรู้">
          {notes.map((d, i) => (
            <article key={`${d.code}-${i}`} className={`${CARD} p-4`}>
              <h3 className="font-semibold">{d.title}</h3>
              <p className="text-[#51647A] break-words">{d.detail}</p>
            </article>
          ))}
        </Section>
      )}
    </div>
  );
}
