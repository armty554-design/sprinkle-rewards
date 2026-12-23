import React, { useState } from 'react';
import { ChevronDown, Home, ArrowUpDown, User, Trophy, Menu } from 'lucide-react';
import { getAccessLabel, isManagementRole } from '../utils/authHelpers';

export const MAIN_TABS = [
  { key: 'overview', label: 'ภาพรวม', shortLabel: 'ภาพรวม', icon: Home },
  { key: 'compare', label: 'เปรียบเทียบ', shortLabel: 'เปรียบเทียบ', icon: ArrowUpDown },
  { key: 'person', label: 'รายบุคคล', shortLabel: 'รายบุคคล', icon: User },
  { key: 'excellence_annual', label: 'มาตรฐานยอดเยี่ยม', shortLabel: 'ยอดเยี่ยม', icon: Trophy },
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

/** Phone frame for the main pages: slim header on top and the four main pages at the bottom. */
export function MobileShell({ activeTab, onSelectTab, onGoHome, currentUser, menuItems, pendingCount, children }) {
  return (
    <div className="min-h-screen bg-ground text-ink font-sans tabular-nums">
      <header className="bg-white border-b border-line sticky top-0 z-30 px-4 py-1 flex items-center justify-between no-print">
        <Brand onClick={onGoHome} />
        <DropdownMenu
          label="เมนู"
          items={menuItems}
          badge={pendingCount}
          header={<AccountHeader user={currentUser} />}
          triggerClass="-mr-3"
          trigger={<Menu className="w-6 h-6" aria-hidden="true" />}
        />
      </header>
      <main className="p-4 pb-24">{children}</main>
      <nav aria-label="เมนูหลัก" className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-4 bg-white border-t border-line pb-[env(safe-area-inset-bottom)] no-print">
        {MAIN_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(tab.key)}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-0.5 text-[13px] cursor-pointer ${
                isActive ? 'text-sea font-bold' : 'text-mut font-medium'
              }`}
            >
              <tab.icon className="w-[22px] h-[22px]" aria-hidden="true" />
              {tab.shortLabel}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
