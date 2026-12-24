import React, { useState, lazy, Suspense } from 'react';
import { 
  Coins, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  ChevronDown, 
  Printer, 
  Truck, 
  User, 
  Clock, 
  Layers, 
  ChevronRight,
  LogOut,
  Calendar,
  ShieldCheck,
  Database,
  TrendingUp,
  ClipboardCheck,
  Settings,
  ArrowLeft,
  Link2,
  Check,
  Trash2,
  AlertCircle
} from 'lucide-react';
import { isManagementRole } from '../utils/authHelpers';

const ExecutiveComparisonView = lazy(() => import('./ExecutiveComparisonView'));
const BranchSubmissionAuditView = lazy(() => import('./BranchSubmissionAuditView'));

export default function MobileVehicleView({ 
  vehicle, 
  allVehicles = [], 
  currentMonthData,
  onSelectVehicle, 
  currentUser, 
  onLogout,
  currentMonthLabel,
  allMonths,
  selectedMonthKey,
  onSelectMonth,
  onPrint,
  onOpenApprovalModal,
  pendingUsersCount = 0,
  onOpenDataManager,
  onOpenDeleteData,
  onOpenUploadModal,
  activeTab: controlledMobileTab,
  onChangeTab,
  onCopyLink,
  linkCopied = false,
  execSubTab,
  onSelectExecSubTab,
  trendBranchFilter,
  onSelectTrendBranch,
}) {
  const [internalMobileTab, setInternalMobileTab] = useState('summary'); // 'summary', 'defects', 'all_items', 'executive', 'audit'
  const [expandedGroup, setExpandedGroup] = useState('g1');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const isSupervisor = isManagementRole(currentUser);
  const rawMobileTab = controlledMobileTab ?? internalMobileTab;
  const mobileTab =
    !isSupervisor && (rawMobileTab === 'executive' || rawMobileTab === 'audit')
      ? 'summary'
      : rawMobileTab;
  const setMobileTab = (nextTab) => {
    if (!isSupervisor && (nextTab === 'executive' || nextTab === 'audit')) return;
    if (typeof onChangeTab === 'function') {
      onChangeTab(nextTab);
    } else {
      setInternalMobileTab(nextTab);
    }
  };

  if (!vehicle) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200/80 sticky top-0 z-40 px-4 py-3 flex items-center justify-between shadow-2xs">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500 text-white flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900 leading-tight">{currentUser?.name || 'ผู้ใช้งาน'}</h2>
              <div className="text-[11px] text-slate-400">รหัสพนักงาน {currentUser?.empId || '-'}</div>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {allMonths.length > 0 && (
              <div className="relative">
                <select
                  value={selectedMonthKey}
                  onChange={(e) => onSelectMonth(e.target.value)}
                  className="py-1 pl-2.5 pr-6 text-xs font-bold bg-slate-100 text-slate-800 rounded-lg border-0 appearance-none cursor-pointer"
                >
                  {allMonths.map(m => (
                    <option key={m.key} value={m.key}>
                      {m.label.replace(' 2569', '')}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}
            {onCopyLink && (
              <button
                type="button"
                onClick={onCopyLink}
                title="คัดลอกลิงค์หน้านี้"
                className={`p-1.5 rounded-lg transition-colors ${
                  linkCopied ? 'text-emerald-600 bg-emerald-50' : 'text-slate-400 hover:text-sky-600'
                }`}
              >
                {linkCopied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
              </button>
            )}
            <button onClick={onLogout} title="ออกจากระบบ" className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center max-w-sm w-full shadow-xs space-y-2.5">
            {isSupervisor ? <AlertCircle className="w-10 h-10 text-slate-300 mx-auto mb-1" /> : <User className="w-10 h-10 text-slate-300 mx-auto mb-1" />}
            <h3 className="font-bold text-slate-900 text-sm">
              {isSupervisor && allMonths.length === 0
                ? 'ยังไม่มีข้อมูลเดือนในระบบ'
                : `ไม่พบข้อมูลของรหัสพนักงาน ${currentUser?.empId || '-'} ในเดือน ${currentMonthLabel}`}
            </h3>
            <p className="text-xs text-slate-500">
              {isSupervisor && allMonths.length === 0
                ? 'ข้อมูลเดือนหรือสาขาอาจถูกลบออกแล้ว สามารถจัดการหรือกู้คืนข้อมูลเดือนตั้งต้นได้ด้านล่าง'
                : 'กรุณาเลือกเดือนอื่นจากเมนูมุมขวาบน เพื่อดูประวัติผลคะแนนของท่าน'}
            </p>
            {isSupervisor && (onOpenDataManager || onOpenDeleteData) && (
              <div className="flex flex-col gap-2 pt-2">
                {onOpenDataManager && (
                  <button
                    onClick={onOpenDataManager}
                    className="w-full py-2 px-4 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Database className="w-4 h-4 text-sky-400" />
                    <span>จัดการข้อมูลและสาขา</span>
                  </button>
                )}
                {onOpenDeleteData && (
                  <button
                    onClick={onOpenDeleteData}
                    className="w-full py-2 px-4 rounded-xl bg-rose-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>ลบข้อมูล / กู้คืนเดือนตั้งต้น</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const { general, totals, groups, defects } = vehicle;
  const hasReward = totals.totalReward > 0;
  const hasDefects = defects.length > 0;

  const groupList = [
    { key: 'g1', group: groups.group1, title: '1. กลุ่มงานจัดส่ง', score: groups.group1.score },
    { key: 'g2', group: groups.group2, title: '2. กลุ่มงานบริการ', score: groups.group2.score },
    { key: 'g3', group: groups.group3, title: '3. กลุ่มงานเอกสาร & ผลิตภัณฑ์', score: groups.group3.score },
    { key: 'g4', group: groups.group4, title: '4. ภาพลักษณ์แบรนด์', score: groups.group4.score },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 flex flex-col">
      
      {/* Mobile Top App Bar */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-40 px-4 py-3 flex items-center justify-between shadow-2xs">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-500 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
            {general.carCode}
          </div>
          <div>
            <h2 className="font-bold text-sm text-slate-900 leading-tight">
              {general.fullName}
            </h2>
            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1 mt-0.5">
              {general.branch && (
                <span className="font-semibold text-sky-700 bg-sky-50 px-1.5 py-0.2 rounded border border-sky-200">
                  {general.branch}
                </span>
              )}
              <span>รหัส {general.empId}</span>
              <span>•</span>
              <span>{general.zone}</span>
              {general.groupNumber && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-indigo-600 bg-indigo-50 px-1 rounded">กลุ่ม {general.groupNumber}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Month Selector & Logout */}
        <div className="flex items-center space-x-2">
          <div className="relative">
            <select
              value={selectedMonthKey}
              onChange={(e) => onSelectMonth(e.target.value)}
              className="py-1 pl-2.5 pr-6 text-xs font-bold bg-slate-100 text-slate-800 rounded-lg border-0 appearance-none cursor-pointer"
            >
              {allMonths.map(m => (
                <option key={m.key} value={m.key}>
                  {m.label.replace(' 2569', '')}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {onCopyLink && (
            <button
              type="button"
              onClick={onCopyLink}
              title="คัดลอกลิงค์หน้านี้"
              className={`p-1.5 rounded-lg transition-colors ${
                linkCopied ? 'text-emerald-600 bg-emerald-50' : 'text-slate-400 hover:text-sky-600'
              }`}
            >
              {linkCopied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
            </button>
          )}

          <button
            onClick={onLogout}
            title="ออกจากระบบ"
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Vehicle Switcher & Settings Bar (Management sees all cars + Settings; multi-car employee sees ONLY own cars) */}
      {(isSupervisor || allVehicles.length > 1) && (
        <div className="bg-sky-50 px-4 py-2 border-b border-sky-100 flex items-center justify-between gap-2 text-xs text-sky-900 relative">
          <div className="flex items-center gap-1.5 grow min-w-0">
            <span className="font-medium shrink-0">{isSupervisor ? 'ดูรถ:' : 'รถของฉัน:'}</span>
            <select
              value={vehicle.id}
              onChange={(e) => {
                const found = allVehicles.find(v => v.id === e.target.value);
                if (found) onSelectVehicle(found);
              }}
              className="py-1 px-2 rounded-lg bg-white border border-sky-200 text-slate-900 font-bold text-xs truncate max-w-[180px]"
            >
              {allVehicles.map(v => (
                <option key={v.id} value={v.id}>
                  {v.general.branch ? `[${v.general.branch}] ` : ''}{v.general.carCode} - {v.general.fullName} {v.general.groupNumber ? `(กลุ่ม ${v.general.groupNumber})` : ''}
                </option>
              ))}
            </select>
          </div>

          {isSupervisor && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(prev => !prev)}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 transition-transform"
              >
                <Settings className="w-3.5 h-3.5 text-sky-400" />
                <span>ตั้งค่า</span>
                {pendingUsersCount > 0 && (
                  <span className="bg-amber-400 text-slate-950 font-black text-[10px] px-1.5 py-0.2 rounded-full">
                    {pendingUsersCount}
                  </span>
                )}
              </button>

              {isSettingsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsSettingsOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50 text-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        setMobileTab('audit');
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-sky-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>ตรวจบันทึกข้อมูล</span>
                    </button>
                    {onOpenDataManager && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenDataManager();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Database className="w-4 h-4 text-slate-600 shrink-0" />
                        <span>จัดการข้อมูลและสาขา</span>
                      </button>
                    )}
                    {onOpenDeleteData && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenDeleteData();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>ลบข้อมูล (เดือน / สาขา)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        onOpenApprovalModal();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>อนุมัติพนักงานออฟฟิศ</span>
                      </span>
                      {pendingUsersCount > 0 && (
                        <span className="bg-amber-400 text-slate-950 font-black text-[10px] px-1.5 rounded-full">
                          {pendingUsersCount}
                        </span>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <main className="p-4 space-y-4 flex-1">
        
        {/* TAB 1: SUMMARY / PAY STATEMENT */}
        {mobileTab === 'summary' && (
          <div className="space-y-4">
            
            {/* Big Net Reward Card */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs text-center">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                เงินรางวัลสุทธิประจำเดือน ({currentMonthLabel})
              </span>
              <div className={`text-4xl font-black mt-1 tracking-tight ${
                totals.totalReward < 0 ? 'text-rose-600' : totals.totalReward > 0 ? 'text-emerald-600' : 'text-slate-400'
              }`}>
                {totals.totalReward < 0 ? `-฿${Math.abs(totals.totalReward).toLocaleString()}` : `฿${totals.totalReward.toLocaleString()}`}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2">
                <span className={`text-xs px-2.5 py-0.5 rounded-lg font-bold ${
                  totals.totalPercent >= 95 ? 'bg-emerald-100 text-emerald-800' : totals.totalPercent >= 85 ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  คะแนนรวม: {totals.totalScore} ({totals.totalPercent}%)
                </span>
                <span className="text-slate-300">•</span>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-lg ${
                  totals.overallLevel.includes('<') || totals.totalPercent < 85 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  ผลประเมิน: {totals.overallLevel}
                </span>
              </div>

              {!general.qualified && (
                <div className="mt-3 text-xs bg-rose-50 text-rose-700 font-medium py-1.5 px-3 rounded-xl border border-rose-200 inline-block">
                  ยอดส่งไม่ถึงเกณฑ์ 3,000 ถัง (ส่งได้ {general.totalDelivered.toLocaleString()} ถัง)
                </div>
              )}
            </div>

            {/* Quick stats grid */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-slate-400 block text-[11px]">ยอดส่งจริง</span>
                <strong className="text-slate-800 text-sm font-bold">{general.totalDelivered.toLocaleString()} ถัง</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-slate-400 block text-[11px]">สมาชิก</span>
                <strong className="text-slate-800 text-sm font-bold">{general.totalMembers.toLocaleString()} ราย</strong>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/70 shadow-2xs">
                <span className="text-slate-400 block text-[11px]">ระยะทาง</span>
                <strong className="text-slate-800 text-sm font-bold">{general.distance.toLocaleString()} กม.</strong>
              </div>
            </div>

            {/* Pending deduction alert */}
            {totals.pendingDeduction > 0 && (
              <div className="bg-rose-50 p-4 rounded-2xl border border-rose-200 text-xs text-rose-900 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <Clock className="w-4 h-4 text-rose-600" />
                  <span className="font-semibold">ยอดค้างรอหักเดือนถัดไป:</span>
                </div>
                <strong className="text-sm font-bold text-rose-700">฿{totals.pendingDeduction.toLocaleString()} บ.</strong>
              </div>
            )}

            {/* Summary card for defects */}
            <div 
              onClick={() => setMobileTab('defects')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                hasDefects 
                  ? 'bg-amber-50/70 border-amber-200' 
                  : 'bg-emerald-50/70 border-emerald-200'
              }`}
            >
              <div className="flex items-center space-x-3">
                {hasDefects ? (
                  <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                )}
                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-slate-900">
                    {hasDefects ? `พบรายการที่ตกเกณฑ์ / ถูกหัก (${defects.length} ข้อ)` : 'ผ่านเกณฑ์ครบทุกหัวข้อ'}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {hasDefects ? 'แตะที่นี่เพื่อดูรายละเอียดว่าโดนหักข้อไหนบ้าง' : 'ทำผลงานได้ดีเยี่ยม'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>

            {/* Group rewards mini cards */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-xs space-y-2">
              <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider mb-2">
                เงินรางวัลแยกตามกลุ่มงาน
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50">
                  <span className="text-slate-600">1. กลุ่มงานจัดส่ง</span>
                  <strong className={`font-bold ${
                    groups.group1.reward < 0 ? 'text-rose-600' : groups.group1.reward > 0 ? 'text-emerald-700' : 'text-slate-400'
                  }`}>
                    {groups.group1.reward < 0 ? `-฿${Math.abs(groups.group1.reward).toLocaleString()}` : `฿${groups.group1.reward.toLocaleString()}`}
                  </strong>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50">
                  <span className="text-slate-600">2. กลุ่มงานบริการ</span>
                  <strong className={`font-bold ${
                    groups.group2.reward < 0 ? 'text-rose-600' : groups.group2.reward > 0 ? 'text-emerald-700' : 'text-slate-400'
                  }`}>
                    {groups.group2.reward < 0 ? `-฿${Math.abs(groups.group2.reward).toLocaleString()}` : `฿${groups.group2.reward.toLocaleString()}`}
                  </strong>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50">
                  <span className="text-slate-600">3. กลุ่มงานเอกสาร &amp; ผลิตภัณฑ์</span>
                  <strong className={`font-bold ${
                    groups.group3.reward < 0 ? 'text-rose-600' : groups.group3.reward > 0 ? 'text-emerald-700' : 'text-slate-400'
                  }`}>
                    {groups.group3.reward < 0 ? `-฿${Math.abs(groups.group3.reward).toLocaleString()}` : `฿${groups.group3.reward.toLocaleString()}`}
                  </strong>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-slate-50">
                  <span className="text-slate-600">4. กลุ่มงานภาพลักษณ์แบรนด์</span>
                  <strong className={`font-bold ${
                    groups.group4.reward < 0 ? 'text-rose-600' : groups.group4.reward > 0 ? 'text-emerald-700' : 'text-slate-400'
                  }`}>
                    {groups.group4.reward < 0 ? `-฿${Math.abs(groups.group4.reward).toLocaleString()}` : `฿${groups.group4.reward.toLocaleString()}`}
                  </strong>
                </div>
              </div>
            </div>

            {/* Print Slip Button */}
            <button
              onClick={() => onPrint(vehicle)}
              className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์สลิปผลงาน (PDF)</span>
            </button>

          </div>
        )}

        {/* TAB 2: DEFECTS ONLY (จุดที่ตก) */}
        {mobileTab === 'defects' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-1 px-1">
              <h3 className="font-bold text-sm text-slate-900">
                รายการที่ตกเกณฑ์ / ถูกหักคะแนน
              </h3>
              <span className="text-xs text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                ตก {defects.length} ข้อ
              </span>
            </div>

            {hasDefects ? (
              defects.map((d, idx) => (
                <div 
                  key={idx}
                  className={`p-4 rounded-2xl border ${
                    d.severity === 'danger'
                      ? 'bg-white border-rose-200 shadow-2xs'
                      : 'bg-white border-amber-200 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded-md ${
                      d.severity === 'danger' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      ข้อ {d.code}
                    </span>
                    <strong className={`text-xs font-bold ${
                      d.severity === 'danger' ? 'text-rose-600' : 'text-amber-600'
                    }`}>
                      {d.impact}
                    </strong>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900">{d.title}</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{d.detail}</p>
                </div>
              ))
            ) : (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <h4 className="font-bold text-sm text-slate-800">ไม่มีรายการตกเกณฑ์</h4>
                <p className="text-xs text-slate-400 mt-1">เบอร์รถนี้ผ่านเกณฑ์มาตรฐานครบถ้วน</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ALL EVALUATION ITEMS (ACCORDION CARDS) */}
        {mobileTab === 'all_items' && (
          <div className="space-y-3">
            <h3 className="font-bold text-sm text-slate-900 mb-2 px-1">
              แจกแจงเกณฑ์ประเมินครบทุกข้อ (1.1 ถึง 4.7)
            </h3>

            {groupList.map(({ key, group, title, score }) => {
              const isExpanded = expandedGroup === key;

              return (
                <div key={key} className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
                  
                  {/* Group accordion header */}
                  <button
                    onClick={() => setExpandedGroup(isExpanded ? '' : key)}
                    className="w-full p-4 text-left flex items-center justify-between bg-slate-50/50"
                  >
                    <div>
                      <h4 className="font-bold text-xs sm:text-sm text-slate-800">{title}</h4>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          group.percent >= 85 ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}>
                          {score} คะแนน ({group.percent}%)
                        </span>
                        <span className={`text-[11px] font-bold ${group.reward < 0 ? 'text-rose-600' : group.reward > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                          • รางวัล {group.reward < 0 ? `-฿${Math.abs(group.reward).toLocaleString()}` : `฿${group.reward.toLocaleString()}`}
                        </span>
                      </div>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Items list */}
                  {isExpanded && (
                    <div className="divide-y divide-slate-100 p-2">
                      {group.items.map((item, idx) => (
                        <div key={idx} className="p-3 text-xs flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-800">{item.code}</span>
                              <span className="font-medium text-slate-800">{item.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              เกณฑ์: {item.target} • ผลงาน: <strong className="text-slate-700">{item.result}</strong>
                              {item.percent !== null && item.percent !== undefined ? ` (${item.percent}%)` : ''}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {renderMobileScoreBadge(item)}
                            {item.reward !== undefined && (
                              <div className={`text-[11px] font-bold mt-1 ${item.reward < 0 ? 'text-rose-600' : item.reward > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                {item.reward < 0 ? `-฿${Math.abs(item.reward)}` : `฿${item.reward.toLocaleString()}`}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: EXECUTIVE COMPARISON VIEW (FOR SUPERVISORS / MANAGERS) */}
        {mobileTab === 'executive' && isSupervisor && currentMonthData && (
          <div className="space-y-4">
            <Suspense fallback={<div className="py-12 text-center text-xs text-slate-400 font-medium">กำลังโหลดข้อมูลผู้บริหาร...</div>}>
              <ExecutiveComparisonView
                data={currentMonthData}
                allMonthsList={allMonths}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={onSelectMonth}
                currentUser={currentUser}
                onOpenUploadModal={onOpenUploadModal}
                onOpenDataManager={onOpenDataManager}
                subTab={execSubTab}
                onSelectSubTab={onSelectExecSubTab}
                trendBranchFilter={trendBranchFilter}
                onSelectTrendBranch={onSelectTrendBranch}
                onSelectVehicle={(v) => {
                  if (typeof onSelectVehicle === 'function') onSelectVehicle(v);
                  setMobileTab('defects');
                }}
              />
            </Suspense>
          </div>
        )}

        {/* TAB 5: BRANCH SUBMISSION AUDIT VIEW (Opened via Settings) */}
        {mobileTab === 'audit' && isSupervisor && currentMonthData && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs">
              <span className="font-semibold text-slate-600">ตั้งค่า &gt; <strong className="text-slate-900">ตรวจบันทึกข้อมูล</strong></span>
              <button
                type="button"
                onClick={() => setMobileTab('summary')}
                className="inline-flex items-center gap-1 text-sky-600 font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับ</span>
              </button>
            </div>
            <Suspense fallback={<div className="py-12 text-center text-xs text-slate-400 font-medium">กำลังโหลดหน้าตรวจสอบข้อมูล...</div>}>
              <BranchSubmissionAuditView
                data={currentMonthData}
                allMonthsList={allMonths}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={onSelectMonth}
                currentUser={currentUser}
                onOpenUploadModal={onOpenUploadModal}
              />
            </Suspense>
          </div>
        )}

      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200/80 px-4 py-2 z-40 flex items-center justify-around shadow-lg">
        
        {/* Tab 1: สรุปรางวัล */}
        <button
          onClick={() => setMobileTab('summary')}
          className={`flex flex-col items-center py-1 px-3 rounded-xl transition-colors ${
            mobileTab === 'summary' ? 'text-sky-600 font-bold' : 'text-slate-400'
          }`}
        >
          <Coins className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">สรุปรางวัล</span>
        </button>

        {/* Tab 2: จุดที่ตก */}
        <button
          onClick={() => setMobileTab('defects')}
          className={`flex flex-col items-center py-1 px-3 rounded-xl transition-colors relative ${
            mobileTab === 'defects' ? 'text-rose-600 font-bold' : 'text-slate-400'
          }`}
        >
          <AlertTriangle className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">จุดที่ตก</span>
          {hasDefects && (
            <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-rose-500"></span>
          )}
        </button>

        {/* Tab 3: ทุกข้อ */}
        <button
          onClick={() => setMobileTab('all_items')}
          className={`flex flex-col items-center py-1 px-3 rounded-xl transition-colors ${
            mobileTab === 'all_items' ? 'text-sky-600 font-bold' : 'text-slate-400'
          }`}
        >
          <Layers className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">เกณฑ์ทุกข้อ</span>
        </button>

        {/* Tab 4: ผู้บริหาร (เฉพาะหัวหน้างาน / แอดมิน / ออฟฟิศ) */}
        {isSupervisor && (
          <button
            onClick={() => setMobileTab('executive')}
            className={`flex flex-col items-center py-1 px-2.5 rounded-xl transition-colors ${
              mobileTab === 'executive' ? 'text-slate-900 font-bold' : 'text-slate-400'
            }`}
          >
            <TrendingUp className="w-5 h-5 mb-0.5 text-sky-500" />
            <span className="text-[10px]">ผู้บริหาร</span>
          </button>
        )}

      </nav>

    </div>
  );
}

function renderMobileScoreBadge(item) {
  const { score, fullScore, status, isGroupSummary } = item;

  if (score < 0) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
        {score}
      </span>
    );
  }

  if (isGroupSummary || fullScore === null) {
    const badgeClass =
      status === 'pass'
        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
        : status === 'warning'
        ? 'bg-amber-100 text-amber-800 border border-amber-200'
        : status === 'fail'
        ? 'bg-rose-100 text-rose-700 border border-rose-200'
        : 'bg-slate-100 text-slate-700 border border-slate-200';
    return (
      <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold ${badgeClass}`}>
        {score}
      </span>
    );
  }

  if (fullScore > 0) {
    if (score >= fullScore) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          {score}
        </span>
      );
    }
    if (score > 0) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
          {score}
        </span>
      );
    }
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
        {score}
      </span>
    );
  }

  if (score > 0) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
        +{score}
      </span>
    );
  }

  if (status === 'fail') {
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
        {score}
      </span>
    );
  }

  return (
    <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold text-slate-700 bg-slate-100">
      {score}
    </span>
  );
}
