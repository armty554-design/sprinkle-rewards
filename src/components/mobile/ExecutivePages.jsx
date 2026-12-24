import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { filterByBranch } from '../../utils/dashboardData';
import { CARD, MonthBars, Row, Section } from './ui';
import {
  formatBaht,
  formatNumber,
  getTopIssues,
  isNextMonth,
  summarizeBranches,
  summarizeFleet,
} from '../../utils/mobileInsights';

const points = (n) => `${formatNumber(Math.abs(n))} จุด`;

function describeChange(change, format) {
  if (change === null) return '';
  if (change === 0) return 'เท่าเดือนก่อน';
  return `${change > 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ${format(Math.abs(change))}`;
}

const METRICS = {
  pass: {
    label: 'ผ่านเกณฑ์',
    subtitle: 'เรียงจากผ่านน้อยไปมาก',
    legend: (company) => `แถบส้ม = ต่ำกว่าทั้งบริษัท (${company.passPercent}%)`,
    value: (b) => b.passPercent,
    show: (b) => `${b.passPercent}%`,
    detail: (b) => `ผ่าน ${b.passCount} จาก ${b.count} คัน`,
    change: points,
    needsCare: (b, company) => b.passPercent < company.passPercent,
    max: () => 100,
    order: 1,
  },
  reward: {
    label: 'เงินรางวัล',
    subtitle: 'รางวัลเฉลี่ยต่อคัน เรียงจากน้อยไปมาก',
    legend: (company) => `แถบส้ม = ต่ำกว่าเฉลี่ยทั้งบริษัท (${formatBaht(company.avgReward)})`,
    value: (b) => b.avgReward,
    show: (b) => formatBaht(b.avgReward),
    detail: (b) => `รวม ${formatBaht(b.reward)}`,
    change: formatBaht,
    needsCare: (b, company) => b.avgReward < company.avgReward,
    order: 1,
  },
  complaints: {
    label: 'ร้องเรียน',
    subtitle: 'จำนวนข้อร้องเรียน เรียงจากมากไปน้อย',
    legend: () => 'แถบส้ม = มีข้อร้องเรียน',
    value: (b) => b.complaints,
    show: (b) => `${b.complaints} ครั้ง`,
    detail: (b) => `รถ ${b.count} คัน`,
    change: (n) => `${n} ครั้ง`,
    needsCare: (b) => b.complaints > 0,
    order: -1,
  },
};

function BranchRows({ vehicles, previousVehicles, metric, limit }) {
  const company = summarizeFleet(vehicles);
  const before = new Map(summarizeBranches(previousVehicles || []).map((b) => [b.name, b]));
  const branches = summarizeBranches(vehicles).sort(
    (a, b) => metric.order * (metric.value(a) - metric.value(b)) || a.name.localeCompare(b.name, 'th')
  );
  const max = metric.max?.() ?? Math.max(1, ...branches.map(metric.value));

  return branches.slice(0, limit).map((b) => {
    const old = before.get(b.name);
    return (
      <div key={b.name} className="px-4 py-3 space-y-1.5 border-b border-[#DCE4EC] last:border-b-0">
        <div className="flex justify-between items-baseline gap-3 font-semibold">
          <span>{b.name}</span>
          <span className="text-lg">{metric.show(b)}</span>
        </div>
        <div className="h-2.5 rounded-full bg-[#E8F1FB]" aria-hidden="true">
          <div
            className={`h-2.5 rounded-full ${metric.needsCare(b, company) ? 'bg-[#D9822B]' : 'bg-[#0B5CAD]'}`}
            style={{ width: `${Math.max(0, (metric.value(b) / max) * 100)}%` }}
          />
        </div>
        <div className="flex justify-between gap-3 text-sm text-[#51647A]">
          <span>{metric.detail(b)}</span>
          <span>{describeChange(old ? metric.value(b) - metric.value(old) : null, metric.change)}</span>
        </div>
      </div>
    );
  });
}

function getPreviousVehicles(recentMonths) {
  const [before, now] = recentMonths.slice(-2);
  return now && isNextMonth(before.key, now.key) ? before.vehicles : null;
}

function Tile({ label, value, note }) {
  return (
    <div className={`${CARD} px-4 py-3.5`}>
      <div className="text-[15px] text-[#51647A]">{label}</div>
      <div className="text-[26px] leading-snug font-bold">{value}</div>
      <div className="text-sm text-[#51647A]">{note}</div>
    </div>
  );
}

function NoData() {
  return <div className={`${CARD} p-8 text-center`}>ยังไม่มีข้อมูลของเดือนนี้</div>;
}

