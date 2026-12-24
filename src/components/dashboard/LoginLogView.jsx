import React, { useEffect, useMemo, useState } from 'react';
import { callServer, describeServerError } from '../../utils/server';
import { Card, EmptyState, INPUT, KeyFigures, LoadError, PageHeading, SelectField, formatTime } from './ui';

const PAGE_SIZE = 50;
const DAY = 24 * 60 * 60 * 1000;
const PERIODS = [
  { value: '1', label: 'วันนี้' },
  { value: '7', label: '7 วันล่าสุด' },
  { value: '30', label: '30 วันล่าสุด' },
  { value: 'all', label: 'ทั้งหมด' },
];

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' });

function isWithin(time, period) {
  if (period === 'all') return true;
  const firstDay = dayFormat.format(new Date(Date.now() - (Number(period) - 1) * DAY));
  return !Number.isNaN(Date.parse(time)) && dayFormat.format(new Date(time)) >= firstDay;
}

export default function LoginLogView({ token, onSignedOut }) {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [period, setPeriod] = useState('7');
  const [role, setRole] = useState('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const load = async () => {
    setIsLoading(true);
    setError('');
    const result = await callServer('listLog', { token });
    setIsLoading(false);
    if (result.ok) setEntries(result.entries);
    else if (result.error === 'signed_out') onSignedOut();
    else setError(describeServerError(result.error));
  };

  useEffect(() => {
    load();
    // Only on opening the page; "โหลดใหม่" fetches again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inPeriod = useMemo(() => (entries || []).filter((e) => isWithin(e.time, period)), [entries, period]);
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    return inPeriod.filter(
      (e) =>
        (role === 'all' || e.role === role) &&
        (!text || [e.empId, e.name, e.branch].some((field) => field.toLowerCase().includes(text)))
    );
  }, [inPeriod, role, query]);
  const roles = useMemo(() => [...new Set((entries || []).map((e) => e.role))].filter(Boolean).sort(), [entries]);
  const countPeople = (list) => new Set(list.map((e) => e.empId)).size;

  if (!entries) {
    return (
      <div className="space-y-4 md:space-y-6">
        <PageHeading eyebrow="เฉพาะแอดมิน" title="ประวัติการเข้าใช้งาน" />
        <Card>
          {error ? <LoadError message={error} onRetry={load} /> : <p className="text-mut">กำลังเปิดประวัติ</p>}
        </Card>
      </div>
    );
  }

  const today = entries.filter((e) => isWithin(e.time, '1'));
  const driversToday = today.filter((e) => e.role === 'พี่สปริงเคิล');
  const othersToday = today.filter((e) => e.role !== 'พี่สปริงเคิล');

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading eyebrow="เฉพาะแอดมิน" title="ประวัติการเข้าใช้งาน">
        <SelectField label="ช่วงเวลา" value={period} onChange={setPeriod} className="md:w-44">
          {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </SelectField>
        <SelectField label="กลุ่มผู้ใช้" value={role} onChange={setRole} className="md:w-44">
          <option value="all">ทุกกลุ่ม</option>
          {roles.map((r) => <option key={r} value={r}>{r}</option>)}
        </SelectField>
        <label className="flex flex-col gap-1 text-sm text-mut max-md:basis-full md:w-56">
          ค้นหา
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ชื่อ รหัส หรือสาขา" className={INPUT} />
        </label>
        <button
          type="button"
          disabled={isLoading}
          onClick={load}
          className="self-end min-h-11 px-4 rounded-lg border border-edge bg-white font-semibold cursor-pointer hover:bg-ground"
        >
          {isLoading ? 'กำลังโหลด' : 'โหลดใหม่'}
        </button>
      </PageHeading>
      {error && <p role="alert" className="text-warn font-semibold">{error}</p>}

      <KeyFigures
        items={[
          { label: 'วันนี้', value: `${countPeople(today)} คน`, note: `${today.length} ครั้ง` },
          { label: 'พี่สปริงเคิลวันนี้', value: `${countPeople(driversToday)} คน`, note: `${driversToday.length} ครั้ง` },
          { label: 'กลุ่มอื่นวันนี้', value: `${countPeople(othersToday)} คน`, note: `${othersToday.length} ครั้ง` },
          { label: 'ตามตัวกรอง', value: `${countPeople(shown)} คน`, note: `${shown.length} ครั้ง` },
        ]}
      />

      {shown.length === 0 ? (
        <EmptyState title="ไม่พบการเข้าใช้งาน">ลองเลือกช่วงเวลาหรือกลุ่มอื่น</EmptyState>
      ) : (
        <Card title="รายการล่าสุด">
          {shown.slice(0, visibleCount).map((e, i) => (
            <div key={`${e.time}-${e.empId}-${i}`} className="py-3 border-t border-line grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-6 gap-y-0.5">
              <div>
                <div className="font-semibold">{e.name || 'ไม่ทราบชื่อ'}</div>
                <div className="text-sm text-mut">รหัส {e.empId} · {e.role}{e.branch && ` · ${e.branch}`}</div>
              </div>
              <div className="text-sm text-mut md:self-center">{e.event === 'login' ? 'เข้าสู่ระบบ' : 'เปิดใช้งาน'} · {e.device}</div>
              <div className="text-sm font-semibold md:self-center md:text-right">{formatTime(e.time)}</div>
            </div>
          ))}
          {shown.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}
              className="w-full min-h-11 mt-2 rounded-lg border border-edge font-semibold cursor-pointer hover:bg-ground"
            >
              แสดงเพิ่ม
            </button>
          )}
        </Card>
      )}
    </div>
  );
}
