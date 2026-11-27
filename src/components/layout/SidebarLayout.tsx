import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Calendar,
  ChefHat,
  Database,
  Flame,
  Menu,
  Sliders,
  Sparkles,
  Tag,
  TrendingUp,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useRushwise } from '../../context/RushwiseContext';
import { PageId, TimePeriod } from '../../types/rushwise';
import { RushBadge } from '../ui/Badges';

const NAV_ITEMS: { id: PageId; num: string; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', num: '01', label: 'Overview', icon: <Activity className="w-4 h-4" /> },
  { id: 'forecast', num: '02', label: 'Demand Forecast', icon: <TrendingUp className="w-4 h-4" /> },
  { id: 'menu', num: '03', label: 'Menu Intelligence', icon: <UtensilsCrossed className="w-4 h-4" /> },
  { id: 'kitchen', num: '04', label: 'Kitchen Planner', icon: <ChefHat className="w-4 h-4" /> },
  { id: 'risks', num: '05', label: 'Risk & Alerts', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'simulation', num: '06', label: 'Simulation Lab', icon: <Sliders className="w-4 h-4" /> },
  { id: 'data', num: '07', label: 'Data Explorer', icon: <Database className="w-4 h-4" /> },
];

export const SidebarLayout: React.FC<{
  children: React.ReactNode;
  onGoCover?: () => void;
}> = ({ children, onGoCover }) => {
  const {
    activePage,
    setActivePage,
    availableTargetDates,
    selectedDate,
    setSelectedDate,
    selectedPeriod,
    setSelectedPeriod,
    currentPeriodForecast,
    contextOverrides,
    updateDateContext,
    alerts,
    dataset,
    knownItemsMatch,
  } = useRushwise();

  const [mobileOpen, setMobileOpen] = useState(false);

  const criticalAlertCount = alerts.filter((a) => a.severity === 'CRITICAL' || a.severity === 'HIGH').length;
  const isUpcoming = availableTargetDates.find((d) => d.date === selectedDate)?.isUpcoming ?? false;
  const currentOv = contextOverrides[selectedDate] ?? {};

  const activePromo = currentOv.is_promotion ?? (currentPeriodForecast?.is_promotion ? 1 : 0);
  const activeEvent = currentOv.is_festival_or_event ?? (currentPeriodForecast?.is_festival_or_event ? 1 : 0);
  const activeHoliday = currentOv.is_holiday ?? (currentPeriodForecast?.is_holiday ? 1 : 0);
  const activeNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen text-[#1E130D] flex">
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-[#1E130D]/40 z-30 lg:hidden no-print"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Editorial Espresso Folio Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 texture-espresso text-[#F5EFE6] border-r border-[#3B2618] flex flex-col justify-between transition-transform duration-200 no-print ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          {/* Masthead Brand Block */}
          <div className="px-5 py-6 border-b border-[#3F2A1C] flex items-start justify-between">
            <button
              type="button"
              onClick={onGoCover}
              className="text-left group cursor-pointer"
              title="Return to Editorial Cover"
            >
              <div className="text-[10px] uppercase tracking-[0.22em] text-[#C8A682] font-semibold group-hover:text-[#FFFDF9] transition-colors">
                Vol. I · Kitchen Ledger ←
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-editorial text-2xl font-bold tracking-tight text-[#FFFDF9]">
                  RUSHWISE
                </span>
              </div>
              <p className="font-editorial italic text-[11px] text-[#D8C6B2] mt-1 leading-snug">
                Predict Demand. Prepare Smarter. Waste Less.
              </p>
            </button>
            <button
              className="lg:hidden text-[#D8C6B2] hover:text-white"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Numbered Editorial Index */}
          <nav className="px-3 py-4 space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActivePage(item.id);
                    setMobileOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-sm text-[13px] transition-colors border-l-2 ${
                    isActive
                      ? 'bg-[#3A2416] text-[#FFFDF9] border-[#D7B38C] font-semibold'
                      : 'text-[#CBB8A3] hover:text-[#FFFDF9] hover:bg-[#311F13] border-transparent font-normal'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] text-[#A8896B]">{item.num}</span>
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'risks' && criticalAlertCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-sm bg-[#7A2E1D] text-[#FFF9F4] tabular-nums">
                      {criticalAlertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Colophon / Engine Audit Block */}
        <div className="p-4 border-t border-[#3F2A1C] text-xs">
          <div className="bg-[#1B100A]/80 border border-[#3F2A1C] rounded-sm p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#DFC2A0] font-semibold text-[11px] uppercase tracking-[0.12em]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Local Inference Folio</span>
            </div>
            <p className="text-[11px] text-[#B79F88] leading-relaxed">
              {knownItemsMatch
                ? 'RF Regressor, RF Classifier, Isolation Forest & Calibrated WMA running offline.'
                : 'Adaptive WMA & Context Multiplier active on custom schema.'}
            </p>
            {dataset && (
              <div className="text-[11px] text-[#A8896B] pt-1.5 border-t border-[#3F2A1C] flex justify-between">
                <span>Ledger Rows</span>
                <span className="text-[#F5EFE6] font-mono">
                  {dataset.summary.totalOrderRows.toLocaleString()} orders
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Broadsheet Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 texture-paper/95 border-b-2 border-[#2C1D14] px-4 lg:px-7 py-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-sm bg-[#F4EDE2] border border-[#CBB8A1] text-[#2C1D14]"
                aria-label="Open menu"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="hidden xl:flex items-baseline gap-2.5 pr-3 border-r border-[#DDD0C0]">
                <span className="font-mono text-[11px] text-[#7D6452]">{activeNav.num}</span>
                <h1 className="font-editorial text-lg font-bold text-[#1E130D] tracking-tight">
                  {activeNav.label}
                </h1>
              </div>

              <div className="flex items-center gap-2 bg-[#FAF7F2] border border-[#CBB8A1] rounded-sm px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#6B4226]" />
                <select
                  aria-label="Target Date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#1E130D] focus:outline-none cursor-pointer"
                >
                  {availableTargetDates.map((d) => (
                    <option key={d.date} value={d.date} className="bg-[#FFFFFF] text-[#1E130D]">
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex rounded-sm bg-[#F4EDE2] border border-[#CBB8A1] p-0.5">
                {(['Lunch', 'Dinner'] as TimePeriod[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setSelectedPeriod(p)}
                    className={`px-3 py-1 rounded-sm text-xs font-semibold transition-colors ${
                      selectedPeriod === p
                        ? 'bg-[#2C1D14] text-[#FFFDF9]'
                        : 'text-[#6E4F3A] hover:text-[#1E130D]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isUpcoming && selectedDate && (
                <div className="flex items-center gap-1.5 mr-1">
                  <span className="text-[10px] text-[#7D6452] uppercase tracking-[0.14em] font-semibold hidden sm:inline">
                    Context:
                  </span>
                  <button
                    onClick={() =>
                      updateDateContext(selectedDate, { is_promotion: activePromo ? 0 : 1 })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-xs font-medium border transition-colors ${
                      activePromo
                        ? 'bg-[#3A2314] text-[#FFFDF9] border-[#241710]'
                        : 'bg-[#FFFFFF] text-[#6E4F3A] border-[#D8CBB8] hover:border-[#8B6B52]'
                    }`}
                  >
                    <Tag className="w-3 h-3" /> Promo
                  </button>
                  <button
                    onClick={() =>
                      updateDateContext(selectedDate, { is_festival_or_event: activeEvent ? 0 : 1 })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-xs font-medium border transition-colors ${
                      activeEvent
                        ? 'bg-[#9C5B21] text-[#FFFDF9] border-[#784314]'
                        : 'bg-[#FFFFFF] text-[#6E4F3A] border-[#D8CBB8] hover:border-[#8B6B52]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" /> Event
                  </button>
                  <button
                    onClick={() =>
                      updateDateContext(selectedDate, { is_holiday: activeHoliday ? 0 : 1 })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-xs font-medium border transition-colors ${
                      activeHoliday
                        ? 'bg-[#7A2E1D] text-[#FFFDF9] border-[#5B1F12]'
                        : 'bg-[#FFFFFF] text-[#6E4F3A] border-[#D8CBB8] hover:border-[#8B6B52]'
                    }`}
                  >
                    <Flame className="w-3 h-3" /> Holiday
                  </button>
                </div>
              )}

              {currentPeriodForecast && (
                <RushBadge
                  level={currentPeriodForecast.rushLevel}
                  score={currentPeriodForecast.rushIntensityScore}
                />
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-7 max-w-[1580px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
