import React, { useState } from 'react';
import { GROUP_TABS, getGroupTabs } from '../../utils/authHelpers';
import { describeServerError, updateServerConfig } from '../../utils/server';
import { Card, PRIMARY_BUTTON } from '../dashboard/ui';

const GROUPS = [
  { key: 'office', label: 'ออฟฟิศ' },
  { key: 'executive', label: 'ผู้บริหาร' },
];

export default function GroupMenusSection({ send }) {
  const [groupTabs, setGroupTabs] = useState(() => Object.fromEntries(GROUPS.map(({ key }) => [key, getGroupTabs(key)])));
  const [message, setMessage] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  const toggle = (group, tab) => {
    setMessage(null);
    const current = groupTabs[group];
    setGroupTabs({ ...groupTabs, [group]: current.includes(tab) ? current.filter((t) => t !== tab) : [...current, tab] });
  };

  const save = async () => {
    setIsBusy(true);
    const result = await send('saveGroupTabs', { groupTabs });
    setIsBusy(false);
    if (result.ok) updateServerConfig({ groupTabs: result.groupTabs });
    setMessage(result.ok ? { text: 'บันทึกแล้ว มีผลเมื่อแต่ละคนเปิดหรือรีเฟรชเว็บ' } : { isError: true, text: describeServerError(result.error) });
  };

  return (
    <Card title="เมนูของแต่ละกลุ่ม" note="ภาพรวมและรายบุคคลเปิดเสมอ ส่วนพี่สปริงเคิลเห็นเฉพาะข้อมูลของตนเอง">
      <div className="grid md:grid-cols-2 gap-x-10 gap-y-5">
        {GROUPS.map((group) => (
          <fieldset key={group.key}>
            <legend className="font-semibold">{group.label}</legend>
            {GROUP_TABS.map((tab) => (
              <label key={tab.key} className="min-h-11 flex items-center gap-3 border-b border-line cursor-pointer">
                <input
                  type="checkbox"
                  className="w-5 h-5 accent-sea"
                  checked={groupTabs[group.key].includes(tab.key)}
                  onChange={() => toggle(group.key, tab.key)}
                />
                {tab.label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={isBusy} className={PRIMARY_BUTTON}>{isBusy ? 'กำลังบันทึก' : 'บันทึกเมนู'}</button>
        {message && (
          <p role={message.isError ? 'alert' : 'status'} className={`font-semibold ${message.isError ? 'text-warn' : 'text-sea'}`}>{message.text}</p>
        )}
      </div>
    </Card>
  );
}