export function ExecutiveOverview({
  vehicles: allVehicles,
  recentMonths: allRecentMonths,
  branches,
  selectedBranch,
  onSelectBranch,
  onShowBranches,
}) {
  const isAll = selectedBranch === 'all';
  const vehicles = filterByBranch(allVehicles, selectedBranch);
  const recentMonths = allRecentMonths.map((m) => ({ ...m, vehicles: m.vehicles && filterByBranch(m.vehicles, selectedBranch) }));
  const company = summarizeFleet(vehicles);
  const branchField = (
    <label className="block">
      <span className="text-[15px] text-[#51647A]">สาขา</span>
      <select
        value={selectedBranch}
        onChange={(e) => onSelectBranch(e.target.value)}
        className="w-full min-h-[48px] px-3 rounded-[14px] border border-[#DCE4EC] bg-white font-medium"
      >
        <option value="all">ทุกสาขา</option>
        {branches.map((branch) => (
          <option key={branch} value={branch}>{branch}</option>
        ))}
      </select>
    </label>
  );
  if (!company) return <div className="space-y-5">{branchField}<NoData /></div>;
  const previousVehicles = getPreviousVehicles(recentMonths);
  const before = summarizeFleet(previousVehicles);
  const trend = recentMonths.map((m, i) => ({
    key: m.key,
    value: i === recentMonths.length - 1 ? company.passPercent : summarizeFleet(m.vehicles)?.passPercent ?? null,
  }));
  const change = before ? company.passPercent - before.passPercent : null;

  return (
    <div className="space-y-5">
      {branchField}
      <section className="bg-[#0B5CAD] text-white rounded-3xl p-5 space-y-4">
        <div>
          <div className="text-[17px]">รถที่ผ่านเกณฑ์</div>
          <div className="text-6xl leading-tight font-bold">{company.passPercent}%</div>
          <div className="text-[17px]">
            {formatNumber(company.passCount)} จาก {formatNumber(company.count)} คัน{' '}
            {change !== null &&
              (change === 0 ? 'เท่าเดือนก่อน' : `${change > 0 ? 'ดีขึ้น' : 'ลดลง'} ${points(change)}จากเดือนก่อน`)}
          </div>
        </div>
        {trend.length > 1 && <MonthBars points={trend} max={100} format={(v) => `${v}%`} />}
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <Tile
          label="จ่ายรางวัลรวม"
          value={formatBaht(company.reward)}
          note={describeChange(before ? company.reward - before.reward : null, formatBaht)}
        />
        <Tile
          label="เฉลี่ยต่อคัน"
          value={formatBaht(company.avgReward)}
          note={before ? `เดือนก่อน ${formatBaht(before.avgReward)}` : ''}
        />
      </div>

      {isAll && <Section title="3 สาขาที่ผ่านเกณฑ์น้อยที่สุด">
        <div className={`${CARD} overflow-hidden`}>
          <BranchRows vehicles={vehicles} previousVehicles={previousVehicles} metric={METRICS.pass} limit={3} />
          <button
            type="button"
            onClick={onShowBranches}
            className="w-full min-h-[52px] flex items-center justify-center gap-1 font-semibold text-[#0B5CAD] border-t border-[#DCE4EC]"
          >
            ดูครบทุกสาขา <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </Section>}

      <Section title="ปัญหาที่พบมากที่สุด">
        <div className={CARD}>
          {getTopIssues(vehicles).map((issue) => (
            <Row key={issue.code} label={issue.title} value={`${issue.count} คัน`} />
          ))}
        </div>
      </Section>
    </div>
  );
}

export function ExecutiveBranches({ vehicles, recentMonths }) {
  const [metricKey, setMetricKey] = useState('pass');
  const metric = METRICS[metricKey];
  const company = summarizeFleet(vehicles);
  if (!company) return <NoData />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(METRICS).map(([key, m]) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === metricKey}
            onClick={() => setMetricKey(key)}
            className={`min-h-[48px] rounded-[14px] border font-medium ${
              key === metricKey ? 'bg-[#0B5CAD] border-[#0B5CAD] text-white' : 'bg-white border-[#DCE4EC]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="text-[15px] text-[#51647A]">
        <div>{metric.subtitle}</div>
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded bg-[#D9822B] shrink-0" aria-hidden="true" />
          {metric.legend(company)}
        </div>
      </div>
      <div className={`${CARD} overflow-hidden`}>
        <BranchRows vehicles={vehicles} previousVehicles={getPreviousVehicles(recentMonths)} metric={metric} />
      </div>
    </div>
  );
}
