import { useEffect, useState } from 'react';
import { getCachedParsedMonth } from '../utils/parser';

/** Parses months one per tick so a phone stays responsive, then returns them in the same order (null until ready). */
export function useParsedMonths(months) {
  const [result, setResult] = useState({ months: null, parsed: null });

  useEffect(() => {
    let timer = null;
    const parsed = [];
    const parseNext = () => {
      if (parsed.length === months.length) {
        setResult({ months, parsed });
        return;
      }
      parsed.push(getCachedParsedMonth(months[parsed.length])?.vehicles || []);
      timer = setTimeout(parseNext, 0);
    };
    timer = setTimeout(parseNext, 0);
    return () => clearTimeout(timer);
  }, [months]);

  return result.months === months ? result.parsed : null;
}
