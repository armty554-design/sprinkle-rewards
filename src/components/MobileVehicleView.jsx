import React, { useState, lazy, Suspense } from 'react';
import {
  Coins,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  User,
  Layers,
  LogOut,
  ShieldCheck,
  Database,
  ClipboardCheck,
  Settings,
  ArrowLeft,
  Link2,
  Check,
  Home,
} from 'lucide-react';
import { isManagementRole, isSelfOnlyRole, canAccessTab, hasPermission } from '../utils/authHelpers';
import DriverSummary from './dashboard/DriverSummary';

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
  onOpenUploadModal,
  activeTab: controlledMobileTab,
  onChangeTab,
  onCopyLink,
  linkCopied = false,
  execSubTab,
  onSelectExecSubTab,
  trendBranchFilter,
  onSelectTrendBranch,
  onGoHome,
}) {
  const [internalMobileTab, setInternalMobileTab] = useState('summary'); // 'summary', 'defects', 'all_items', 'executive', 'audit'
  const [expandedGroup, setExpandedGroup] = useState('g1');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const isSupervisor = isManagementRole(currentUser);
  const canCompare = canAccessTab(currentUser, 'executive');
  const canAudit = canAccessTab(currentUser, 'audit');
  const canManageData = hasPermission(currentUser, 'manageData');
  const canApproveUsers = hasPermission(currentUser, 'approveUsers');
  const hasSettingsMenu = canAudit || canManageData || canApproveUsers;
  const isMobileTabAllowed = (tab) =>
    tab === 'executive' ? canCompare : tab === 'audit' ? canAudit : true;
  const rawMobileTab = controlledMobileTab ?? internalMobileTab;
  const mobileTab = isMobileTabAllowed(rawMobileTab) ? rawMobileTab : 'summary';
  const setMobileTab = (nextTab) => {
    if (!isMobileTabAllowed(nextTab)) return;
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
            <div className="relative">
              <select
                value={selectedMonthKey}
                onChange={(e) => onSelectMonth(e.target.value)}
                className="py-1 pl-2.5 pr-6 text-xs font-bold bg-slate-100 text-slate-800 rounded-lg border-0 appearance-none cursor-pointer"
              >
                {allMonths.map(m => (
                  <option key={m.key} value={m.key}>
                    {m.label}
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
            <button onClick={onLogout} title="ออกจากระบบ" className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center max-w-sm w-full shadow-xs">
            <User className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 text-sm">
              ไม่พบข้อมูลของรหัสพนักงาน {currentUser?.empId || '-'} ในเดือน {currentMonthLabel}
            </h3>
            <p className="text-xs text-slate-500 mt-1.5">
              กรุณาเลือกเดือนอื่นจากเมนูมุมขวาบน เพื่อดูประวัติผลคะแนนของท่าน
            </p>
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
          <div className="min-w-8 h-8 px-1.5 rounded-lg bg-sea text-white flex items-center justify-center font-bold text-xs">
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
                  {m.label}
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

          {hasSettingsMenu && (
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
                    {canAudit && (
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
                    )}
                    {canManageData && (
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
                    {canApproveUsers && (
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
                    )}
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
          <DriverSummary
            vehicle={vehicle}
            allMonths={allMonths}
            selectedMonthKey={selectedMonthKey}
            isSelf={isSelfOnlyRole(currentUser)}
            onShowFailed={() => setMobileTab('defects')}
            onPrint={onPrint}
          />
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
        {mobileTab === 'executive' && canCompare && currentMonthData && (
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
        {mobileTab === 'audit' && canAudit && currentMonthData && (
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
            mobileTab === 'summary' ? 'text-sky-600 font-bold' : 'text-mut'
          }`}
        >
          <Coins className="w-5 h-5 mb-0.5" />
          <span className="text-xs">สรุปรางวัล</span>
        </button>

        {/* Tab 2: จุดที่ตก */}
        <button
          onClick={() => setMobileTab('defects')}
          className={`flex flex-col items-center py-1 px-3 rounded-xl transition-colors relative ${
            mobileTab === 'defects' ? 'text-rose-600 font-bold' : 'text-mut'
          }`}
        >
          <AlertTriangle className="w-5 h-5 mb-0.5" />
          <span className="text-xs">จุดที่ตก</span>
          {hasDefects && (
            <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-rose-500"></span>
          )}
        </button>

        {/* Tab 3: ทุกข้อ */}
        <button
          onClick={() => setMobileTab('all_items')}
          className={`flex flex-col items-center py-1 px-3 rounded-xl transition-colors ${
            mobileTab === 'all_items' ? 'text-sky-600 font-bold' : 'text-mut'
          }`}
        >
          <Layers className="w-5 h-5 mb-0.5" />
          <span className="text-xs">เกณฑ์ทุกข้อ</span>
        </button>

        {/* Tab 4: back to the main pages (management only; drivers have no other pages) */}
        {isSupervisor && (
          <button onClick={onGoHome} className="flex flex-col items-center py-1 px-3 rounded-xl text-mut">
            <Home className="w-5 h-5 mb-0.5" />
            <span className="text-xs">ภาพรวม</span>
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
