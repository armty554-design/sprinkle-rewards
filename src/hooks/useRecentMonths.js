import { useEffect, useMemo, useState } from 'react';
import { getCachedParsedMonth } from '../utils/parser';
import { filterVehiclesForUser } from '../utils/authHelpers';

/**
 * The selected month and the ones before it, oldest first, scoped to what the user may see.
 * Older months are parsed one at a time after the first paint so phones stay responsive;
 * `vehicles` is null until a month is ready.
 */
export function useRecentMonths(allMonths, selectedMonthKey, currentUser, count = 6) {
  const months = useMemo(
    () =>
      allMonths
        .filter((m) => m.csv && m.key <= selectedMonthKey)
        .sort((a, b) => a.key.localeCompare(b.key))
        .slice(-count),
    [allMonths, selectedMonthKey, count]
  );
  const [loaded, setLoaded] = useState({ months: null, byKey: {} });

  useEffect(() => {
    let timer;
    const queue = [...months].reverse();
    const byKey = {};
    const loadNext = () => {
      const month = queue.shift();
      if (!month) return;
      byKey[month.key] = filterVehiclesForUser(getCachedParsedMonth(month)?.vehicles, currentUser);
      setLoaded({ months, byKey: { ...byKey } });
      timer = setTimeout(loadNext, 30);
    };
    timer = setTimeout(loadNext, 30);
    return () => clearTimeout(timer);
  }, [months, currentUser]);

  return months.map((m) => ({
    key: m.key,
    vehicles: (loaded.months === months && loaded.byKey[m.key]) || null,
  }));
}
