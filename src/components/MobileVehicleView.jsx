import React, { useEffect, useState, lazy, Suspense } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Coins,
  Database,
  DownloadCloud,
  History,
  Home,
  Link2,
  ListChecks,
  LogOut,
  Menu,
  Printer,
  Settings,
  Trash2,
  ArrowUpDown,
  MessageSquareWarning,
  RotateCw,
  Trophy,
  Truck,
  Upload,
  User,
} from 'lucide-react';
import { canAccessTab, isManagementRole } from '../utils/authHelpers';
import { RESTRICTED_MOBILE_TABS } from '../utils/urlState';
import { describeMonth } from '../utils/mobileInsights';
import { useRecentMonths } from '../hooks/useRecentMonths';
import { useTextSize } from '../hooks/useTextSize';
import { DriverFixes, DriverReward } from './mobile/DriverPages';
import { CARD } from './mobile/ui';

const BranchSubmissionAuditView = lazy(() => import('./BranchSubmissionAuditView'));
const ExecutiveOverview = lazy(() =>
  import('./mobile/ExecutivePages').then((m) => ({ default: m.ExecutiveOverview }))
);
const ExecutiveBranches = lazy(() =>
  import('./mobile/ExecutivePages').then((m) => ({ default: m.ExecutiveBranches }))
);

const VEHICLE_TABS = [
  { key: 'summary', label: 'รางวัล', icon: Coins },
  { key: 'defects', label: 'ต้องแก้', icon: AlertTriangle },
  { key: 'all_items', label: 'เกณฑ์', icon: ListChecks },
];

const PAGE_TITLES = {
  executive: 'ภาพรวม',
  exec_branches: 'เทียบสาขา',
  compare: 'เปรียบเทียบ',
  excellence: 'ยอดเยี่ยมประจำปี',
  complaints: 'ข้อร้องเรียน',
  login_log: 'ประวัติการเข้าใช้งาน',
  auto_pull: 'ดึงข้อมูลอัตโนมัติ',
  settings: 'ตั้งค่าระบบ',
  audit: 'ตรวจบันทึกข้อมูล',
  more: 'เพิ่มเติม',
};

// Pages shared with the desktop dashboard; each has its own month field
const DASHBOARD_PAGES = ['compare', 'excellence', 'complaints', 'login_log', 'auto_pull', 'settings'];

const LOADING = <div className="py-12 text-center text-[#51647A]">กำลังโหลดข้อมูล...</div>;

function TextSizeControl({ textSize }) {
  const button =
    'w-14 min-h-[48px] rounded-[14px] border border-[#DCE4EC] bg-white font-semibold text-[#0B5CAD] disabled:text-[#6B7C8F]';
  return (
    <div role="group" aria-label="ขนาดตัวอักษร" className="flex items-center gap-2 px-4 pt-3">
      <span className="flex-1 text-[15px] text-[#51647A]">
        ขนาดตัวอักษร: <strong aria-live="polite" className="font-semibold text-[#10243A]">{textSize.name}</strong>
      </span>
      <button type="button" aria-label="ลดขนาดตัวอักษร" disabled={textSize.isMin} onClick={() => textSize.change(-1)} className={button}>
        ก−
      </button>
      <button type="button" aria-label="เพิ่มขนาดตัวอักษร" disabled={textSize.isMax} onClick={() => textSize.change(1)} className={`${button} text-[22px]`}>
        ก+
      </button>
    </div>
  );
}

