import React from 'react';
import { PASS_PERCENT, describeMonth, formatScore } from '../../utils/dashboardData';

export const INPUT = 'w-full min-h-11 px-3 rounded-lg border border-edge bg-white text-base text-ink placeholder:text-mut';
export const PRIMARY_BUTTON =
  'min-h-11 px-4 rounded-lg bg-ink text-white font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-default';
export const PLAIN_BUTTON =
  'min-h-11 px-4 rounded-lg border border-edge bg-white font-semibold cursor-pointer hover:bg-ground disabled:opacity-60 disabled:cursor-default';

const timeFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });
export const formatTime = (time) => (Number.isNaN(Date.parse(time)) ? time : timeFormat.format(new Date(time)));

export function TextField({ label, value, onChange, note, ...inputProps }) {
  return (
    <label className="flex flex-col gap-1 text-sm text-mut">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} {...inputProps} />
      {note && <span>{note}</span>}
    </label>
  );
}

export function LoadError({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="text-warn font-semibold">{message}</p>
      <button type="button" onClick={onRetry} className={PLAIN_BUTTON}>ลองใหม่</button>
    </div>
  );
}

export function PageHeading({ eyebrow, title, children }) {
  return (
    <div className="flex flex-col-reverse md:flex-row md:flex-wrap md:items-end md:justify-between gap-4 md:gap-5">
      <div className="md:flex-1 md:basis-[420px] min-w-0">
        <p className="text-sm text-mut">{eyebrow}</p>
        <h1 className="mt-1 text-[22px] md:text-[30px] leading-snug font-semibold text-balance">{title}</h1>
      </div>
      <div className="flex flex-wrap gap-3 md:gap-4">{children}</div>
    </div>
  );
}

export function SelectField({ label, value, onChange, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1 text-sm text-mut min-w-0 flex-1 md:flex-none ${className}`}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-h-11 px-3 rounded-lg border border-edge bg-white text-base font-semibold text-ink cursor-pointer"
      >
        {children}
      </select>
    </label>
  );
}

export function BranchField({ branches, value, onChange }) {
  return (
    <SelectField label="สาขา" value={value} onChange={onChange} className="md:w-52">
      <option value="all">ทุกสาขา</option>
      {branches.map((branch) => (
        <option key={branch} value={branch}>{branch}</option>
      ))}
    </SelectField>
  );
}

export function MonthField({ label = 'เดือน', months, value, onChange }) {
  return (
    <SelectField label={label} value={value} onChange={onChange} className="md:w-48">
      {months.map((m) => (
        <option key={m.key} value={m.key}>{describeMonth(m.key).label}</option>
      ))}
    </SelectField>
  );
}

export function Card({ title, note, actions, className = '', children }) {
  return (
    <section className={`bg-white border border-line rounded-xl p-4 md:p-6 min-w-0 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-lg leading-snug font-semibold">{title}</h2>
            {note && <p className="mt-0.5 text-sm text-mut">{note}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function KeyFigures({ items }) {
  return (
    <section
      aria-label="ตัวเลขหลัก"
      className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line border border-line rounded-xl overflow-hidden"
    >
      {items.map((item) => (
        <div key={item.label} className="bg-white px-4 py-3.5 md:px-6 md:py-5">
          <div className="text-sm text-mut">{item.label}</div>
          <div className="text-[21px] md:text-[32px] leading-snug font-semibold">{item.value}</div>
          <div className={`text-sm ${item.noteClass || 'text-mut'}`}>{item.note}</div>
        </div>
      ))}
    </section>
  );
}

export function ChoiceButtons({ label, options, value, onChange, className = 'flex flex-wrap' }) {
  return (
    <div role="group" aria-label={label} className={`${className} gap-1.5 md:gap-2`}>
      {options.map((option) => {
        const isOn = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(option.value)}
            className={`min-h-11 px-2.5 md:px-3.5 rounded-lg border text-sm font-semibold cursor-pointer ${
              isOn ? 'bg-ink border-ink text-white' : 'bg-white border-edge text-ink hover:bg-ground'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ title, children }) {
  return (
    <Card className="text-center !py-10">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1.5 mx-auto max-w-md text-sm text-mut">{children}</p>
    </Card>
  );
}

const CHART_PADDING = { x: 20, top: 26, bottom: 34 };
const LABEL_BELOW_DROP = 1.5;

/** Monthly score line. `points` = [{ key, value|null }], `marked` = month keys drawn as solid dots. */
export function ScoreTrend({ points, marked = [], isMobile, label }) {
  const values = (points || []).map((p) => p.value).filter((v) => v !== null);
  if (!points) return <p className="py-16 text-center text-sm text-mut">กำลังโหลดข้อมูลรายเดือน</p>;
  if (values.length === 0) return <p className="py-16 text-center text-sm text-mut">ไม่มีข้อมูลในปีนี้</p>;

  const [width, height] = isMobile ? [340, 220] : [660, 280];
  const { x: padX, top, bottom } = CHART_PADDING;
  const low = Math.min(PASS_PERCENT - 5, Math.floor((Math.min(...values) - 4) / 5) * 5);
  const high = Math.max(100, Math.ceil(Math.max(...values) / 5) * 5) + 4;
  const toX = (i) => (points.length === 1 ? width / 2 : padX + (i * (width - padX * 2)) / (points.length - 1));
  const toY = (v) => top + ((high - v) / (high - low)) * (height - top - bottom);
  const passY = toY(PASS_PERCENT);
  const fontSize = isMobile ? 12 : 13;

  // A month without data breaks the line instead of being bridged
  const segments = [];
  points.forEach((p, i) => {
    if (p.value === null) return;
    if (i === 0 || points[i - 1].value === null) segments.push([]);
    segments[segments.length - 1].push(`${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`);
  });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block w-full h-auto">
      <line x1="0" x2={width} y1={passY} y2={passY} stroke="#8A9BB0" strokeDasharray="4 4" />
      <text x="0" y={passY + 16} fontSize="12" className="fill-mut">เกณฑ์ {PASS_PERCENT}</text>
      {segments.map((segment) => (
        <polyline key={segment[0]} points={segment.join(' ')} fill="none" strokeWidth="2.5" strokeLinejoin="round" className="stroke-sea" />
      ))}
      {points.map((p, i) => {
        const isMarked = marked.includes(p.key);
        const previous = points[i - 1]?.value;
        const isDrop = previous != null && p.value !== null && previous - p.value > LABEL_BELOW_DROP;
        return (
          <g key={p.key} textAnchor="middle" fontSize={fontSize}>
            {p.value !== null && (
              <>
                <circle
                  cx={toX(i)}
                  cy={toY(p.value)}
                  r={isMarked ? 6 : 3.5}
                  strokeWidth="2"
                  className={`stroke-sea ${isMarked ? 'fill-sea' : 'fill-white'}`}
                />
                <text
                  x={toX(i)}
                  y={toY(p.value) + (isDrop ? 23 : -12)}
                  fontWeight={isMarked ? 700 : 500}
                  stroke="#FFFFFF"
                  strokeWidth="4"
                  paintOrder="stroke"
                  className={p.value < PASS_PERCENT ? 'fill-warn' : 'fill-ink'}
                >
                  {formatScore(p.value)}
                </text>
              </>
            )}
            <text x={toX(i)} y={height - 8} className="fill-mut">{describeMonth(p.key).short}</text>
          </g>
        );
      })}
    </svg>
  );
}
