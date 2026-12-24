import React, { useState } from 'react';
import { PLAIN_BUTTON } from '../dashboard/ui';

/** Asks once more, in place, before an action that takes access away. */
export default function ConfirmButton({ label, question, onConfirm, disabled }) {
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) {
    return <button type="button" disabled={disabled} onClick={() => setIsAsking(true)} className={PLAIN_BUTTON}>{label}</button>;
  }
  return (
    <div role="group" aria-label={question} className="flex flex-wrap items-center gap-2">
      <span className="font-semibold text-warn">{question}</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setIsAsking(false);
          onConfirm();
        }}
        className="min-h-11 px-4 rounded-lg bg-warn text-white font-semibold cursor-pointer"
      >
        {label}
      </button>
      <button type="button" onClick={() => setIsAsking(false)} className={PLAIN_BUTTON}>ยกเลิก</button>
    </div>
  );
}
