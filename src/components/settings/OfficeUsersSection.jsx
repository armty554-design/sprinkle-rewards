import React, { useEffect, useState } from 'react';
import { OFFICE_BRANCH_LIST, OFFICE_POSITION_LIST, findOfficeStaffByEmpId } from '../../utils/userManagement';
import { Card, ChoiceButtons, LoadError, PLAIN_BUTTON, PRIMARY_BUTTON, SelectField, TextField, formatTime } from '../dashboard/ui';
import ConfirmButton from './ConfirmButton';
import { useServerList } from './useServerList';

const STATUSES = [
  { value: 'pending', label: 'รออนุมัติ', empty: 'ไม่มีคำขอที่รออนุมัติ' },
  { value: 'approved', label: 'อนุมัติแล้ว', empty: 'ยังไม่มีคนที่อนุมัติเพิ่มจากรายชื่อออฟฟิศ' },
  { value: 'rejected', label: 'ระงับหรือปฏิเสธ', empty: 'ไม่มีบัญชีที่ถูกระงับ' },
];
const EMPTY_FORM = { empId: '', name: '', position: '', branch: '', reason: '' };

function UserForm({ isSuspending, isBusy, onSave, onCancel }) {
  const [draft, setDraft] = useState(EMPTY_FORM);
  const change = (changes) => setDraft({ ...draft, ...changes });
  const changeEmpId = (empId) => {
    const staff = findOfficeStaffByEmpId(empId);
    change(staff ? { empId, name: staff.fullName, position: staff.position, branch: staff.branch } : { empId });
  };

  return (
    <form
      className="py-4 space-y-4 max-w-lg"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...draft, status: isSuspending ? 'rejected' : 'approved' });
      }}
    >
      <TextField label="รหัสพนักงาน" required value={draft.empId} onChange={changeEmpId} />
      <TextField label="ชื่อ-นามสกุล" required value={draft.name} onChange={(name) => change({ name })} />
      {isSuspending ? (
        <TextField label="เหตุผล (ไม่บังคับ)" value={draft.reason} onChange={(reason) => change({ reason })} />
      ) : (
        <div className="flex flex-wrap gap-3">
          <SelectField label="ตำแหน่ง" value={draft.position} onChange={(position) => change({ position })} className="basis-48">
            <option value="">เลือกตำแหน่ง</option>
            {OFFICE_POSITION_LIST.map((position) => <option key={position} value={position}>{position}</option>)}
          </SelectField>
          <SelectField label="สาขา" value={draft.branch} onChange={(branch) => change({ branch })} className="basis-40">
            <option value="">เลือกสาขา</option>
            {OFFICE_BRANCH_LIST.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
          </SelectField>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isBusy || (!isSuspending && !(draft.position && draft.branch))} className={PRIMARY_BUTTON}>
          {isBusy ? 'กำลังบันทึก' : isSuspending ? 'ระงับบัญชี' : 'เพิ่มผู้ใช้'}
        </button>
        <button type="button" onClick={onCancel} className={PLAIN_BUTTON}>ยกเลิก</button>
      </div>
    </form>
  );
}

export default function OfficeUsersSection({ send, onPendingCount }) {
  const { items: users, error, isBusy, run, reload } = useServerList(send, 'listUsers', 'users');
  const [status, setStatus] = useState('pending');
  const [openForm, setOpenForm] = useState(null); // 'add' or 'suspend'

  const countWith = (value) => (users || []).filter((user) => user.status === value).length;
  const pendingCount = countWith('pending');
  useEffect(() => {
    if (users) onPendingCount(pendingCount);
  }, [users, pendingCount, onPendingCount]);

  const decide = ({ empId }, nextStatus) => run('saveUser', { empId, status: nextStatus });
  const saveForm = async (user) => {
    const result = await run('saveUser', user);
    if (!result.ok) return;
    setOpenForm(null);
    setStatus(user.status);
  };
  const shown = (users || []).filter((user) => user.status === status);

  return (
    <Card
      title="ผู้ใช้ออฟฟิศ"
      note="คนในรายชื่อออฟฟิศเข้าได้อยู่แล้ว ส่วนนี้ใช้กับคนที่สมัครเพิ่มหรือต้องการระงับ"
      actions={
        users && !openForm && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setOpenForm('add')} className={PRIMARY_BUTTON}>เพิ่มผู้ใช้</button>
            <button type="button" onClick={() => setOpenForm('suspend')} className={PLAIN_BUTTON}>ระงับบัญชี</button>
          </div>
        )
      }
    >
      {error && <LoadError message={error} onRetry={reload} />}
      {!users && !error && <p className="text-mut">กำลังโหลด</p>}
      {openForm && (
        <UserForm key={openForm} isSuspending={openForm === 'suspend'} isBusy={isBusy} onSave={saveForm} onCancel={() => setOpenForm(null)} />
      )}
      {users && (
        <>
          <ChoiceButtons
            label="สถานะ"
            options={STATUSES.map((s) => ({ value: s.value, label: `${s.label} (${countWith(s.value)})` }))}
            value={status}
            onChange={setStatus}
            className="flex flex-wrap mb-3"
          />
          {shown.length === 0 && <p className="py-3 text-mut">{STATUSES.find((s) => s.value === status).empty}</p>}
          {shown.map((user) => (
            <div key={user.empId} className="py-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{user.name}</div>
                <div className="text-sm text-mut">{[`รหัส ${user.empId}`, user.position, user.branch].filter(Boolean).join(' · ')}</div>
                <div className="text-sm text-mut">
                  {user.decidedAt ? `${user.decidedBy} · ${formatTime(user.decidedAt)}` : `ส่งคำขอ ${formatTime(user.requestedAt)}`}
                  {user.reason && ` · ${user.reason}`}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {status !== 'approved' && (
                  <button type="button" disabled={isBusy} onClick={() => decide(user, 'approved')} className={PRIMARY_BUTTON}>อนุมัติ</button>
                )}
                {status !== 'rejected' && (
                  <ConfirmButton
                    label={status === 'pending' ? 'ปฏิเสธ' : 'ระงับ'}
                    question={`${status === 'pending' ? 'ปฏิเสธ' : 'ระงับ'} ${user.name}?`}
                    disabled={isBusy}
                    onConfirm={() => decide(user, 'rejected')}
                  />
                )}
                {status === 'rejected' && (
                  <ConfirmButton label="ลบรายการ" question={`ลบ ${user.name}?`} disabled={isBusy} onConfirm={() => decide(user, 'removed')} />
                )}
              </div>
            </div>
          ))}
        </>
      )}
    </Card>
  );
}
