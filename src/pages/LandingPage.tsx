import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ChefHat,
  Database,
  ShieldAlert,
  Sliders,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import { useRushwise } from '../context/RushwiseContext';
import { MODEL_ARTIFACT } from '../engine/mlInference';
import { PageId } from '../types/rushwise';

interface LandingPageProps {
  onEnterApp: (targetPage?: PageId) => void;
}

type KitchenShowcaseMode = 'nonveg' | 'veg';

const CHAPTERS: { id: PageId; num: string; title: string; desc: string; icon: React.ReactNode }[] = [
  {
    id: 'overview',
    num: '01',
    title: 'Operations Overview',
    desc: 'Service briefing, rush score & historical proof',
    icon: <BarChart3 className="w-3.5 h-3.5" />,
  },
  {
    id: 'forecast',
    num: '02',
    title: 'Demand Forecast',
    desc: '14-period RF horizon & permutation importance',
    icon: <TrendingUp className="w-3.5 h-3.5" />,
  },
  {
    id: 'menu',
    num: '03',
    title: 'Menu Intelligence',
    desc: 'Ranked SKU demand, spikes & category share',
    icon: <UtensilsCrossed className="w-3.5 h-3.5" />,
  },
  {
    id: 'kitchen',
    num: '04',
    title: 'Kitchen Planner',
    desc: 'Newsvendor prep targets & printable sheets',
    icon: <ChefHat className="w-3.5 h-3.5" />,
  },
  {
    id: 'risks',
    num: '05',
    title: 'Risk & Alerts',
    desc: 'Stockout warnings, anomalies & waste watchlist',
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
  },
  {
    id: 'simulation',
    num: '06',
    title: 'Simulation Lab',
    desc: 'Instant what-if stress tests & margin impact',
    icon: <Sliders className="w-3.5 h-3.5" />,
  },
  {
    id: 'data',
    num: '07',
    title: 'Data Explorer',
    desc: 'PapaParse CSV ingestion & validation audit',
    icon: <Database className="w-3.5 h-3.5" />,
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterApp }) => {
  const { dataset, currentPeriodForecast, backtestEffectiveness } = useRushwise();
  const [kitchenMode, setKitchenMode] = useState<KitchenShowcaseMode>('nonveg');

  const isVeg = kitchenMode === 'veg';

  return (
    <div className="min-h-screen texture-espresso text-[#F7F1E7] relative overflow-hidden flex flex-col justify-between">
      {/* Warm espresso radial spotlight behind centerpiece */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(166, 118, 74, 0.18) 0%, rgba(36, 23, 16, 0) 64%)',
        }}
      />

      {/* Editorial Top Masthead */}
      <header className="relative z-10 border-b border-[#4A3222] px-6 lg:px-12 py-4">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="font-editorial text-xl font-bold tracking-tight text-[#FFFFFF]">
              RUSHWISE
            </span>
            <span className="text-[10px] uppercase tracking-[0.22em] text-[#C8A682]">
              Culinary Operations Ledger · TCS Technology Day
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono text-[#D8C4AE]">
            <span className="hidden sm:inline">100% Browser Inference</span>
            <span className="hidden sm:inline text-[#6E4F3A]">|</span>
            <button
              onClick={() => onEnterApp('overview')}
              className="inline-flex items-center gap-1.5 bg-[#FFFFFF] text-[#241710] hover:bg-[#F4EDE2] px-4 py-1.5 rounded-sm font-sans text-xs font-semibold tracking-wide transition-colors cursor-pointer"
            >
              Open Command Center <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Centerpiece Broadsheet Hero */}
      <main className="relative z-10 flex-1 flex items-center px-6 lg:px-12 py-7 lg:py-9">
        <div className="max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-4 space-y-5 order-2 lg:order-1">
            <div className="inline-block border-t border-b border-[#7B5A41] py-1.5 text-[10px] uppercase tracking-[0.24em] text-[#D7B996] font-semibold">
              Edition I · Demand & Prep Intelligence
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl font-bold text-[#FFFFFF] leading-[1.06] tracking-tight">
              Predict Demand.
              <span className="block text-[#DFC2A0] italic font-normal mt-1">
                Prepare Smarter.
              </span>
              <span className="block mt-1">Waste Less.</span>
            </h1>

            <p className="text-sm text-[#D6C3AE] leading-relaxed max-w-md">
              An operations-grade forecasting and Newsvendor kitchen optimization platform built for
              Quick Service Restaurants—turning order history, calendar events, and wastage patterns
              into exact preparation schedules inside your browser.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => onEnterApp('overview')}
                className="inline-flex items-center gap-2 bg-[#FFFFFF] text-[#1E130D] hover:bg-[#EFE4D4] px-6 py-3 rounded-sm text-xs uppercase tracking-[0.14em] font-bold shadow-md transition-colors cursor-pointer"
              >
                Enter Operations Ledger <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onEnterApp('kitchen')}
                className="inline-flex items-center gap-2 bg-transparent border border-[#8E6D53] text-[#F7F1E7] hover:bg-[#362216] px-5 py-3 rounded-sm text-xs uppercase tracking-[0.12em] font-semibold transition-colors cursor-pointer"
              >
                Kitchen Planner
              </button>
            </div>
          </div>

          {/* Centerpiece Column: Big Intentional Veg / Non-Veg Toggle + Framed Dish */}
          <div className="lg:col-span-4 flex flex-col items-center order-1 lg:order-2 space-y-4">
            {/* Big, Intentional Editorial Kitchen Selector */}
            <div
              role="group"
              aria-label="Select kitchen culinary showcase"
              className="w-full max-w-[400px] bg-[#170D08] border-2 border-[#7A5940] p-1.5 rounded-sm shadow-[0_12px_32px_rgba(0,0,0,0.45)] grid grid-cols-2 gap-1.5"
            >
              <button
                type="button"
                aria-pressed={isVeg}
                onClick={() => setKitchenMode('veg')}
                className={`px-4 py-3 rounded-sm transition-all duration-200 flex flex-col items-start text-left cursor-pointer border ${
                  isVeg
                    ? 'bg-[#FAF7F2] text-[#1E130D] border-[#FFFFFF] shadow-sm'
                    : 'bg-transparent text-[#D6C3AE] border-transparent hover:bg-[#2A1B12] hover:text-[#FFFFFF]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 rounded-sm border flex items-center justify-center ${
                      isVeg ? 'border-[#3A2314] bg-[#FFFFFF]' : 'border-[#A6896E]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isVeg ? 'bg-[#3A2314]' : 'bg-[#A6896E]'
                      }`}
                    />
                  </span>
                  <span className="font-editorial text-sm sm:text-base font-bold uppercase tracking-[0.1em]">
                    VEG
                  </span>
                </span>
                <span
                  className={`text-[10px] mt-0.5 tracking-wide ${
                    isVeg ? 'text-[#5C3A21] font-semibold' : 'text-[#A88E76]'
                  }`}
                >
                  Pizza · Pasta · Shakes
                </span>
              </button>

              <button
                type="button"
                aria-pressed={!isVeg}
                onClick={() => setKitchenMode('nonveg')}
                className={`px-4 py-3 rounded-sm transition-all duration-200 flex flex-col items-start text-left cursor-pointer border ${
                  !isVeg
                    ? 'bg-[#FAF7F2] text-[#1E130D] border-[#FFFFFF] shadow-sm'
                    : 'bg-transparent text-[#D6C3AE] border-transparent hover:bg-[#2A1B12] hover:text-[#FFFFFF]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 rounded-sm border flex items-center justify-center ${
                      !isVeg ? 'border-[#7A2E1D] bg-[#FFFFFF]' : 'border-[#A6896E]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rotate-45 ${
                        !isVeg ? 'bg-[#7A2E1D]' : 'bg-[#A6896E]'
                      }`}
                    />
                  </span>
                  <span className="font-editorial text-sm sm:text-base font-bold uppercase tracking-[0.1em]">
                    NON-VEG
                  </span>
                </span>
                <span
                  className={`text-[10px] mt-0.5 tracking-wide ${
                    !isVeg ? 'text-[#7A2E1D] font-semibold' : 'text-[#A88E76]'
                  }`}
                >
                  Tandoor · Grill · Mains
                </span>
              </button>
            </div>

            {/* Framed Centerpiece Culinary Photograph */}
            <div className="relative w-full max-w-[400px]">
              <div className="bg-[#FAF7F2] p-3 pb-4 rounded-sm shadow-[0_24px_60px_rgba(10,5,2,0.65)] border border-[#D8C6B0]">
                <div className="border border-[#C2AD95] p-1 bg-[#FFFFFF] overflow-hidden">
                  <img
                    key={kitchenMode}
                    src={isVeg ? './images/hero-veg.jpg' : './images/hero-dish.jpg'}
                    alt={
                      isVeg
                        ? 'Vegetarian cafe spread featuring wood-fired corn pizza, creamy penne pasta, garlic toast, and chocolate shakes'
                        : 'Char-grilled tandoori chicken platter served on dark cast iron with mint chutney and lime'
                    }
                    className="w-full aspect-[3/4] object-cover block transition-opacity duration-300"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-[#5C3A21] font-semibold px-1">
                  <span>
                    {isVeg ? 'Plate No. 02 · Veg Kitchen' : 'Plate No. 01 · Non-Veg Grill'}
                  </span>
                  <span className="font-mono text-[#7D6452]">
                    {isVeg ? 'VEGETARIAN' : 'SIGNATURE'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Editorial Ledger Spec Column */}
          <div className="lg:col-span-4 space-y-4 order-3">
            <div className="bg-[#1B100A]/85 border border-[#4D3424] rounded-sm p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#3F2A1C] pb-2.5">
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#C8A682] font-semibold">
                  Live Model Dispatch
                </span>
                <span className="font-mono text-[11px] text-[#FAF7F2]">
                  {MODEL_ARTIFACT.meta.dataset_end}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="border border-[#3F2A1C] bg-[#241710]/70 p-3 rounded-sm">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-[#B79F88]">
                    Next Service Forecast
                  </div>
                  <div className="font-editorial text-2xl font-bold text-[#FFFFFF] mt-1 tabular-nums">
                    {currentPeriodForecast ? currentPeriodForecast.predictedDemand : '390'}
                  </div>
                  <div className="text-[11px] text-[#C8A682] mt-0.5">
                    {currentPeriodForecast
                      ? `${currentPeriodForecast.time_period} · ${currentPeriodForecast.rushLevel} Rush`
                      : 'Dinner Service'}
                  </div>
                </div>

                <div className="border border-[#3F2A1C] bg-[#241710]/70 p-3 rounded-sm">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-[#B79F88]">
                    RF Period WAPE
                  </div>
                  <div className="font-editorial text-2xl font-bold text-[#FFFFFF] mt-1 tabular-nums">
                    {MODEL_ARTIFACT.metrics.period_rf.wape_pct}%
                  </div>
                  <div className="text-[11px] text-[#C8A682] mt-0.5">
                    R² {MODEL_ARTIFACT.metrics.period_rf.r2} · Chronological
                  </div>
                </div>

                <div className="border border-[#3F2A1C] bg-[#241710]/70 p-3 rounded-sm">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-[#B79F88]">
                    Historical Dataset
                  </div>
                  <div className="font-editorial text-2xl font-bold text-[#FFFFFF] mt-1 tabular-nums">
                    {dataset ? dataset.summary.totalOrderRows.toLocaleString() : '8,612'}
                  </div>
                  <div className="text-[11px] text-[#C8A682] mt-0.5">
                    180 Days · 8 Menu SKUs
                  </div>
                </div>

                <div className="border border-[#3F2A1C] bg-[#241710]/70 p-3 rounded-sm">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-[#B79F88]">
                    Backtest Wastage
                  </div>
                  <div className="font-editorial text-2xl font-bold text-[#FFFFFF] mt-1 tabular-nums">
                    {backtestEffectiveness ? `−${Math.abs(backtestEffectiveness.wastageReductionPct)}%` : '−6.5%'}
                  </div>
                  <div className="text-[11px] text-[#C8A682] mt-0.5">
                    Newsvendor Optimization
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#3F2A1C] text-[11px] text-[#B79F88] leading-relaxed">
                Hybrid browser engine combining <strong className="text-[#FAF7F2]">Random Forest</strong>,{' '}
                <strong className="text-[#FAF7F2]">Calibrated WMA</strong>,{' '}
                <strong className="text-[#FAF7F2]">Isolation Forest</strong>, and{' '}
                <strong className="text-[#FAF7F2]">Newsvendor Optimization</strong>.
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom 7-Chapter Quick Index Strip */}
      <footer className="relative z-10 border-t border-[#4A3222] bg-[#1B100A]/80 px-6 lg:px-12 py-4">
        <div className="max-w-[1440px] mx-auto grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {CHAPTERS.map((ch) => (
            <button
              key={ch.id}
              onClick={() => onEnterApp(ch.id)}
              className="text-left p-2.5 rounded-sm border border-[#3F2A1C] hover:border-[#C8A682] hover:bg-[#2E1D13] transition-colors group cursor-pointer"
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-[#B79F88] group-hover:text-[#DFC2A0]">
                <span>{ch.num}</span>
                {ch.icon}
              </div>
              <div className="text-xs font-semibold text-[#FFFDF9] mt-1">{ch.title}</div>
              <div className="text-[10px] text-[#A88E76] mt-0.5 leading-snug">{ch.desc}</div>
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
};
