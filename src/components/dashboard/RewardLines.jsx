import React from 'react';
import { formatBaht, formatScore, getRewardBreakdown } from '../../utils/dashboardData';

const amountColor = (amount) => (amount < 0 ? 'text-warn' : amount > 0 ? '' : 'text-mut');

export default function RewardLines({ vehicle }) {
  return (
    <div>
      {getRewardBreakdown(vehicle).map((line) => (
        <div key={line.label} className="flex justify-between gap-3 py-2.5 border-t border-line">
          <span>
            {line.label}
            {line.percent !== undefined && <span className="text-sm text-mut"> {formatScore(line.percent)}%</span>}
          </span>
          <span className={`font-semibold ${amountColor(line.amount)}`}>{formatBaht(line.amount)}</span>
        </div>
      ))}
      <div className="flex justify-between items-baseline gap-3 pt-3 border-t-2 border-ink">
        <span className="font-semibold">รวม</span>
        <span className="text-[26px] leading-snug font-semibold">{formatBaht(vehicle.totals.totalReward)}</span>
      </div>
    </div>
  );
}