function MenuButton({ icon: Icon, label, onClick, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[56px] px-4 flex items-center gap-3 text-left border-b border-[#DCE4EC] last:border-b-0"
    >
      <Icon className="w-6 h-6 shrink-0 text-[#0B5CAD]" aria-hidden="true" />
      <span className="flex-1">{label}</span>
      {badge > 0 && <span className="px-2 rounded-full bg-[#FFF1DC] text-[#9A4A00] font-semibold">{badge}</span>}
      <ChevronRight className="w-5 h-5 shrink-0 text-[#51647A]" aria-hidden="true" />
    </button>
  );
}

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
  pendingUsersCount = 0,
  onOpenDataManager,
  onOpenDeleteData,
  onOpenUploadModal,
  activeTab: controlledMobileTab,
  onChangeTab,
  onCopyLink,
  linkCopied = false,
  onSync,
  isSyncing = false,
  dashboardPage,
  branches = [],
  selectedBranch = 'all',
  onSelectBranch,
}) {
  const [internalMobileTab, setInternalMobileTab] = useState('summary'); // one of VALID_MOBILE_TABS
  const [expandedGroup, setExpandedGroup] = useState('g1');

  const isSupervisor = isManagementRole(currentUser);
  const rawMobileTab = controlledMobileTab ?? internalMobileTab;
  const canOpen = (tab) => isSupervisor || RESTRICTED_MOBILE_TABS.includes(tab);
  const mobileTab = canOpen(rawMobileTab) ? rawMobileTab : 'summary';
  const setMobileTab = (nextTab) => {
    if (!canOpen(nextTab)) return;
    if (typeof onChangeTab === 'function') {
      onChangeTab(nextTab);
    } else {
      setInternalMobileTab(nextTab);
    }
  };
  const textSize = useTextSize();
  const recentMonths = useRecentMonths(allMonths, selectedMonthKey, currentUser);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [mobileTab]);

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

  const { general, groups } = vehicle;
  const isVehiclePage = RESTRICTED_MOBILE_TABS.includes(mobileTab);
  // The detailed desktop reports have their own dense layout, so the reading size does not apply to them
  const isReportPage = mobileTab === 'audit';
  const isDashboardPage = DASHBOARD_PAGES.includes(mobileTab);

  const groupList = [
    { key: 'g1', group: groups.group1, title: '1. งานจัดส่ง', score: groups.group1.score },
    { key: 'g2', group: groups.group2, title: '2. งานบริการ', score: groups.group2.score },
    { key: 'g3', group: groups.group3, title: '3. งานเอกสารและคูปอง', score: groups.group3.score },
    { key: 'g4', group: groups.group4, title: '4. ภาพลักษณ์และความปลอดภัย', score: groups.group4.score },
  ];

  const navItems = isSupervisor
    ? [
        { key: 'executive', label: 'ภาพรวม', icon: Home, active: mobileTab === 'executive' },
        { key: 'exec_branches', label: 'สาขา', icon: BarChart3, active: mobileTab === 'exec_branches' },
        { key: 'summary', label: 'รายคัน', icon: Truck, active: isVehiclePage },
        { key: 'more', label: 'เพิ่มเติม', icon: Menu, active: mobileTab === 'more' || isReportPage || isDashboardPage, badge: pendingUsersCount > 0 },
      ]
    : VEHICLE_TABS.map((t) => ({ ...t, active: t.key === mobileTab }));

  const accountButtons = (
    <div className={`${CARD} overflow-hidden`}>
      {onCopyLink && (
        <MenuButton
          icon={linkCopied ? Check : Link2}
          label={linkCopied ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกลิงก์หน้านี้'}
          onClick={onCopyLink}
        />
      )}
      <MenuButton icon={LogOut} label="ออกจากระบบ" onClick={onLogout} />
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#10243A] pb-28">
      <header className="sticky top-0 z-40 bg-[#F4F7FA] border-b border-[#DCE4EC] px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl leading-snug font-semibold break-words">
            {isVehiclePage ? general.fullName : PAGE_TITLES[mobileTab]}
          </h1>
          <div className="text-[15px] text-[#51647A]">
            {isVehiclePage
              ? `รถ ${general.carCode}${general.branch ? ` · สาขา${general.branch}` : ''}`
              : `${currentUser?.name || ''}`}
          </div>
        </div>
        <div className={`relative shrink-0 ${isDashboardPage ? 'hidden' : ''}`}>
          <select
            aria-label="เลือกเดือน"
            value={selectedMonthKey}
            onChange={(e) => onSelectMonth(e.target.value)}
            className="min-h-[48px] pl-3.5 pr-9 rounded-[14px] border border-[#DCE4EC] bg-white font-medium appearance-none"
          >
            {allMonths.map((m) => (
              <option key={m.key} value={m.key}>
                {describeMonth(m.key).label}
              </option>
            ))}
          </select>
          <ChevronDown className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
        </div>
      </header>

      {!isReportPage && <TextSizeControl textSize={textSize} />}

      <main className="p-4 text-base" style={isReportPage ? undefined : { zoom: textSize.zoom }}>
        {isVehiclePage && (isSupervisor || allVehicles.length > 1) && (
          <div className="mb-4 space-y-3">
            <label className="block">
              <span className="text-[15px] text-[#51647A]">{isSupervisor ? 'เลือกรถ' : 'รถของฉัน'}</span>
              <select
                value={vehicle.id}
                onChange={(e) => {
                  const found = allVehicles.find((v) => v.id === e.target.value);
                  if (found) onSelectVehicle(found);
                }}
                className="w-full min-h-[48px] px-3 rounded-[14px] border border-[#DCE4EC] bg-white font-medium truncate"
              >
                {allVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.general.branch ? `[${v.general.branch}] ` : ''}
                    {v.general.carCode} - {v.general.fullName}
                    {v.general.groupNumber ? ` (กลุ่ม ${v.general.groupNumber})` : ''}
                  </option>
                ))}
              </select>
            </label>
            {isSupervisor && (
              <div className="grid grid-cols-3 gap-2">
                {VEHICLE_TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={t.key === mobileTab}
                    onClick={() => setMobileTab(t.key)}
                    className={`min-h-[48px] rounded-[14px] border font-medium ${
                      t.key === mobileTab ? 'bg-[#0B5CAD] border-[#0B5CAD] text-white' : 'bg-white border-[#DCE4EC]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {mobileTab === 'summary' && (
          <div className="space-y-5">
            <DriverReward vehicle={vehicle} recentMonths={recentMonths} onShowFixes={() => setMobileTab('defects')} />
            <button
              type="button"
              onClick={() => onPrint(vehicle)}
              className="w-full min-h-[52px] rounded-[14px] bg-[#10243A] text-white font-semibold flex items-center justify-center gap-2"
            >
              <Printer className="w-5 h-5" aria-hidden="true" />
              พิมพ์สลิปผลงาน (PDF)
            </button>
            {!isSupervisor && accountButtons}
          </div>
        )}

        {mobileTab === 'defects' && <DriverFixes vehicle={vehicle} />}

        {mobileTab === 'all_items' && (
          <div className="space-y-3">
            <h2 className="text-lg font-semibold">เกณฑ์ทุกข้อ (1.1 ถึง 4.7)</h2>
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
                      <h4 className="font-bold text-base text-slate-800">{title}</h4>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`text-sm font-bold px-2 py-0.5 rounded-md ${
                          group.percent >= 85 ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}>
                          {score} คะแนน ({group.percent}%)
                        </span>
                        <span className={`text-sm font-bold ${group.reward < 0 ? 'text-rose-600' : group.reward > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                          • รางวัล {group.reward < 0 ? `-฿${Math.abs(group.reward).toLocaleString()}` : `฿${group.reward.toLocaleString()}`}
                        </span>
                      </div>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Items list */}
                  {isExpanded && (
                    <div className="divide-y divide-slate-100 p-2">
                      {group.items.map((item, idx) => (
                        <div key={idx} className="p-3 text-base flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-800">{item.code}</span>
                              <span className="font-medium text-slate-800">{item.name}</span>
                            </div>
                            <div className="text-sm text-slate-500 mt-0.5">
                              เกณฑ์: {item.target} • ผลงาน: <strong className="text-slate-700">{item.result}</strong>
                              {item.percent !== null && item.percent !== undefined ? ` (${item.percent}%)` : ''}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {renderMobileScoreBadge(item)}
                            {item.reward !== undefined && (
                              <div className={`text-sm font-bold mt-1 ${item.reward < 0 ? 'text-rose-600' : item.reward > 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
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

        {mobileTab === 'executive' && (
          <Suspense fallback={LOADING}>
            <ExecutiveOverview
              vehicles={currentMonthData?.vehicles}
              recentMonths={recentMonths}
              branches={branches}
              selectedBranch={selectedBranch}
              onSelectBranch={onSelectBranch}
              onShowBranches={() => setMobileTab('exec_branches')}
            />
          </Suspense>
        )}

        {mobileTab === 'exec_branches' && (
          <Suspense fallback={LOADING}>
            <ExecutiveBranches vehicles={currentMonthData?.vehicles} recentMonths={recentMonths} />
          </Suspense>
        )}

        {mobileTab === 'more' && (
          <div className="space-y-5">
            <div className={`${CARD} overflow-hidden`}>
              {canAccessTab(currentUser, 'compare') && (
                <MenuButton icon={ArrowUpDown} label="เปรียบเทียบ 2 เดือน" onClick={() => setMobileTab('compare')} />
              )}
              {canAccessTab(currentUser, 'excellence_annual') && (
                <MenuButton icon={Trophy} label="ยอดเยี่ยมประจำปี" onClick={() => setMobileTab('excellence')} />
              )}
              {canAccessTab(currentUser, 'complaints') && (
                <MenuButton icon={MessageSquareWarning} label="ข้อร้องเรียน" onClick={() => setMobileTab('complaints')} />
              )}
              {canAccessTab(currentUser, 'audit') && (
                <MenuButton icon={ClipboardCheck} label="ตรวจบันทึกข้อมูล" onClick={() => setMobileTab('audit')} />
              )}
              {canAccessTab(currentUser, 'auto_pull') && (
                <MenuButton icon={DownloadCloud} label="ดึงข้อมูลอัตโนมัติ" onClick={() => setMobileTab('auto_pull')} />
              )}
              {canAccessTab(currentUser, 'login_log') && (
                <MenuButton icon={History} label="ประวัติการเข้าใช้งาน" onClick={() => setMobileTab('login_log')} />
              )}
              {onSync && (
                <MenuButton icon={RotateCw} label={isSyncing ? 'กำลังซิงค์ข้อมูล' : 'ซิงค์จาก Google Sheet'} onClick={() => !isSyncing && onSync()} />
              )}
              {onOpenUploadModal && <MenuButton icon={Upload} label="เพิ่มเดือน" onClick={onOpenUploadModal} />}
              {onOpenDataManager && <MenuButton icon={Database} label="จัดการข้อมูลและสาขา" onClick={onOpenDataManager} />}
              {canAccessTab(currentUser, 'settings') && (
                <MenuButton icon={Settings} label="ตั้งค่าระบบ" onClick={() => setMobileTab('settings')} badge={pendingUsersCount} />
              )}
              {onOpenDeleteData && <MenuButton icon={Trash2} label="ลบข้อมูล (เดือน / สาขา)" onClick={onOpenDeleteData} />}
            </div>
            {accountButtons}
          </div>
        )}

        {(isReportPage || isDashboardPage) && (
          <button
            type="button"
            onClick={() => setMobileTab('more')}
            className="min-h-[48px] mb-2 inline-flex items-center gap-2 font-semibold text-[#0B5CAD]"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            กลับ
          </button>
        )}

        {isDashboardPage && dashboardPage}

        {mobileTab === 'audit' && currentMonthData && (
          <Suspense fallback={LOADING}>
              <BranchSubmissionAuditView
                data={currentMonthData}
                allMonthsList={allMonths}
                selectedMonthKey={selectedMonthKey}
                onSelectMonth={onSelectMonth}
                currentUser={currentUser}
                onOpenUploadModal={onOpenUploadModal}
              />
          </Suspense>
        )}
      </main>

      <nav
        aria-label="เมนูหลัก"
        className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#DCE4EC] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-flow-col auto-cols-fr"
      >
        {navItems.map(({ key, label, icon: Icon, active, badge }) => (
          <button
            key={key}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setMobileTab(key)}
            className={`relative min-h-[56px] rounded-[14px] flex flex-col items-center justify-center gap-1 text-sm ${
              active ? 'bg-[#E8F1FB] text-[#0B5CAD] font-semibold' : 'text-[#51647A]'
            }`}
          >
            <Icon className="w-6 h-6" aria-hidden="true" />
            {label}
            {badge && <span className="absolute top-2 right-1/4 w-2.5 h-2.5 rounded-full bg-[#D9822B]" aria-label="มีรายการรออนุมัติ" />}
          </button>
        ))}
      </nav>
    </div>
  );
}

function renderMobileScoreBadge(item) {
  const { score, fullScore, status, isGroupSummary } = item;

  if (score < 0) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold bg-rose-100 text-rose-700 border border-rose-200">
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
      <span className={`inline-block px-2 py-0.5 rounded-md text-sm font-bold ${badgeClass}`}>
        {score}
      </span>
    );
  }

  if (fullScore > 0) {
    if (score >= fullScore) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          {score}
        </span>
      );
    }
    if (score > 0) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold bg-amber-100 text-amber-800 border border-amber-200">
          {score}
        </span>
      );
    }
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold bg-rose-100 text-rose-700 border border-rose-200">
        {score}
      </span>
    );
  }

  if (score > 0) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
        +{score}
      </span>
    );
  }

  if (status === 'fail') {
    return (
      <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold bg-rose-100 text-rose-700 border border-rose-200">
        {score}
      </span>
    );
  }

  return (
    <span className="inline-block px-2 py-0.5 rounded-md text-sm font-bold text-slate-700 bg-slate-100">
      {score}
    </span>
  );
}
