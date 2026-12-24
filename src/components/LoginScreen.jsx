import React, { useEffect, useState } from 'react';
import { 
  Truck, 
  ArrowRight, 
  User, 
  AlertCircle, 
  UserPlus, 
  ArrowLeft, 
  Clock, 
  Building2,
  Briefcase,
  Lock
} from 'lucide-react';
import { findOfficeUser, OFFICE_BRANCH_LIST, OFFICE_POSITION_LIST } from '../utils/userManagement';
import { getCachedParsedMonth } from '../utils/parser';
import { isSuspendedUser, resolveLoginCredential, toOfficeSession } from '../utils/authHelpers';
import { callServer, describeServerError, isApprovedOnServer, refreshServerConfig } from '../utils/server';
import AdminLogin from './settings/AdminLogin';

const SUSPENDED_MESSAGE = 'บัญชีนี้ถูกระงับการเข้าใช้งาน กรุณาติดต่อแอดมิน';

function describeRequest({ status, reason }) {
  if (status === 'pending') return 'คำขอของรหัสนี้รอแอดมินอนุมัติอยู่';
  return `คำขอของรหัสนี้ไม่ผ่านการอนุมัติ${reason ? `: ${reason}` : ''} กรุณาติดต่อแอดมิน`;
}

export default function LoginScreen({ vehicles = [], allMonths = [], onLogin, currentMonthLabel }) {
  const [mode, setMode] = useState('login'); // 'login', 'admin_auth', 'register', 'success'
  const [inputId, setInputId] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  
  // Registration Form State (Office Management: รหัส, ชื่อ-นามสกุล, ตำแหน่ง, สาขา)
  const [regEmpId, setRegEmpId] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPosition, setRegPosition] = useState('');
  const [regBranch, setRegBranch] = useState('บางพลี');
  const [registeredUserObj, setRegisteredUserObj] = useState(null);

  // Another person may have been approved or suspended since the page was opened
  useEffect(() => {
    refreshServerConfig();
  }, []);

  // Do NOT auto-fill fullName/position/branch from office roster to prevent unauthenticated employee ID enumeration
  const handleEmpIdChange = (val) => {
    setRegEmpId(val);
  };

  const findRequest = async (empId) => {
    setIsBusy(true);
    const result = await callServer('lookup', { empId });
    setIsBusy(false);
    return result;
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const empId = inputId.trim();
    const officeUser = findOfficeUser(empId);

    // Approved by an admin: office access, even for someone who also appears as a driver
    if (!officeUser && isApprovedOnServer(empId)) {
      const { user } = await findRequest(empId);
      if (user?.status === 'approved') {
        onLogin(toOfficeSession(user));
        return;
      }
    }

    const result = resolveLoginCredential({
      inputId,
      officeUser,
      currentVehicles: vehicles,
      allMonths,
      parseCSVFn: getCachedParsedMonth,
    });
    if (result.status === 'require_admin_password') {
      setMode('admin_auth');
      return;
    }
    if (result.status === 'ok') {
      if (isSuspendedUser(result.user)) setError(SUSPENDED_MESSAGE);
      else onLogin(result.user);
      return;
    }

    // Unknown here: it may be a request that was sent or approved a moment ago
    const { user } = empId ? await findRequest(empId) : {};
    if (user?.status === 'approved') onLogin(toOfficeSession(user));
    else setError(user ? describeRequest(user) : result.message);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!regEmpId.trim()) {
      setError('กรุณาระบุรหัสพนักงาน/รหัสออฟฟิศ');
      return;
    }
    if (!regFullName.trim()) {
      setError('กรุณาระบุชื่อ - นามสกุล');
      return;
    }
    if (!regPosition.trim()) {
      setError('กรุณาเลือกตำแหน่ง');
      return;
    }
    if (!regBranch.trim()) {
      setError('กรุณาระบุสาขา');
      return;
    }

    const request = { empId: regEmpId.trim(), name: regFullName.trim(), position: regPosition, branch: regBranch };
    if (findOfficeUser(request.empId)) {
      setError(describeServerError('already_approved'));
      return;
    }
    setIsBusy(true);
    const result = await callServer('register', request);
    setIsBusy(false);
    if (!result.ok) {
      setError(describeServerError(result.error));
      return;
    }
    setRegisteredUserObj(request);
    setMode('success');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      
      {/* Brand Header */}
      <div className="text-center mb-6">
        <div className="w-14 h-14 rounded-2xl bg-sky-500 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-sky-500/20">
          <Truck className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          Sprinkle Delivery Rewards
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          ระบบตรวจสอบผลคะแนนและเงินรางวัลมาตรฐานจัดส่ง ({currentMonthLabel})
        </p>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xl shadow-slate-200/50 max-w-md w-full p-6 sm:p-8 transition-all">
        
        {/* Error Alert */}
        {error && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* 1. LOGIN MODE */}
        {mode === 'login' && (
          <>
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-900">เข้าสู่ระบบ</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ระบุ<strong className="text-slate-700">รหัสพนักงาน</strong>ของท่านเพื่อเข้าตรวจสอบข้อมูล (สำหรับพนักงานและ ผปก.)
              </p>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  รหัสพนักงาน
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="กรอกรหัสพนักงานของท่าน"
                    value={inputId}
                    onChange={(e) => {
                      setInputId(e.target.value);
                      setError('');
                    }}
                    className="w-full pl-10 pr-4 py-3 text-sm rounded-xl border border-slate-200 focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 font-medium tracking-wide placeholder:font-normal placeholder:text-slate-400"
                    autoFocus
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-sky-500/25 active:scale-[0.99] cursor-pointer"
              >
                <span>{isBusy ? 'กำลังตรวจสอบ' : 'เข้าสู่ระบบ'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Divider */}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-2.5 text-slate-400 font-medium">สำหรับเจ้าหน้าที่</span>
              </div>
            </div>

            {/* Register Button: "สมัครเข้าใช้งานสำหรับพนักงาน สำหรับออฟฟิศที่เข้าจัดการ" */}
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className="w-full py-3 px-4 rounded-xl bg-slate-50 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 border border-slate-200/90 transition-all cursor-pointer leading-tight text-center"
            >
              <UserPlus className="w-4 h-4 text-sky-500 shrink-0" />
              <span>สมัครเข้าใช้งานสำหรับพนักงาน สำหรับออฟฟิศที่เข้าจัดการ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin_auth');
                setError('');
              }}
              className="mt-2 w-full min-h-11 px-4 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>เข้าสู่ระบบแอดมิน</span>
            </button>
          </>
        )}

        {/* 1B. ADMIN PASSWORD CHALLENGE MODE */}
        {mode === 'admin_auth' && (
          <AdminLogin
            onLogin={onLogin}
            onBack={() => {
              setMode('login');
              setInputId('');
              setError('');
            }}
          />
        )}

        {/* 2. REGISTER MODE (เฉพาะ: รหัส, ชื่อ, นามสกุล, ตำแหน่ง, สาขา) */}
        {mode === 'register' && (
          <>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">
                  สมัครเข้าใช้งานสำหรับพนักงาน
                </h2>
                <p className="text-xs text-sky-600 font-medium mt-0.5">
                  สำหรับออฟฟิศที่เข้าจัดการระบบ (ต้องรอแอดมินอนุมัติ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                title="กลับหน้าเข้าสู่ระบบ"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              {/* 1. รหัสพนักงาน / รหัสออฟฟิศ */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  รหัสพนักงาน / รหัสออฟฟิศ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ระบุรหัสพนักงานของท่าน"
                  value={regEmpId}
                  onChange={(e) => handleEmpIdChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  required
                  autoFocus
                />
              </div>

              {/* 2. ชื่อ - นามสกุล */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อ - นามสกุล <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ระบุชื่อจริงและนามสกุล"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  required
                />
              </div>

              {/* 3. ตำแหน่ง */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ตำแหน่ง <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="ตำแหน่ง"
                    value={regPosition}
                    onChange={(e) => setRegPosition(e.target.value)}
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-white cursor-pointer focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                    required
                  >
                    <option value="" disabled>เลือกตำแหน่ง</option>
                    {OFFICE_POSITION_LIST.map((position) => (
                      <option key={position} value={position}>{position}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 4. สาขา */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  สาขา <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    value={regBranch}
                    onChange={(e) => setRegBranch(e.target.value)}
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 bg-white"
                    required
                  >
                    {OFFICE_BRANCH_LIST.map((branch) => (
                      <option key={branch} value={branch}>
                        {branch}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="w-1/3 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                disabled={isBusy}
                  className="w-2/3 py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-sky-500/25 transition-all cursor-pointer"
                >
                  <span>{isBusy ? 'กำลังส่ง' : 'ส่งคำขอสมัคร'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </>
        )}

        {/* 3. SUCCESS / PENDING NOTICE MODE */}
        {mode === 'success' && registeredUserObj && (
          <div className="text-center py-2 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
              <Clock className="w-8 h-8 animate-pulse" />
            </div>

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                ส่งคำขอลงทะเบียนสำเร็จ!
              </h2>
              <div className="inline-block mt-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                สถานะ: รอแอดมินอนุมัติสิทธิ์การเข้าจัดการ
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-left text-xs space-y-1.5 text-slate-600">
              <div className="flex justify-between">
                <span className="text-slate-400">รหัสพนักงาน:</span>
                <strong className="text-slate-800">{registeredUserObj.empId}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">ชื่อ - นามสกุล:</span>
                <strong className="text-slate-800">{registeredUserObj.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">ตำแหน่ง:</span>
                <strong className="text-slate-800">{registeredUserObj.position}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">สาขา:</span>
                <strong className="text-slate-800">{registeredUserObj.branch}</strong>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              ข้อมูลของคุณได้ส่งเข้าสู่ระบบแล้ว เมื่อผู้ดูแลระบบ (แอดมิน) อนุมัติสิทธิ์ คุณจะสามารถนำรหัสพนักงานนี้เข้าสู่ระบบเพื่อจัดการข้อมูลได้ทันที
            </p>

            <button
              type="button"
              onClick={() => {
                setInputId(registeredUserObj.empId);
                setMode('login');
                setError('');
              }}
              className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-sky-500/25 transition-all cursor-pointer"
            >
              <span>กลับสู่หน้าเข้าสู่ระบบ</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

      </div>

      {/* Footer */}
      <div className="mt-6 text-center">
        <p className="text-[11px] text-slate-400">
          เอ็มวอเตอร์ จำกัด ฝ่ายบริการจัดส่ง
        </p>
      </div>

    </div>
  );
}
