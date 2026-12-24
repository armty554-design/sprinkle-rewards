import React from 'react';
import { TextField } from '../dashboard/ui';

const MIN_LENGTH = 12;

/** Same checks as the server, so most mistakes are caught before sending. */
export function getPasswordProblem({ password, repeated }) {
  if (password.length < MIN_LENGTH) return `รหัสผ่านใหม่ต้องยาวอย่างน้อย ${MIN_LENGTH} ตัว`;
  if (password !== repeated) return 'รหัสผ่านใหม่ 2 ช่องไม่ตรงกัน';
  return '';
}

export default function NewPasswordFields({ value, onChange }) {
  return (
    <>
      <TextField
        label="รหัสผ่านใหม่"
        type="password"
        autoComplete="new-password"
        required
        value={value.password}
        onChange={(password) => onChange({ ...value, password })}
        note={`อย่างน้อย ${MIN_LENGTH} ตัว และไม่มีรหัสพนักงานอยู่ข้างใน`}
      />
      <TextField
        label="รหัสผ่านใหม่อีกครั้ง"
        type="password"
        autoComplete="new-password"
        required
        value={value.repeated}
        onChange={(repeated) => onChange({ ...value, repeated })}
      />
    </>
  );
}
