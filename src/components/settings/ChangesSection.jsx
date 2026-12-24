import React from 'react';
import { Card, LoadError, formatTime } from '../dashboard/ui';
import { useServerList } from './useServerList';

export default function ChangesSection({ send }) {
  const { items, error, reload } = useServerList(send, 'listChanges', 'changes');
  return (
    <Card title="ประวัติการตั้งค่า" note="ใครเปลี่ยนรหัสผ่านหรือสิทธิ์อะไร เมื่อไร">
      {error && <LoadError message={error} onRetry={reload} />}
      {!items && !error && <p className="text-mut">กำลังโหลด</p>}
      {items?.length === 0 && <p className="text-mut">ยังไม่มีการแก้ไข</p>}
      {items?.map((change, i) => (
        <div key={`${change.time}-${i}`} className="py-3 border-t border-line">
          <div className="font-semibold break-words">{change.text}</div>
          <div className="text-sm text-mut">{change.by} · {formatTime(change.time)}</div>
        </div>
      ))}
    </Card>
  );
}
