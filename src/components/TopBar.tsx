import React from 'react';

export type ActiveTab = 'floorplan' | 'my-bookings' | 'admin';

interface TopBarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onQuickBook: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onChangeTab,
  onQuickBook,
}) => {
  return (
    <header className="min-h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 py-2 sm:py-0 flex items-center justify-between gap-3 sm:gap-8 shrink-0 z-30">
      <button
        type="button"
        onClick={() => onChangeTab('floorplan')}
        className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-sky-600 rounded"
      >
        RoomCraft 3D
      </button>

      <nav aria-label="เมนูหลัก" className="flex items-center gap-3 sm:gap-6 overflow-x-auto">
        <button
          type="button"
          onClick={() => onChangeTab('floorplan')}
          className={`py-1.5 sm:py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'floorplan'
              ? 'border-sky-600 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          แผนผัง 3D
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('my-bookings')}
          className={`py-1.5 sm:py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'my-bookings'
              ? 'border-sky-600 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          รายการจองของฉัน
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('admin')}
          className={`py-1.5 sm:py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'admin'
              ? 'border-sky-600 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          ผู้ดูแล &amp; GAS
        </button>
      </nav>

      <div className="hidden sm:block shrink-0">
        <button
          type="button"
          onClick={onQuickBook}
          className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          จองห้องเรียน
        </button>
      </div>
    </header>
  );
};
