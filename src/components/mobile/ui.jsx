import React from 'react';
import { describeMonth } from '../../utils/mobileInsights';

export const CARD = 'bg-white border border-[#DCE4EC] rounded-[18px]';

export function Section({ title, children }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function Row({ label, value, children }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[#DCE4EC] last:border-b-0">
      <span className="min-w-0">
        {label}
        {children}
      </span>
      <strong className="font-semibold shrink-0">{value}</strong>
    </div>
  );
}

/** Bars for recent months on the blue headline card; the last one is the selected month. */
export function MonthBars({ points, format = (v) => v, max }) {
  const top = max || Math.max(1, ...points.map((p) => p.value || 0));
  return (
    <div className="grid grid-flow-col auto-cols-fr gap-2.5 items-end">
      {points.map(({ key, value }, i) => {
        const selected = i === points.length - 1;
        return (
          <div
            key={key}
            className={`flex flex-col items-center gap-1 text-sm ${selected ? 'font-semibold text-white' : 'text-[#D3E5F8]'}`}
          >
            <span>{value === null ? '–' : format(value)}</span>
            <div
              className={`w-full rounded-t-md ${selected ? 'bg-white' : 'bg-[#6FA5DC]'}`}
              style={{ height: Math.max(2, Math.round((Math.max(0, value || 0) / top) * 60)) }}
            />
            <span>{describeMonth(key).short}</span>
          </div>
        );
      })}
    </div>
  );
}
