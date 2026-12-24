import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getAccessLabel, isManagementRole } from '../utils/authHelpers';

export const MAIN_TABS = [
  { key: 'overview', label: 'ภาพรวม' },
  { key: 'compare', label: 'เปรียบเทียบ' },
  { key: 'person', label: 'รายบุคคล' },
  { key: 'excellence_annual', label: 'ยอดเยี่ยมประจำปี' },
];

/** Dropdown for a list of `{ label, onClick, isActive, badge }`. Shared by the reports and account menus. */
function DropdownMenu({ trigger, triggerClass, label, header, items, badge = 0 }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="relative" onKeyDown={(e) => e.key === 'Escape' && setIsOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`min-h-11 px-3 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${triggerClass}`}
      >
        {trigger}
        {badge > 0 && <span className="px-1.5 rounded-full bg-warn text-white text-xs font-semibold">{badge}</span>}
      </button>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-1 w-72 max-w-[calc(100vw-2rem)] py-1.5 bg-white border border-edge rounded-xl shadow-lg z-50">
            {header}
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                aria-current={item.isActive ? 'page' : undefined}
                onClick={() => {
                  setIsOpen(false);
                  item.onClick();
                }}
                className={`w-full min-h-11 px-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-ground ${
                  item.isActive ? 'text-sea font-semibold' : ''
                }`}
              >
                {item.label}
                {item.badge > 0 && <span className="px-1.5 rounded-full bg-warn text-white text-xs font-semibold">{item.badge}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Brand({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 text-lg font-bold whitespace-nowrap cursor-pointer">
      Sprinkle <span className="font-normal text-mut">รางวัลมาตรฐาน</span>
    </button>
  );
}

function AccountHeader({ user }) {
  return (
    <div className="px-4 pb-2 mb-1.5 border-b border-line">
      <div className="font-semibold">{user.name}</div>
      <div className="text-sm text-mut">{getAccessLabel(user)} · รหัส {user.empId}</div>
      {user.title && <div className="text-sm text-mut">{user.title}</div>}
    </div>
  );
}

/** Desktop header. `monthPicker` is only passed on the older report pages, which have no month field of their own. */
export default function Navbar({ activeTab, onSelectTab, onGoHome, currentUser, reportItems, accountItems, pendingCount, monthPicker }) {
  const canManage = isManagementRole(currentUser);
  const isReportOpen = reportItems.some((item) => item.isActive);

  return (
    <header className="bg-white border-b border-line sticky top-0 z-30 no-print">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1">
        <Brand onClick={onGoHome} />
        {canManage && (
          <nav aria-label="เมนูหลัก" className="flex flex-wrap items-center gap-1">
            {MAIN_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-current={activeTab === tab.key ? 'page' : undefined}
                onClick={() => onSelectTab(tab.key)}
                className={`min-h-11 px-3 lg:px-4 rounded-lg cursor-pointer ${
                  activeTab === tab.key ? 'bg-pale text-sea font-semibold' : 'font-medium hover:bg-ground'
                }`}
              >
                {tab.label}
              </button>
            ))}
            <DropdownMenu
              label="เมนูรายงาน"
              items={reportItems}
              triggerClass={isReportOpen ? 'bg-pale text-sea font-semibold' : 'font-medium hover:bg-ground'}
              trigger={<>รายงาน <ChevronDown className="w-4 h-4" aria-hidden="true" /></>}
            />
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          {monthPicker}
          <DropdownMenu
            label="บัญชีและการจัดการ"
            items={accountItems}
            badge={pendingCount}
            header={<AccountHeader user={currentUser} />}
            triggerClass="font-medium hover:bg-ground"
            trigger={<>{getAccessLabel(currentUser)} <ChevronDown className="w-4 h-4" aria-hidden="true" /></>}
          />
        </div>
      </div>
    </header>
  );
}
