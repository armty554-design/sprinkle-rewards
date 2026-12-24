import React, { useEffect, useMemo, useState } from 'react';
import { fetchLoginLog, isLoginLogReady } from '../../utils/loginLog';
import { Card, EmptyState, KeyFigures, PageHeading, SelectField } from './ui';

const VIEW_KEY = 'sprinkle_login_log_key';
const PAGE_SIZE = 50;
const DAY = 24 * 60 * 60 * 1000;
const PERIODS = [
  { value: '1', label: 'วันนี้' },
  { value: '7', label: '7 วันล่าสุด' },
  { value: '30', label: '30 วันล่าสุด' },
  { value: 'all', label: 'ทั้งหมด' },
];
const ERRORS = {
  wrong_key: 'รหัสดูประวัติไม่ถูกต้อง',
  key_not_set: 'ยังไม่ได้ตั้งรหัสดูประวัติใน Google Sheet',
};
const FIELD = 'w-full min-h-11 px-3 rounded-lg border border-edge bg-white text-base text-ink placeholder:text-mut';

const timeFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' });
const formatTime = (time) => (Number.isNaN(Date.parse(time)) ? time : timeFormat.format(new Date(time)));

function isWithin(time, period) {
  if (period === 'all') return true;
  const firstDay = dayFormat.format(new Date(Date.now() - (Number(period) - 1) * DAY));
  return !Number.isNaN(Date.parse(time)) && dayFormat.format(new Date(time)) >= firstDay;
}

export default function LoginLogView() {
  const [viewKey, setViewKey] = useState(() => sessionStorage.getItem(VIEW_KEY) || '');
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [period, setPeriod] = useState('7');
  const [role, setRole] = useState('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const load = async (key) => {
    setIsLoading(true);
    setError('');
    try {
      const result = await fetchLoginLog(key);
      if (result.ok) {
        sessionStorage.setItem(VIEW_KEY, key);
        setEntries(result.entries);
      } else {
        sessionStorage.removeItem(VIEW_KEY);
        setError(ERRORS[result.error] || 'เปิดประวัติไม่สำเร็จ');
      }
    } catch {
      setError('เชื่อมต่อ Google Sheet ไม่ได้ ลองใหม่อีกครั้ง');
    }
    setIsLoading(false);
  };

  useEffect(() => {
    if (isLoginLogReady && viewKey) load(viewKey);
    // Only on opening the page, with the key remembered for this browser tab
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

  if (!isLoginLogReady) {
    return (
      <div className="space-y-4 md:space-y-6">
        <PageHeading eyebrow="เฉพาะแอดมิน" title="ประวัติการเข้าใช้งาน" />
        <EmptyState title="ยังไม่เริ่มบันทึก">
          ต้องเชื่อม Google Sheet สำหรับเก็บประวัติก่อน ดูวิธีในคู่มือ หัวข้อประวัติการเข้าใช้งาน
        </EmptyState>
      </div>
    );
  }

  if (!entries) {
    return (
      <div className="space-y-4 md:space-y-6">
        <PageHeading eyebrow="เฉพาะแอดมิน" title="ประวัติการเข้าใช้งาน" />
        <Card className="max-w-md">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              load(viewKey);
            }}
          >
            <label className="flex flex-col gap-1 text-sm text-mut">
              รหัสดูประวัติ
              <input
                type="password"
                autoComplete="off"
                required
                value={viewKey}
                onChange={(e) => setViewKey(e.target.value)}
                className={FIELD}
              />
            </label>
            {error && <p role="alert" className="text-warn font-semibold">{error}</p>}
            <button type="submit" disabled={isLoading} className="w-full min-h-11 rounded-lg bg-ink text-white font-semibold cursor-pointer">
              {isLoading ? 'กำลังเปิด' : 'เปิดประวัติ'}
            </button>
          </form>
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
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ชื่อ รหัส หรือสาขา" className={FIELD} />
        </label>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => load(viewKey)}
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
