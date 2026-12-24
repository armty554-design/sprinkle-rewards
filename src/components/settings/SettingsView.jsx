import React, { useState } from 'react';
import { hasPermission, toAdminSession } from '../../utils/authHelpers';
import { callServer, describeServerError } from '../../utils/server';
import { Card, ChoiceButtons, PRIMARY_BUTTON, PageHeading, TextField } from '../dashboard/ui';
import AdminsSection from './AdminsSection';
import ChangesSection from './ChangesSection';
import GroupMenusSection from './GroupMenusSection';
import NewPasswordFields, { getPasswordProblem } from './NewPasswordFields';
import OfficeUsersSection from './OfficeUsersSection';

function PasswordSection({ send, onSession }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState({ password: '', repeated: '' });
  const [message, setMessage] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    const problem = getPasswordProblem(newPassword);
    if (problem) {
      setMessage({ isError: true, text: problem });
      return;
    }
    setIsBusy(true);
    const result = await send('changePassword', { oldPassword, password: newPassword.password });
    setIsBusy(false);
    if (!result.ok) {
      const text = result.error === 'wrong_password' ? 'รหัสผ่านเดิมไม่ถูกต้อง' : describeServerError(result.error);
      setMessage({ isError: true, text });
      return;
    }
    onSession(toAdminSession(result));
    setOldPassword('');
    setNewPassword({ password: '', repeated: '' });
    setMessage({ text: 'เปลี่ยนรหัสผ่านแล้ว เครื่องอื่นที่ล็อกอินค้างไว้ต้องเข้าใหม่' });
  };

  return (
    <Card title="เปลี่ยนรหัสผ่านของฉัน" className="max-w-lg">
      <form onSubmit={save} className="space-y-4">
        <TextField
          label="รหัสผ่านเดิม"
          type="password"
          autoComplete="current-password"
          required
          value={oldPassword}
          onChange={setOldPassword}
        />
        <NewPasswordFields value={newPassword} onChange={setNewPassword} />
        {message && (
          <p role={message.isError ? 'alert' : 'status'} className={`font-semibold ${message.isError ? 'text-warn' : 'text-sea'}`}>
            {message.text}
          </p>
        )}
        <button type="submit" disabled={isBusy} className={PRIMARY_BUTTON}>{isBusy ? 'กำลังบันทึก' : 'เปลี่ยนรหัสผ่าน'}</button>
      </form>
    </Card>
  );
}

export default function SettingsView({ currentUser, onSession, onSignedOut, onPendingCount }) {
  const sections = [
    hasPermission(currentUser, 'approveUsers') && { value: 'users', label: 'ผู้ใช้ออฟฟิศ' },
    currentUser.isMain && { value: 'admins', label: 'แอดมิน' },
    hasPermission(currentUser, 'manageSettings') && { value: 'menus', label: 'เมนูของแต่ละกลุ่ม' },
    hasPermission(currentUser, 'manageSettings') && { value: 'changes', label: 'ประวัติการตั้งค่า' },
    { value: 'password', label: 'รหัสผ่านของฉัน' },
  ].filter(Boolean);
  const [picked, setPicked] = useState(sections[0].value);
  const section = sections.some((s) => s.value === picked) ? picked : 'password';

  const send = async (action, payload) => {
    const result = await callServer(action, { ...payload, token: currentUser.token });
    if (result.error === 'signed_out') onSignedOut();
    return result;
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeading eyebrow="เฉพาะแอดมิน" title="ตั้งค่าระบบ" />
      <ChoiceButtons label="ส่วนของการตั้งค่า" options={sections} value={section} onChange={setPicked} />
      {section === 'users' && <OfficeUsersSection send={send} onPendingCount={onPendingCount} />}
      {section === 'admins' && <AdminsSection send={send} currentUser={currentUser} />}
      {section === 'menus' && <GroupMenusSection send={send} />}
      {section === 'changes' && <ChangesSection send={send} />}
      {section === 'password' && <PasswordSection send={send} onSession={onSession} />}
    </div>
  );
}
