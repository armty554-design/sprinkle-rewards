import { useState } from 'react';

const STORAGE_KEY = 'sprinkle_text_size';
const SIZES = [
  { name: 'ปกติ', zoom: 1 },
  { name: 'ใหญ่', zoom: 1.15 },
  { name: 'ใหญ่มาก', zoom: 1.3 },
];

/** Reading size chosen by the user, remembered on this device. */
export function useTextSize() {
  const [step, setStep] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return SIZES[saved] ? saved : 0;
    } catch {
      return 0;
    }
  });

  const change = (delta) => {
    const next = Math.min(SIZES.length - 1, Math.max(0, step + delta));
    setStep(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Private browsing: the size still applies until the page is closed
    }
  };

  return { ...SIZES[step], isMin: step === 0, isMax: step === SIZES.length - 1, change };
}
