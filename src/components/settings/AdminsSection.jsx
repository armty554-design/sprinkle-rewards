import React, { useState } from 'react';
import { ADMIN_PERMISSIONS } from '../../utils/authHelpers';
import { findOfficeStaffByEmpId } from '../../utils/userManagement';
import { Card, LoadError, PLAIN_BUTTON, PRIMARY_BUTTON, TextField } from '../dashboard/ui';
import ConfirmButton from './ConfirmButton';
import { useServerList } from './useServerList';

const NEW_ADMIN = { empId: '', name: '', isMain: false, permissions: ['uploadData', 'approveUsers'] };

function describeRights(admin) {
  if (admin.isMain) return 'แอดมินหลัก ทำได้ทุกอย่าง';
  const labels = ADMIN_PERMISSIONS.filter((p) => admin.permissions.includes(p.key)).map((p) => p.label);
  return labels.join(' · ') || 'ดูข้อมูลอย่างเดียว';
}

function AdminForm({ admin, isNew, isBusy, onSave, onCancel }) {
  const [draft, setDraft] = useState(admin);
  const change = (changes) => setDraft({ ...draft, ...changes });
  const toggle = (key) =>
    change({ permissions: draft.permissions.includes(key) ? draft.permissions.filter((p) => p !== key) : [...draft.permissions, key] });

  return (
    <form
      className="py-4 space-y-4 max-w-lg"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
    >
      {isNew && (
        <TextField
          label="รหัสพนักงาน"
          required
          value={draft.empId}
          onChange={(empId) => change({ empId, name: findOfficeStaffByEmpId(empId)?.fullName || draft.name })}
        />
      )}
      <TextField label="ชื่อ-นามสกุล" required value={draft.name} onChange={(name) => change({ name })} />
      <fieldset>
        <legend className="text-sm text-mut">สิทธิ์</legend>
        <label className="min-h-11 flex items-center gap-3 border-b border-line cursor-pointer">
          <input type="checkbox" className="w-5 h-5 accent-sea" checked={draft.isMain} onChange={() => change({ isMain: !draft.isMain })} />
          <span className="font-semibold">แอดมินหลัก</span>
          <span className="text-sm text-mut">ทำได้ทุกอย่าง รวมเพิ่มและถอนแอดมิน</span>
        </label>
        {ADMIN_PERMISSIONS.map((permission) => (
          <label key={permission.key} className="min-h-11 flex items-center gap-3 border-b border-line cursor-pointer has-[:disabled]:text-mut">
            <input
              type="checkbox"
              className="w-5 h-5 accent-sea"
              disabled={draft.isMain}
              checked={draft.isMain || draft.permissions.includes(permission.key)}
              onChange={() => toggle(permission.key)}
            />
            {permission.label}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isBusy} className={PRIMARY_BUTTON}>{isBusy ? 'กำลังบันทึก' : isNew ? 'เพิ่มแอดมิน' : 'บันทึกสิทธิ์'}</button>
        <button type="button" onClick={onCancel} className={PLAIN_BUTTON}>ยกเลิก</button>
      </div>
    </form>
  );
}

export default function AdminsSection({ send, currentUser }) {
  const { items: admins, error, isBusy, run, reload } = useServerList(send, 'listAdmins', 'admins');
  const [openForm, setOpenForm] = useState(null); // an admin's empId, or 'new'
  const [issued, setIssued] = useState(null);

  const save = async (admin) => {
    const isKnown = openForm === 'new' && admins.some((a) => a.empId.toLowerCase() === admin.empId.trim().toLowerCase());
    if (isKnown) {
      setOpenForm(admins.find((a) => a.empId.toLowerCase() === admin.empId.trim().toLowerCase()).empId);
      return;
    }
    const result = await run('saveAdmin', admin);
    if (!result.ok) return;
    setOpenForm(null);
    if (result.temporaryPassword) setIssued({ name: admin.name, password: result.temporaryPassword });
  };
  const resetPassword = async (admin) => {
    const result = await run('resetAdminPassword', { empId: admin.empId });
    if (result.ok) setIssued({ name: admin.name, password: result.temporaryPassword });
  };

  return (
    <Card
      title="แอดมิน"
      note="ควรมีแอดมินหลักอย่างน้อย 2 คน เผื่อคนหนึ่งลืมรหัสผ่าน"
      actions={
        admins && openForm !== 'new' && (
          <button type="button" onClick={() => setOpenForm('new')} className={PRIMARY_BUTTON}>เพิ่มแอดมิน</button>
        )
      }
    >
      {issued && (
        <div role="status" className="mb-4 p-4 rounded-lg bg-ground">
          <p className="font-semibold">รหัสผ่านชั่วคราวของ {issued.name}</p>
          <p className="my-1 text-xl font-semibold break-all select-all">{issued.password}</p>
          <p className="text-sm text-mut">แสดงครั้งเดียว ส่งให้เจ้าตัวโดยตรง แล้วระบบจะให้ตั้งรหัสใหม่ตอนล็อกอินครั้งแรก</p>
          <button type="button" onClick={() => setIssued(null)} className={`${PLAIN_BUTTON} mt-3`}>จดแล้ว</button>
        </div>
      )}
      {error && <LoadError message={error} onRetry={reload} />}
      {!admins && !error && <p className="text-mut">กำลังโหลด</p>}
      {openForm === 'new' && <AdminForm isNew admin={NEW_ADMIN} isBusy={isBusy} onSave={save} onCancel={() => setOpenForm(null)} />}
      {admins?.map((admin) => (
        <div key={admin.empId} className="py-4 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold">{admin.name}{admin.empId === currentUser.empId && ' (คุณ)'}</div>
              <div className="text-sm text-mut">รหัส {admin.empId} · {describeRights(admin)}</div>
              {admin.mustChange && <div className="text-sm font-semibold text-warn">ยังไม่ได้ตั้งรหัสผ่านของตนเอง</div>}
            </div>
            {openForm !== admin.empId && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setOpenForm(admin.empId)} className={PLAIN_BUTTON}>แก้สิทธิ์</button>
                {admin.empId !== currentUser.empId && (
                  <>
                    <ConfirmButton label="ตั้งรหัสชั่วคราว" question="รหัสเดิมจะใช้ไม่ได้" disabled={isBusy} onConfirm={() => resetPassword(admin)} />
                    <ConfirmButton label="ถอนแอดมิน" question={`ถอน ${admin.name}?`} disabled={isBusy} onConfirm={() => run('removeAdmin', { empId: admin.empId })} />
                  </>
                )}
              </div>
            )}
          </div>
          {openForm === admin.empId && <AdminForm admin={admin} isBusy={isBusy} onSave={save} onCancel={() => setOpenForm(null)} />}
        </div>
      ))}
    </Card>
  );
}
