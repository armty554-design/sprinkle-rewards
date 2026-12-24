import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { toAdminSession } from '../../utils/authHelpers';
import { callServer, describeServerError, getServerConfig, refreshServerConfig } from '../../utils/server';
import { PRIMARY_BUTTON, TextField } from '../dashboard/ui';
import NewPasswordFields, { getPasswordProblem } from './NewPasswordFields';

const TITLES = {
  sign_in: ['เข้าสู่ระบบแอดมิน', 'ใช้รหัสพนักงานและรหัสผ่านแอดมินของตนเอง'],
  setup: ['ตั้งแอดมินหลักคนแรก', 'ทำครั้งเดียว หลังจากนี้บัญชี admin ที่ใช้ร่วมกันจะใช้ไม่ได้อีก'],
  new_password: ['ตั้งรหัสผ่านของตนเอง', 'รหัสที่ได้รับเป็นรหัสชั่วคราว ต้องเปลี่ยนก่อนเริ่มใช้งาน'],
};

/** Sign-in for admins, including the first-time setup and replacing a temporary password. */
export default function AdminLogin({ onLogin, onBack }) {
  const [step, setStep] = useState('sign_in');
  const [empId, setEmpId] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [newPassword, setNewPassword] = useState({ password: '', repeated: '' });
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(() => Boolean(getServerConfig().needsSetup));

  useEffect(() => {
    refreshServerConfig().then(() => setNeedsSetup(Boolean(getServerConfig().needsSetup)));
  }, []);

  const send = async (action, payload) => {
    setError('');
    setIsBusy(true);
    const result = await callServer(action, payload);
    setIsBusy(false);
    if (!result.ok) setError(describeServerError(result.error));
    return result;
  };

  const signIn = async () => {
    const result = await send('login', { empId: needsSetup ? 'admin' : empId, password });
    if (!result.ok) return;
    if (result.needsSetup) {
      setStep('setup');
    } else if (result.admin.mustChange) {
      setToken(result.token);
      setStep('new_password');
    } else {
      onLogin(toAdminSession(result));
    }
  };

  const saveNewPassword = async () => {
    const problem = getPasswordProblem(newPassword);
    if (problem) {
      setError(problem);
      return;
    }
    const result =
      step === 'setup'
        ? await send('setup', { setupPassword: password, empId, name, password: newPassword.password })
        : await send('changePassword', { token, oldPassword: password, password: newPassword.password });
    if (result.ok) onLogin(toAdminSession(result));
  };

  const [title, note] = TITLES[step];
  return (
    <form
      className="space-y-4 text-ink"
      onSubmit={(e) => {
        e.preventDefault();
        if (step === 'sign_in') signIn();
        else saveNewPassword();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-mut">{note}</p>
        </div>
        <button
          type="button"
          aria-label="กลับหน้าเข้าสู่ระบบ"
          onClick={onBack}
          className="min-w-11 min-h-11 grid place-items-center rounded-lg text-mut hover:bg-ground cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {step === 'sign_in' && (
        <>
          {needsSetup ? (
            <p className="p-3 rounded-lg bg-ground text-sm">ยังไม่ได้ตั้งแอดมินรายคน ใส่รหัสผ่าน admin เดิมเพื่อเริ่มตั้งค่า</p>
          ) : (
            <TextField label="รหัสพนักงาน" autoComplete="username" required value={empId} onChange={setEmpId} />
          )}
          <TextField
            label={needsSetup ? 'รหัสผ่าน admin เดิม' : 'รหัสผ่าน'}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={setPassword}
          />
        </>
      )}
      {step === 'setup' && (
        <>
          <TextField label="รหัสพนักงานของคุณ" autoComplete="username" required value={empId} onChange={setEmpId} />
          <TextField label="ชื่อ-นามสกุล" autoComplete="name" required value={name} onChange={setName} />
        </>
      )}
      {step !== 'sign_in' && <NewPasswordFields value={newPassword} onChange={setNewPassword} />}

      {error && <p role="alert" className="text-warn font-semibold">{error}</p>}
      <button type="submit" disabled={isBusy} className={`${PRIMARY_BUTTON} w-full`}>
        {isBusy ? 'กำลังตรวจสอบ' : step === 'sign_in' ? 'เข้าสู่ระบบ' : 'บันทึกและเข้าสู่ระบบ'}
      </button>
      {step === 'sign_in' && !needsSetup && (
        <p className="text-sm text-mut">ลืมรหัสผ่าน ให้แอดมินหลักอีกคนตั้งรหัสชั่วคราวให้</p>
      )}
    </form>
  );
}
