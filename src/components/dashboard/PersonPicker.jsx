import React, { useMemo, useState } from 'react';
import { SelectField } from './ui';

const RESULT_LIMIT = 8;
const describe = (v) => `${v.general.carCode} · ${v.general.fullName}`;

/** Pick one person from the branch list, or search every branch by name, employee ID or car number. */
export default function PersonPicker({ vehicles, options, person, onSelect }) {
  const [query, setQuery] = useState('');
  const text = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!text) return [];
    return vehicles
      .filter(({ general }) =>
        [general.carCode, general.fullName, general.empId].some((field) => String(field).toLowerCase().includes(text))
      )
      .slice(0, RESULT_LIMIT);
  }, [vehicles, text]);

  // The open person stays in the list even when they are outside the chosen branch
  const list = person && !options.some((v) => v.id === person.id) ? [person, ...options] : options;
  const sorted = useMemo(
    () => [...list].sort((a, b) => a.general.carCode.localeCompare(b.general.carCode, undefined, { numeric: true })),
    [list]
  );

  const pick = (vehicle) => {
    setQuery('');
    if (vehicle) onSelect(vehicle);
  };

  return (
    <>
      <SelectField
        label="พี่สปริงเคิล"
        value={person?.id || ''}
        onChange={(id) => pick(sorted.find((v) => v.id === id))}
        className="md:w-64 max-md:basis-full"
      >
        {sorted.map((v) => (
          <option key={v.id} value={v.id}>{describe(v)}</option>
        ))}
      </SelectField>
      <div className="relative max-md:basis-full md:w-56">
        <label className="flex flex-col gap-1 text-sm text-mut">
          ค้นหาทุกสาขา
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') pick(results[0]);
              if (e.key === 'Escape') setQuery('');
            }}
            placeholder="ชื่อ รหัส หรือเบอร์รถ"
            className="w-full min-h-11 px-3 rounded-lg border border-edge bg-white text-base text-ink placeholder:text-mut"
          />
        </label>
        {text && (
          <ul className="absolute z-20 mt-1 right-0 w-full md:w-80 bg-white border border-edge rounded-lg shadow-lg overflow-hidden">
            {results.length === 0 && <li className="px-3 py-3 text-sm text-mut">ไม่พบในเดือนนี้</li>}
            {results.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => pick(v)} className="w-full min-h-11 px-3 py-2 text-left cursor-pointer hover:bg-ground">
                  {describe(v)} <span className="text-sm text-mut">{v.general.branch}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
