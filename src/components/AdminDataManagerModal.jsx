import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  Database, 
  FileSpreadsheet, 
  Upload, 
  GitMerge, 
  Calendar, 
  Building2, 
  Check, 
  Trash2, 
  ArrowRight, 
  Layers, 
  Coins, 
  Truck, 
  Sparkles,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Info,
  RotateCw,
  Lock,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Search
} from 'lucide-react';
import { 
  getAllMonths, 
  deleteMonthsBatch,
  deleteBranchesFromMonth,
  deleteBranchesAcrossMonths,
  getMonthBranchBreakdown,
  isPreloadedMonthKey,
  getDeletedMonthKeys,
  restoreDeletedPreloadedMonths,
  getPreloadedBranchSheets,
  setSelectedMonthKey,
  syncMultiBranchMonthFromSheets
} from '../utils/monthStorage';
import { canUserDeleteData, isDeleteAuthorizedEmpId } from '../utils/userManagement';

export default function AdminDataManagerModal({
  isOpen,
  onClose,
  currentMonthKey,
  onSelectMonth,
  onOpenUploadModal,
  currentUser,
  currentMonthData,
  onDataChanged,
  onSyncAllFromLooker,
  onResetToLooker,
  isSyncingLooker,
  lastSyncTime = 0,
  initialTab = 'months'
}) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'months', 'branch_stats', 'delete_data'
  const [notice, setNotice] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Delete permission & state
  const isUserAuthorizedToDelete = canUserDeleteData(currentUser);
  const [unlockedWithCode, setUnlockedWithCode] = useState(false);
  const [deletePasscode, setDeletePasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const canDelete = isUserAuthorizedToDelete || unlockedWithCode;

  // Delete selection state
  const [deleteTargetType, setDeleteTargetType] = useState('month'); // 'month' | 'branch'
  const [selectedMonthsToDelete, setSelectedMonthsToDelete] = useState([]);
  const [branchScope, setBranchScope] = useState('single_month'); // 'single_month' | 'all_months'
  const [branchTargetMonthKey, setBranchTargetMonthKey] = useState(currentMonthKey || '');
  const [selectedBranchesToDelete, setSelectedBranchesToDelete] = useState([]);
  const [branchSearchQuery, setBranchSearchQuery] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 'months');
      setPendingConfirm(null);
      setPasscodeError('');
      setDeletePasscode('');
      setSelectedMonthsToDelete([]);
      setSelectedBranchesToDelete([]);
      setBranchTargetMonthKey(currentMonthKey || '');
    } else {
      setUnlockedWithCode(false);
    }
  }, [isOpen, initialTab, currentMonthKey]);

  // Month list with analyzed stats & branch breakdown
  const monthsList = useMemo(() => {
    const list = getAllMonths();
    return list.map(m => {
      const breakdown = getMonthBranchBreakdown(m.csv);
      return {
        ...m,
        isPreloaded: isPreloadedMonthKey(m.key),
        stats: {
          count: breakdown.count,
          branches: breakdown.branches,
          totalReward: breakdown.totalReward
        },
        branchStats: breakdown.branchStats
      };
    });
  }, [isOpen, notice, currentMonthKey, lastSyncTime, refreshTick]);

  const deletedPreloadedKeys = useMemo(() => {
    return getDeletedMonthKeys();
  }, [isOpen, notice, refreshTick]);

  useEffect(() => {
    if (monthsList.length === 0) {
      setBranchTargetMonthKey('');
      return;
    }
    if (!monthsList.some(m => m.key === branchTargetMonthKey)) {
      const fallback = monthsList.find(m => m.key === currentMonthKey)?.key || monthsList[0].key;
      setBranchTargetMonthKey(fallback);
    }
  }, [monthsList, branchTargetMonthKey, currentMonthKey]);

  const availableBranchesForDelete = useMemo(() => {
    const q = branchSearchQuery.trim().toLowerCase();
    if (branchScope === 'single_month') {
      const targetMonth = monthsList.find(m => m.key === branchTargetMonthKey) || monthsList[0];
      if (!targetMonth) return [];
      return targetMonth.branchStats
        .map(bs => ({
          branch: bs.branch,
          count: bs.count,
          totalReward: bs.totalReward,
          monthsCount: 1,
          monthLabels: [targetMonth.label]
        }))
        .filter(item => !q || item.branch.toLowerCase().includes(q));
    }

    const aggMap = new Map();
    monthsList.forEach(m => {
      m.branchStats.forEach(bs => {
        if (!aggMap.has(bs.branch)) {
          aggMap.set(bs.branch, {
            branch: bs.branch,
            count: 0,
            totalReward: 0,
            monthsCount: 0,
            monthLabels: []
          });
        }
        const entry = aggMap.get(bs.branch);
        entry.count += bs.count;
        entry.totalReward += bs.totalReward;
        entry.monthsCount += 1;
        entry.monthLabels.push(m.label);
      });
    });

    return Array.from(aggMap.values())
      .sort((a, b) => a.branch.localeCompare(b.branch, 'th'))
      .filter(item => !q || item.branch.toLowerCase().includes(q));
  }, [monthsList, branchScope, branchTargetMonthKey, branchSearchQuery]);

  const latestMonthSummary = monthsList[0];
  const oldestMonthKey = monthsList[monthsList.length - 1]?.key || '2569-01';
  const latestMonthKey = latestMonthSummary?.key || '2569-11';
  const formattedLastSync = lastSyncTime ? new Date(lastSyncTime).toLocaleString('th-TH') : '';

  const showNotice = (msg, type = 'success') => {
    setNotice({ msg, type });
    setTimeout(() => setNotice(null), 4500);
  };

  if (!isOpen) return null;

  const busy = isProcessing || isSyncingLooker;

  const handleSyncLookerClick = async () => {
    if (!onSyncAllFromLooker) return;
    setIsProcessing(true);
    try {
      await onSyncAllFromLooker();
      showNotice('ซิงค์ข้อมูลทุกเดือนทุกสาขา (01-2569 – ล่าสุด) เรียบร้อยแล้ว!', 'success');
    } catch (err) {
      showNotice('เกิดข้อผิดพลาดในการซิงค์: ' + err.message, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetLookerClick = async () => {
    if (!onResetToLooker) return;
    if (!window.confirm('ต้องการล้างแคชข้อมูลที่เคยลงไว้ทั้งหมดในเครื่อง และรีเซ็ตเป็นข้อมูลรายเดือนล่าสุด (01-2569 – ล่าสุด) ใช่หรือไม่?')) return;
    setIsProcessing(true);
    try {
      await onResetToLooker();
      showNotice('ล้างแคชข้อมูลเก่าและรีเซ็ตเป็นชุดข้อมูลรายเดือนหลักเรียบร้อยแล้ว', 'info');
    } catch (err) {
      showNotice('เกิดข้อผิดพลาด: ' + err.message, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSyncM11FromSheets = async () => {
    const branchSheets11 = getPreloadedBranchSheets('2569-11');
    if (branchSheets11.length === 0) return;
    setIsProcessing(true);
    try {
      const res = await syncMultiBranchMonthFromSheets('2569-11', branchSheets11, 'พฤศจิกายน 2569');
      if (res.success) {
        setRefreshTick(t => t + 1);
        const partialMsg = res.failedBranches.length > 0 ? ` (ไม่สำเร็จ ${res.failedBranches.length} คลัง)` : '';
        showNotice(
          `ซิงค์สดข้อมูลเดือนพฤศจิกายน 2569 สำเร็จ ${res.syncedBranches.length}/${branchSheets11.length} คลัง (${res.totalVehicles} คัน)${partialMsg}`,
          res.failedBranches.length > 0 ? 'info' : 'success'
        );
        if (onDataChanged) onDataChanged('2569-11');
      } else {
        showNotice('ไม่สามารถซิงค์ข้อมูลเดือน 11 จาก Google Sheets ได้', 'error');
      }
    } catch (err) {
      showNotice('เกิดข้อผิดพลาดในการซิงค์เดือน 11: ' + err.message, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnlockDelete = (e) => {
    e.preventDefault();
    setPasscodeError('');
    if (isDeleteAuthorizedEmpId(deletePasscode)) {
      setUnlockedWithCode(true);
      setDeletePasscode('');
      showNotice('ยืนยันสิทธิ์ลบข้อมูลด้วยรหัส 171938 สำเร็จแล้ว', 'success');
    } else {
      setPasscodeError('รหัสไม่ถูกต้อง — เฉพาะรหัส 171938 เท่านั้นที่มีสิทธิ์ลบข้อมูล');
    }
  };

  const toggleMonthSelection = (mKey) => {
    setSelectedMonthsToDelete(prev =>
      prev.includes(mKey) ? prev.filter(k => k !== mKey) : [...prev, mKey]
    );
  };

  const toggleBranchSelection = (branchName) => {
    setSelectedBranchesToDelete(prev =>
      prev.includes(branchName) ? prev.filter(b => b !== branchName) : [...prev, branchName]
    );
  };

  const requestDeleteSingleMonth = (m) => {
    if (!canDelete) {
      setActiveTab('delete_data');
      showNotice('เฉพาะรหัส 171938 เท่านั้นที่มีสิทธิ์ลบข้อมูล', 'error');
      return;
    }
    setPendingConfirm({
      type: 'months',
      monthKeys: [m.key],
      title: `ยืนยันการลบข้อมูลเดือน "${m.label}"`,
      description: `จะลบข้อมูลทั้งหมดในเดือน ${m.label} (${m.key}) จำนวน ${m.stats.branches.length} สาขา (${m.stats.count} คัน)`
    });
  };

  const requestDeleteSelectedMonths = () => {
    if (!canDelete || selectedMonthsToDelete.length === 0) return;
    const targets = monthsList.filter(m => selectedMonthsToDelete.includes(m.key));
    const totalCars = targets.reduce((sum, m) => sum + m.stats.count, 0);
    setPendingConfirm({
      type: 'months',
      monthKeys: targets.map(m => m.key),
      title: `ยืนยันการลบข้อมูล ${targets.length} เดือน`,
      description: `รายการที่จะลบ: ${targets.map(m => m.label).join(', ')} (รวมทั้งหมด ${totalCars.toLocaleString()} คัน)`
    });
  };

  const requestDeleteSingleBranchInCurrentMonth = (branchName, vehicleCount) => {
    if (!canDelete) {
      setActiveTab('delete_data');
      showNotice('เฉพาะรหัส 171938 เท่านั้นที่มีสิทธิ์ลบข้อมูล', 'error');
      return;
    }
    const targetMonth = monthsList.find(m => m.key === currentMonthKey);
    const willRemoveMonth = targetMonth && targetMonth.branchStats.length <= 1;
    setPendingConfirm({
      type: 'branch_single_month',
      monthKey: currentMonthKey,
      monthLabel: targetMonth?.label || currentMonthKey,
      branches: [branchName],
      title: `ยืนยันการลบข้อมูลสาขา "${branchName}"`,
      description: `จะลบข้อมูลสาขา ${branchName} (${vehicleCount} คัน) ออกจากเดือน ${targetMonth?.label || currentMonthKey}${willRemoveMonth ? ' (และจะลบเดือนนี้ออกด้วยเนื่องจากไม่มีสาขาอื่นเหลือ)' : ''}`
    });
  };

  const requestDeleteSelectedBranches = () => {
    if (!canDelete || selectedBranchesToDelete.length === 0) return;
    if (branchScope === 'single_month') {
      const targetMonth = monthsList.find(m => m.key === branchTargetMonthKey);
      if (!targetMonth) return;
      const targets = availableBranchesForDelete.filter(b => selectedBranchesToDelete.includes(b.branch));
      const totalCars = targets.reduce((sum, b) => sum + b.count, 0);
      const willRemoveMonth = targets.length >= targetMonth.branchStats.length;
      setPendingConfirm({
        type: 'branch_single_month',
        monthKey: targetMonth.key,
        monthLabel: targetMonth.label,
        branches: targets.map(b => b.branch),
        title: `ยืนยันการลบ ${targets.length} สาขา ในเดือน ${targetMonth.label}`,
        description: `สาขาที่จะลบ: ${targets.map(b => `${b.branch} (${b.count} คัน)`).join(', ')} — รวม ${totalCars.toLocaleString()} คัน${willRemoveMonth ? ' (ไม่มีสาขาเหลือในเดือนนี้ ระบบจะลบเดือนนี้ออกด้วย)' : ''}`
      });
    } else {
      const targets = availableBranchesForDelete.filter(b => selectedBranchesToDelete.includes(b.branch));
      const totalCars = targets.reduce((sum, b) => sum + b.count, 0);
      setPendingConfirm({
        type: 'branch_all_months',
        branches: targets.map(b => b.branch),
        title: `ยืนยันการลบ ${targets.length} สาขา จากทุกเดือนในระบบ`,
        description: `จะลบข้อมูลของสาขา: ${targets.map(b => b.branch).join(', ')} ออกจากทุกเดือนที่มีข้อมูลอยู่ (รวม ${totalCars.toLocaleString()} รายการรถ)`
      });
    }
  };

  const executeConfirmedDelete = () => {
    if (!pendingConfirm || !canDelete) return;
    setIsProcessing(true);
    try {
      if (pendingConfirm.type === 'months') {
        const res = deleteMonthsBatch(pendingConfirm.monthKeys);
        if (res.success) {
          setSelectedMonthsToDelete([]);
          setRefreshTick(t => t + 1);
          showNotice(`ลบข้อมูล ${res.deletedCount} เดือนเรียบร้อยแล้ว`, 'info');
          if (onDataChanged) onDataChanged(res.nextMonthKey);
        } else {
          showNotice('ไม่สามารถลบข้อมูลเดือนที่เลือกได้', 'error');
        }
      } else if (pendingConfirm.type === 'branch_single_month') {
        const res = deleteBranchesFromMonth(pendingConfirm.monthKey, pendingConfirm.branches);
        if (res.success) {
          setSelectedBranchesToDelete([]);
          setRefreshTick(t => t + 1);
          const extraMsg = res.monthRemoved ? ' (ลบเดือนออกด้วยเนื่องจากไม่เหลือสาขาในเดือนนี้)' : '';
          showNotice(
            `ลบข้อมูลสาขา ${pendingConfirm.branches.join(', ')} จากเดือน ${pendingConfirm.monthLabel} จำนวน ${res.removedVehicles} คัน เรียบร้อยแล้ว${extraMsg}`,
            'info'
          );
          if (onDataChanged) onDataChanged(res.nextMonthKey);
        } else {
          showNotice('ไม่พบข้อมูลสาขาที่ต้องการลบในเดือนนี้', 'error');
        }
      } else if (pendingConfirm.type === 'branch_all_months') {
        const res = deleteBranchesAcrossMonths(pendingConfirm.branches);
        if (res.success) {
          setSelectedBranchesToDelete([]);
          setRefreshTick(t => t + 1);
          const extraMsg = res.removedMonthsCount > 0 ? ` และลบออก ${res.removedMonthsCount} เดือนที่ไม่เหลือข้อมูล` : '';
          showNotice(
            `ลบข้อมูลสาขา ${pendingConfirm.branches.join(', ')} ออกจาก ${res.affectedMonthsCount} เดือน (รวม ${res.removedVehiclesCount} คัน)${extraMsg} เรียบร้อยแล้ว`,
            'info'
          );
          if (onDataChanged) onDataChanged(res.nextMonthKey);
        } else {
          showNotice('ไม่สามารถลบข้อมูลสาขาได้', 'error');
        }
      } else if (pendingConfirm.type === 'restore_preloaded') {
        const res = restoreDeletedPreloadedMonths();
        if (res.success) {
          setRefreshTick(t => t + 1);
          showNotice(`กู้คืนข้อมูลเดือนตั้งต้นของระบบ ${res.restoredCount} เดือนเรียบร้อยแล้ว`, 'success');
          if (onDataChanged) onDataChanged(res.nextMonthKey);
        }
      }
    } catch (err) {
      showNotice('เกิดข้อผิดพลาดในการลบข้อมูล: ' + err.message, 'error');
    } finally {
      setIsProcessing(false);
      setPendingConfirm(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200 no-print">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 max-h-[92vh] flex flex-col">
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3.5">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-lg sm:text-xl text-white">การจัดการข้อมูลและสาขา (Data Management)</h2>
                <span className="px-2 py-0.5 rounded-full bg-sky-500/30 text-sky-300 font-bold text-[10px]">
                  แอดมิน
                </span>
                {canDelete && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/30 text-rose-200 font-bold text-[10px] border border-rose-400/30">
                    สิทธิ์ลบข้อมูล: 171938
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                จัดการฐานข้อมูลจากแผ่นงานรายเดือน {oldestMonthKey} – {latestMonthKey} (รองรับการลบตามเดือน/สาขาโดยรหัส 171938)
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Action Notice */}
        {notice && (
          <div className={`px-6 py-2.5 text-xs font-semibold flex items-center gap-2 ${
            notice.type === 'error' ? 'bg-rose-50 text-rose-800 border-b border-rose-200' :
            notice.type === 'info' ? 'bg-slate-100 text-slate-800 border-b border-slate-200' :
            'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
          }`}>
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice.msg}</span>
          </div>
        )}

        {/* Top Summary Banner */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-4">
            <div>
              <span className="text-slate-400 block text-[11px]">เดือนในระบบ</span>
              <strong className="text-slate-800 font-extrabold text-sm">{monthsList.length} เดือน</strong>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <span className="text-slate-400 block text-[11px]">เดือนปัจจุบัน</span>
              <strong className="text-sky-700 font-extrabold text-sm">{currentMonthKey}</strong>
            </div>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <span className="text-slate-400 block text-[11px]">สาขาในเดือนปัจจุบัน</span>
              {(() => {
                const branches = currentMonthData?.vehicles
                  ? Array.from(new Set(currentMonthData.vehicles.map(v => v.general.branch).filter(Boolean)))
                  : [];
                const display = branches.length > 3
                  ? `ครบ ${branches.length} สาขา`
                  : (branches.join(', ') || '-');
                return (
                  <strong title={branches.join(', ')} className="text-slate-800 font-extrabold text-sm">
                    {display}
                  </strong>
                );
              })()}
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                onClose();
                onOpenUploadModal();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>+ นำเข้าไฟล์ / Google Sheet</span>
            </button>
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="flex items-center border-b border-slate-200 px-6 bg-white gap-2 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('months')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'months'
                ? 'border-sky-500 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>รายการเดือนในระบบ ({monthsList.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('branch_stats')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'branch_stats'
                ? 'border-sky-500 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>ภาพรวมและสถิติสาขา</span>
          </button>

          <button
            onClick={() => setActiveTab('delete_data')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'delete_data'
                ? 'border-rose-500 text-rose-700 bg-rose-50/40'
                : 'border-transparent text-slate-500 hover:text-rose-700'
            }`}
          >
            <Trash2 className={`w-4 h-4 ${activeTab === 'delete_data' ? 'text-rose-600' : 'text-rose-400'}`} />
            <span>ลบข้อมูล (เดือน / สาขา)</span>
            {!canDelete && <Lock className="w-3 h-3 text-slate-400" />}
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          
          {/* TAB 1: ALL MONTHS LIST */}
          {activeTab === 'months' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>คลิก "เลือกดูเดือนนี้" เพื่อสลับข้อมูล หรือกดซิงค์เพื่อดึงข้อมูลทุกเดือนทุกสาขาล่าสุด</span>
                <span className="font-semibold text-slate-700">ทั้งหมด {monthsList.length} เดือน</span>
              </div>

              {/* Master Sheets (01-2569 .. 12-2569+) Auto & Manual Live Sync Banner */}
              <div className="bg-gradient-to-r from-sky-600 via-indigo-600 to-sky-700 text-white rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <h4 className="font-bold text-sm">ซิงค์ข้อมูลทุกเดือนทุกสาขาจาก Google Sheet อัตโนมัติ</h4>
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold">
                      อัปเดตอัตโนมัติ • {monthsList.length} เดือน • 18 สาขา
                    </span>
                  </div>
                  <p className="text-xs text-sky-100 leading-relaxed">
                    ระบบจะตรวจดึงแผ่นงานรายเดือนใหม่ (เช่น <strong>10-2569 – 12-2569</strong> และเดือนถัดไป) จาก Google Sheet ให้อัตโนมัติทุกครั้งที่เปิดหน้าเว็บ พร้อมรายละเอียดครบทุกข้อย่อย 1.1–4.7, 5.1–5.2
                    {latestMonthSummary ? ` (ล่าสุด ${latestMonthSummary.label}: ${latestMonthSummary.stats.count.toLocaleString()} คัน, รางวัลรวม ฿${latestMonthSummary.stats.totalReward.toLocaleString()})` : ''}
                  </p>
                  {formattedLastSync && (
                    <p className="text-[11px] text-sky-200 font-medium">
                      ตรวจอัปเดตจาก Google Sheet ล่าสุดเมื่อ: {formattedLastSync}
                    </p>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <button
                    onClick={handleSyncM11FromSheets}
                    disabled={busy}
                    title="ดึงข้อมูลล่าสุดจาก Google Sheets ทั้ง 18 คลังของเดือน 11 (2569-11)"
                    className="px-3.5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>ซิงค์สดเดือน 11 (18 คลัง)</span>
                  </button>
                  <button
                    onClick={handleSyncLookerClick}
                    disabled={busy}
                    className="px-4 py-2.5 bg-white text-sky-800 hover:bg-sky-50 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCw className={`w-4 h-4 text-sky-600 ${busy ? 'animate-spin' : ''}`} />
                    <span>{busy ? 'กำลังซิงค์...' : 'ซิงค์ทุกเดือนล่าสุด'}</span>
                  </button>
                  <button
                    onClick={handleResetLookerClick}
                    disabled={busy}
                    title="ล้างข้อมูลแคชที่เคยบันทึกค้างและรีเซ็ตเป็นชุดข้อมูลรายเดือนหลัก"
                    className="px-3 py-2.5 bg-white/15 hover:bg-white/25 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ล้างแคชรีเซ็ต</span>
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 bg-white">
                {monthsList.map((m) => {
                  const isCurrent = m.key === currentMonthKey;
                  const branches = m.stats.branches.length > 0 ? m.stats.branches : ['รามอินทรา'];

                  return (
                    <div 
                      key={m.key} 
                      className={`p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCurrent ? 'bg-sky-50/50' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <strong className="text-sm font-bold text-slate-900">{m.label}</strong>
                          <span className="text-xs text-slate-400 font-mono">({m.key})</span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-sky-500 text-white font-bold text-[10px]">
                              ใช้งานอยู่
                            </span>
                          )}
                        </div>

                        {/* Branch Pills */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] text-slate-400">สาขา:</span>
                          {branches.map(b => (
                            <span 
                              key={b} 
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-bold text-[11px] text-sky-800 shadow-2xs"
                            >
                              {b}
                            </span>
                          ))}
                          <span className="text-slate-300">•</span>
                          <span className="text-xs text-slate-600 font-semibold">{m.stats.count} คัน</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-xs text-emerald-700 font-bold">฿{m.stats.totalReward.toLocaleString()}</span>
                        </div>

                        {m.note && (
                          <p className="text-[11px] text-slate-400 italic">
                            หมายเหตุ: {m.note}
                          </p>
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center space-x-2 shrink-0">
                        {!isCurrent ? (
                          <button
                            onClick={() => {
                              setSelectedMonthKey(m.key);
                              onSelectMonth(m.key);
                              showNotice(`สลับมาดูข้อมูลเดือน ${m.label} เรียบร้อยแล้ว`, 'success');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                          >
                            เลือกดูเดือนนี้
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 text-xs font-bold text-sky-600 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>เปิดดูอยู่</span>
                          </span>
                        )}

                        <button
                          onClick={() => {
                            onClose();
                            onOpenUploadModal();
                          }}
                          title="อัปโหลดสาขาอื่นเพิ่มเข้าไปในเดือนนี้"
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 hover:border-sky-300 hover:bg-sky-50 text-slate-600 hover:text-sky-700 text-xs font-semibold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <GitMerge className="w-3 h-3 text-sky-500" />
                          <span className="hidden sm:inline">+ รวมสาขา</span>
                        </button>

                        {/* Delete month (authorized ID 171938) */}
                        {canDelete && (
                          <button
                            onClick={() => requestDeleteSingleMonth(m)}
                            title="ลบข้อมูลเดือนนี้ (สิทธิ์รหัส 171938)"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: BRANCH STATS & BREAKDOWN */}
          {activeTab === 'branch_stats' && (
            <div className="space-y-4">
              <div className="text-xs text-slate-600">
                สถิติแยกตามสาขาในเดือนที่เปิดดูอยู่ (<strong>{currentMonthKey}</strong>):
              </div>

              {currentMonthData?.vehicles ? (
                (() => {
                  const branchMap = {};
                  currentMonthData.vehicles.forEach(v => {
                    const b = v.general.branch || 'ไม่ระบุ';
                    if (!branchMap[b]) {
                      branchMap[b] = {
                        branch: b,
                        vehicles: [],
                        totalReward: 0,
                        qualifiedCount: 0,
                        withRewardCount: 0
                      };
                    }
                    branchMap[b].vehicles.push(v);
                    branchMap[b].totalReward += v.totals.totalReward;
                    if (v.general.qualified) branchMap[b].qualifiedCount++;
                    if (v.totals.totalReward > 0) branchMap[b].withRewardCount++;
                  });

                  const branchesList = Object.values(branchMap);

                  return (
                    <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-4">สาขา</th>
                            <th className="py-2.5 px-4 text-center">จำนวนรถ</th>
                            <th className="py-2.5 px-4 text-center">ผ่านเกณฑ์</th>
                            <th className="py-2.5 px-4 text-center">ได้รับรางวัล</th>
                            <th className="py-2.5 px-4 text-right">ยอดเงินรางวัลรวม</th>
                            <th className="py-2.5 px-4 text-right">เฉลี่ยต่อคัน</th>
                            {canDelete && <th className="py-2.5 px-4 text-center">จัดการ</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {branchesList.map(item => {
                            const avg = item.vehicles.length > 0 
                              ? Math.round(item.totalReward / item.vehicles.length) 
                              : 0;

                            return (
                              <tr key={item.branch} className="hover:bg-slate-50/50">
                                <td className="py-3 px-4">
                                  <div className="flex items-center space-x-2">
                                    <Building2 className="w-4 h-4 text-sky-600" />
                                    <strong className="text-slate-900 font-bold text-sm">
                                      สาขา {item.branch}
                                    </strong>
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-center font-bold text-slate-800">
                                  {item.vehicles.length} คัน
                                </td>
                                <td className="py-3 px-4 text-center text-slate-600">
                                  {item.qualifiedCount} / {item.vehicles.length}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                                    {item.withRewardCount} คัน
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right font-extrabold text-emerald-700 text-sm">
                                  ฿{item.totalReward.toLocaleString()}
                                </td>
                                <td className="py-3 px-4 text-right font-semibold text-slate-700">
                                  ฿{avg.toLocaleString()}
                                </td>
                                {canDelete && (
                                  <td className="py-3 px-4 text-center">
                                    <button
                                      onClick={() => requestDeleteSingleBranchInCurrentMonth(item.branch, item.vehicles.length)}
                                      title={`ลบข้อมูลสาขา ${item.branch} ในเดือนนี้`}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()
              ) : (
                <div className="text-center py-8 text-slate-400 text-xs">
                  ไม่มีข้อมูลในเดือนนี้
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DELETE DATA BY MONTH OR BRANCH (AUTHORIZED 171938) */}
          {activeTab === 'delete_data' && (
            <div className="space-y-4">
              {!canDelete ? (
                <div className="max-w-md mx-auto my-4 bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                    <Lock className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-bold text-base text-slate-900">
                      จำกัดสิทธิ์การลบข้อมูลเฉพาะรหัส 171938
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      บัญชีปัจจุบัน ({currentUser?.empId || '-'} • {currentUser?.name || 'ผู้ใช้งาน'}) ยังไม่มีสิทธิ์ลบข้อมูลรายเดือนหรือรายสาขา กรุณากรอกรหัสสิทธิ์ <strong>171938</strong> เพื่อปลดล็อก หรือเข้าสู่ระบบด้วยรหัสพนักงาน 171938
                    </p>
                  </div>

                  {passcodeError && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-1.5 text-left">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                      <span>{passcodeError}</span>
                    </div>
                  )}

                  <form onSubmit={handleUnlockDelete} className="space-y-3 text-left">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        รหัสพนักงานที่มีสิทธิ์ลบข้อมูล
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        placeholder="กรอกรหัส 171938"
                        value={deletePasscode}
                        onChange={(e) => {
                          setDeletePasscode(e.target.value);
                          setPasscodeError('');
                        }}
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 font-mono tracking-widest"
                        autoFocus
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>ยืนยันสิทธิ์ลบข้อมูล</span>
                    </button>
                  </form>
                </div>
              ) : (
                <>
                  {/* Authorized Identity Banner */}
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 text-emerald-900">
                      <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <strong className="block text-emerald-950">
                          เปิดสิทธิ์ลบข้อมูลแล้ว (รหัส 171938)
                        </strong>
                        <span className="text-[11px] text-emerald-700">
                          {isUserAuthorizedToDelete
                            ? `ผู้ใช้งาน: ${currentUser?.name || 'นาย วุฒิชัย จีปน'} (รหัส ${currentUser?.empId})`
                            : 'ปลดล็อกสิทธิ์การลบข้อมูลชั่วคราวสำหรับเซสชันนี้'}
                        </span>
                      </div>
                    </div>

                    {deletedPreloadedKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPendingConfirm({
                          type: 'restore_preloaded',
                          title: 'กู้คืนข้อมูลเดือนตั้งต้นของระบบ',
                          description: `ต้องการกู้คืนข้อมูลเดือนตั้งต้นที่เคยลบไปทั้งหมด ${deletedPreloadedKeys.length} เดือน (${deletedPreloadedKeys.join(', ')}) กลับมาใช่หรือไม่?`
                        })}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>กู้คืนเดือนตั้งต้น ({deletedPreloadedKeys.length})</span>
                      </button>
                    )}
                  </div>

                  {/* Mode Selector: Month vs Branch */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTargetType('month');
                        setPendingConfirm(null);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                        deleteTargetType === 'month'
                          ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        deleteTargetType === 'month' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-500'
                      }`}>
                        <Calendar className="w-5 h-5" />
                      </div>
                      <div>
                        <strong className="block text-xs sm:text-sm font-bold text-slate-900">
                          ลบข้อมูลตาม "เดือน"
                        </strong>
                        <span className="text-[11px] text-slate-500">
                          เลือกเดือนที่ต้องการลบทั้งเดือนออกจากระบบ
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTargetType('branch');
                        setPendingConfirm(null);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                        deleteTargetType === 'branch'
                          ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        deleteTargetType === 'branch' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-500'
                      }`}>
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <strong className="block text-xs sm:text-sm font-bold text-slate-900">
                          ลบข้อมูลตาม "สาขา"
                        </strong>
                        <span className="text-[11px] text-slate-500">
                          เลือกลบเฉพาะสาขาในเดือนเดียว หรือลบจากทุกเดือน
                        </span>
                      </div>
                    </button>
                  </div>

                  {/* DELETE BY MONTH */}
                  {deleteTargetType === 'month' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-700">
                          เลือกเดือนที่ต้องการลบ ({monthsList.length} เดือนในระบบ)
                        </span>
                        {monthsList.length > 0 && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedMonthsToDelete(monthsList.map(m => m.key))}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                            >
                              เลือกทั้งหมด
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedMonthsToDelete([])}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold cursor-pointer"
                            >
                              ล้างการเลือก
                            </button>
                          </div>
                        )}
                      </div>

                      {monthsList.length === 0 ? (
                        <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-400">
                          ไม่มีข้อมูลเดือนหลงเหลือในระบบ
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 bg-white max-h-64 overflow-y-auto">
                          {monthsList.map(m => {
                            const checked = selectedMonthsToDelete.includes(m.key);
                            return (
                              <label
                                key={m.key}
                                className={`p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                  checked ? 'bg-rose-50/60' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleMonthSelection(m.key)}
                                    className="w-4 h-4 rounded text-rose-600 border-slate-300 focus:ring-rose-500 cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <strong className="text-xs sm:text-sm font-bold text-slate-900">
                                        {m.label}
                                      </strong>
                                      <span className="text-[11px] font-mono text-slate-400">({m.key})</span>
                                      {m.key === currentMonthKey && (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 font-bold text-[10px]">
                                          เปิดดูอยู่
                                        </span>
                                      )}
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                        m.isPreloaded ? 'bg-slate-100 text-slate-600' : 'bg-indigo-50 text-indigo-700'
                                      }`}>
                                        {m.isPreloaded ? 'ตั้งต้นระบบ' : 'อัปโหลด/แก้ไข'}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {m.stats.branches.length} สาขา • {m.stats.count.toLocaleString()} คัน • ฿{m.stats.totalReward.toLocaleString()}
                                    </div>
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-600">
                          เลือกแล้ว <strong className="text-rose-700">{selectedMonthsToDelete.length}</strong> เดือน
                          {selectedMonthsToDelete.length > 0 && (
                            <> ({monthsList.filter(m => selectedMonthsToDelete.includes(m.key)).reduce((s, m) => s + m.stats.count, 0).toLocaleString()} คัน)</>
                          )}
                        </span>
                        <button
                          type="button"
                          disabled={selectedMonthsToDelete.length === 0 || isProcessing}
                          onClick={requestDeleteSelectedMonths}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบข้อมูลเดือนที่เลือก</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* DELETE BY BRANCH */}
                  {deleteTargetType === 'branch' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-700">ขอบเขตการลบ:</span>
                          <button
                            type="button"
                            onClick={() => {
                              setBranchScope('single_month');
                              setSelectedBranchesToDelete([]);
                            }}
                            className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                              branchScope === 'single_month'
                                ? 'bg-slate-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            เฉพาะเดือนที่เลือก
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBranchScope('all_months');
                              setSelectedBranchesToDelete([]);
                            }}
                            className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                              branchScope === 'all_months'
                                ? 'bg-slate-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ลบสาขาจากทุกเดือน
                          </button>
                        </div>

                        {branchScope === 'single_month' && monthsList.length > 0 && (
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500 font-semibold">เดือน:</span>
                            <select
                              value={branchTargetMonthKey}
                              onChange={(e) => {
                                setBranchTargetMonthKey(e.target.value);
                                setSelectedBranchesToDelete([]);
                              }}
                              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 font-bold text-xs focus:outline-hidden focus:border-rose-500"
                            >
                              {monthsList.map(m => (
                                <option key={m.key} value={m.key}>
                                  {m.label} ({m.stats.branches.length} สาขา)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="ค้นหาชื่อสาขา..."
                            value={branchSearchQuery}
                            onChange={(e) => setBranchSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:border-rose-400"
                          />
                        </div>
                        {availableBranchesForDelete.length > 0 && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedBranchesToDelete(availableBranchesForDelete.map(b => b.branch))}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                            >
                              เลือกทั้งหมด
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedBranchesToDelete([])}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold cursor-pointer"
                            >
                              ล้างการเลือก
                            </button>
                          </div>
                        )}
                      </div>

                      {availableBranchesForDelete.length === 0 ? (
                        <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-400">
                          ไม่พบข้อมูลสาขาตามเงื่อนไขที่เลือก
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                          {availableBranchesForDelete.map(item => {
                            const checked = selectedBranchesToDelete.includes(item.branch);
                            return (
                              <label
                                key={item.branch}
                                className={`p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-all ${
                                  checked
                                    ? 'border-rose-400 bg-rose-50/70'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleBranchSelection(item.branch)}
                                    className="w-4 h-4 rounded text-rose-600 border-slate-300 focus:ring-rose-500 cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <strong className="block text-xs font-bold text-slate-900 truncate">
                                      สาขา {item.branch}
                                    </strong>
                                    <span className="text-[11px] text-slate-500">
                                      {item.count.toLocaleString()} คัน
                                      {branchScope === 'all_months' ? ` • พบใน ${item.monthsCount} เดือน` : ''}
                                      {' • '}฿{item.totalReward.toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-600">
                          เลือกแล้ว <strong className="text-rose-700">{selectedBranchesToDelete.length}</strong> สาขา
                          {selectedBranchesToDelete.length > 0 && (
                            <> ({availableBranchesForDelete.filter(b => selectedBranchesToDelete.includes(b.branch)).reduce((s, b) => s + b.count, 0).toLocaleString()} คัน)</>
                          )}
                        </span>
                        <button
                          type="button"
                          disabled={selectedBranchesToDelete.length === 0 || isProcessing}
                          onClick={requestDeleteSelectedBranches}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบข้อมูลสาขาที่เลือก</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 flex items-center gap-1.5">
            <Info className="w-4 h-4 text-slate-400" />
            <span>การรวมข้อมูลสาขาจะไม่ลบสาขาที่มีอยู่เดิม และจัดเก็บไว้ในเครื่องอย่างปลอดภัย</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>

      </div>

      {/* In-Modal Confirmation Prompt */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                pendingConfirm.type === 'restore_preloaded'
                  ? 'bg-emerald-100 text-emerald-600'
                  : 'bg-rose-100 text-rose-600'
              }`}>
                {pendingConfirm.type === 'restore_preloaded'
                  ? <RotateCcw className="w-5 h-5" />
                  : <AlertTriangle className="w-5 h-5" />
                }
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={executeConfirmedDelete}
                className={`px-4 py-2 rounded-xl font-bold text-xs text-white transition-colors cursor-pointer flex items-center gap-1.5 ${
                  pendingConfirm.type === 'restore_preloaded'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {pendingConfirm.type === 'restore_preloaded'
                  ? <RotateCcw className="w-3.5 h-3.5" />
                  : <Trash2 className="w-3.5 h-3.5" />
                }
                <span>{isProcessing ? 'กำลังดำเนินการ...' : 'ยืนยันดำเนินการ'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
