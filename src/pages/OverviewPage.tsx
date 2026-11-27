import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Flame,
  Layers,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard, RushBadge, SectionCard, SeverityBadge } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { MODEL_ARTIFACT } from '../engine/mlInference';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFDF9',
  borderColor: '#CBB8A1',
  borderRadius: '2px',
  fontSize: '12px',
  color: '#1E130D',
};

export const OverviewPage: React.FC = () => {
  const {
    currentPeriodForecast,
    currentItemForecasts,
    upcomingPeriodForecasts,
    historicalPeriodForecasts,
    prepRecommendations,
    alerts,
    backtestEffectiveness,
    setActivePage,
    selectedPeriod,
  } = useRushwise();

  const trendChartData = useMemo(() => {
    const hist = historicalPeriodForecasts
      .filter((p) => p.time_period === selectedPeriod)
      .slice(-21)
      .map((p) => ({
        date: p.date.slice(5),
        fullDate: p.date,
        actual: p.actualSold,
        rf: p.predictedDemand,
        wma: p.wmaPrediction,
        band: [p.lowerBound, p.upperBound],
      }));

    const up = upcomingPeriodForecasts
      .filter((p) => p.time_period === selectedPeriod)
      .map((p) => ({
        date: p.date.slice(5),
        fullDate: p.date,
        actual: null as number | null,
        rf: p.predictedDemand,
        wma: p.wmaPrediction,
        band: [p.lowerBound, p.upperBound],
      }));

    return [...hist, ...up];
  }, [historicalPeriodForecasts, upcomingPeriodForecasts, selectedPeriod]);

  const upcomingRushSlots = useMemo(() => {
    return upcomingPeriodForecasts
      .filter((p) => p.rushLevel === 'HIGH' || p.is_promotion || p.is_festival_or_event || p.is_holiday)
      .slice(0, 6);
  }, [upcomingPeriodForecasts]);

  if (!currentPeriodForecast) {
    return <div className="text-sm text-[#6E4F3A]">Select a valid date and service period.</div>;
  }

  const totalPrepUnits = prepRecommendations.reduce((a, b) => a + b.additionalToPrepare, 0);
  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL' || a.severity === 'HIGH').length;

  const wasteDeltaPct = backtestEffectiveness?.wastageReductionPct ?? 0;
  const shortDeltaPct = backtestEffectiveness?.shortageReductionPct ?? 0;

  return (
    <div className="space-y-6">
      {/* Editorial Edition Banner */}
      <div className="texture-parchment border border-[#D8CBB8] border-t-2 border-t-[#2C1D14] rounded-sm px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-[#7D6452] font-semibold">
            Daily Operations Dispatch · {currentPeriodForecast.day_name}, {currentPeriodForecast.date}
          </div>
          <h2 className="font-editorial text-xl md:text-2xl font-bold text-[#1E130D] mt-0.5">
            {currentPeriodForecast.time_period} Service Command Briefing
          </h2>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#4E3728]">
          <span className="font-mono bg-[#FFFFFF] border border-[#D8CBB8] px-2.5 py-1 rounded-sm">
            Confidence: <strong>{currentPeriodForecast.confidencePct}%</strong>
          </span>
          <RushBadge
            level={currentPeriodForecast.rushLevel}
            score={currentPeriodForecast.rushIntensityScore}
          />
        </div>
      </div>

      {/* Top KPI Ledger Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label={`Expected ${currentPeriodForecast.time_period} Orders`}
          value={currentPeriodForecast.predictedDemand}
          sublabel={`Interval: ${currentPeriodForecast.lowerBound}–${currentPeriodForecast.upperBound} units (${currentPeriodForecast.confidencePct}% conf.)`}
          accent="emerald"
          icon={<ShoppingBag className="w-4 h-4" />}
        />
        <KpiCard
          label="Rush Classification"
          value={`${currentPeriodForecast.rushLevel} (${currentPeriodForecast.rushIntensityScore}/100)`}
          sublabel={`Prob: H ${Math.round(currentPeriodForecast.rushProbabilities.HIGH * 100)}% · N ${Math.round(currentPeriodForecast.rushProbabilities.NORMAL * 100)}% · L ${Math.round(currentPeriodForecast.rushProbabilities.LOW * 100)}%`}
          accent={
            currentPeriodForecast.rushLevel === 'HIGH'
              ? 'red'
              : currentPeriodForecast.rushLevel === 'NORMAL'
              ? 'emerald'
              : 'slate'
          }
          icon={<Flame className="w-4 h-4" />}
        />
        <KpiCard
          label="Demand Growth vs Baseline"
          value={`${currentPeriodForecast.demandGrowthPct >= 0 ? '+' : ''}${currentPeriodForecast.demandGrowthPct}%`}
          sublabel={`Comparable ${currentPeriodForecast.day_name} avg: ${currentPeriodForecast.historicalComparableAvg} units`}
          accent={currentPeriodForecast.demandGrowthPct > 18 ? 'amber' : 'slate'}
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <KpiCard
          label="Active Operational Alerts"
          value={alerts.length}
          sublabel={`${criticalCount} High/Critical · ${totalPrepUnits} total prep units needed`}
          accent={criticalCount > 0 ? 'red' : 'emerald'}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
      </div>

      {/* Editorial Pull-Quote Decision Summary + Historical Effectiveness Proof */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="Operational Decision Summary"
          subtitle={`${currentPeriodForecast.date} (${currentPeriodForecast.day_name}) · ${currentPeriodForecast.time_period} Service`}
          action={
            <RushBadge
              level={currentPeriodForecast.rushLevel}
              score={currentPeriodForecast.rushIntensityScore}
            />
          }
          className="xl:col-span-2"
        >
          <blockquote className="font-editorial text-[15px] text-[#1E130D] leading-relaxed texture-parchment border-l-4 border-[#3A2314] px-4 py-3.5 rounded-r-sm">
            {currentPeriodForecast.explanation}
          </blockquote>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
            <div className="bg-[#FAF7F2] border border-[#DFD3C3] rounded-sm p-3.5">
              <div className="text-[10px] uppercase tracking-[0.16em] text-[#7D6452] font-semibold">
                Channel Split
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                <div className="flex justify-between border-b border-[#EAE0D3] pb-1">
                  <span className="text-[#4E3728]">Dine-in ({currentPeriodForecast.channels.dineInPct}%)</span>
                  <span className="font-mono font-bold text-[#1E130D]">{currentPeriodForecast.channels.dineIn}</span>
                </div>
                <div className="flex justify-between border-b border-[#EAE0D3] pb-1">
                  <span className="text-[#4E3728]">Takeaway ({currentPeriodForecast.channels.takeawayPct}%)</span>
                  <span className="font-mono font-semibold text-[#4E3728]">{currentPeriodForecast.channels.takeaway}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4E3728]">Delivery ({currentPeriodForecast.channels.deliveryPct}%)</span>
                  <span className="font-mono font-semibold text-[#4E3728]">{currentPeriodForecast.channels.delivery}</span>
                </div>
              </div>
            </div>

            <div className="bg-[#FAF7F2] border border-[#DFD3C3] rounded-sm p-3.5 md:col-span-2">
              <div className="text-[10px] uppercase tracking-[0.16em] text-[#7D6452] font-semibold mb-2">
                Contributing Model Drivers
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentPeriodForecast.topDrivers.slice(0, 4).map((drv, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between text-xs bg-[#FFFFFF] border border-[#DFD3C3] rounded-sm px-3 py-2"
                  >
                    <span className="text-[#1E130D] font-medium leading-snug">{drv.label}</span>
                    <span
                      className={`font-mono text-[11px] mt-0.5 ${
                        drv.positive ? 'text-[#6B4226] font-semibold' : 'text-[#9C5B21]'
                      }`}
                    >
                      {drv.impact}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Backtest Effectiveness Proof */}
        <SectionCard
          title="Backtest Effectiveness"
          subtitle={
            backtestEffectiveness
              ? `Chronological Test (${backtestEffectiveness.dateStart} to ${backtestEffectiveness.dateEnd})`
              : 'Chronological evaluation'
          }
          action={<CheckCircle2 className="w-4 h-4 text-[#5C3A21]" />}
          variant="parchment"
        >
          {backtestEffectiveness ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-3">
                  <div className="text-[10px] text-[#7D6452] uppercase tracking-[0.12em] font-semibold">
                    Wastage Change
                  </div>
                  <div
                    className={`font-editorial text-xl font-bold tabular-nums mt-1 ${
                      wasteDeltaPct >= 0 ? 'text-[#3A2314]' : 'text-[#7A2E1D]'
                    }`}
                  >
                    {wasteDeltaPct >= 0 ? `−${wasteDeltaPct}%` : `+${Math.abs(wasteDeltaPct)}%`}
                  </div>
                  <div className="text-[11px] text-[#6E4F3A] mt-0.5">
                    {backtestEffectiveness.historicalUnsoldTotal} → {backtestEffectiveness.rushwiseExpectedUnsoldTotal} unsold
                  </div>
                </div>
                <div className="bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-3">
                  <div className="text-[10px] text-[#7D6452] uppercase tracking-[0.12em] font-semibold">
                    Shortage Change
                  </div>
                  <div
                    className={`font-editorial text-xl font-bold tabular-nums mt-1 ${
                      shortDeltaPct >= 0 ? 'text-[#3A2314]' : 'text-[#7A2E1D]'
                    }`}
                  >
                    {shortDeltaPct >= 0 ? `−${shortDeltaPct}%` : `+${Math.abs(shortDeltaPct)}%`}
                  </div>
                  <div className="text-[11px] text-[#6E4F3A] mt-0.5">
                    {backtestEffectiveness.historicalShortageTotal} → {backtestEffectiveness.rushwiseExpectedShortageTotal} missed
                  </div>
                </div>
              </div>
              <div className="text-xs text-[#4E3728] bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-2.5 flex justify-between">
                <span>RF Validation Accuracy</span>
                <span className="font-mono font-semibold text-[#1E130D]">
                  WAPE {MODEL_ARTIFACT.metrics.period_rf.wape_pct}% · R² {MODEL_ARTIFACT.metrics.period_rf.r2}
                </span>
              </div>
              <button
                onClick={() => setActivePage('forecast')}
                className="w-full text-xs font-semibold text-[#FFFDF9] bg-[#3A2314] hover:bg-[#241710] flex items-center justify-center gap-1 py-2 rounded-sm transition-colors"
              >
                Inspect Chronological Validation <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="text-xs text-[#6E4F3A]">Insufficient test split history.</div>
          )}
        </SectionCard>
      </div>

      {/* Main Demand Trend Chart + Top Items */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title={`${selectedPeriod} Demand Trajectory & Forecast Horizon`}
          subtitle="Last 21 days actual vs Random Forest + 7-day forward forecast interval"
          className="xl:col-span-2"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendChartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" />
                <XAxis dataKey="date" stroke="#7D6452" fontSize={11} />
                <YAxis stroke="#7D6452" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="band"
                  stroke="none"
                  fill="#B89778"
                  fillOpacity={0.22}
                  name="Prediction Interval"
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  stroke="#8B5A3C"
                  strokeWidth={2}
                  dot={{ r: 2, fill: '#8B5A3C' }}
                  name="Actual Sold"
                />
                <Line
                  type="monotone"
                  dataKey="rf"
                  stroke="#2C1D14"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#2C1D14' }}
                  name="RF Prediction"
                />
                <Line
                  type="monotone"
                  dataKey="wma"
                  stroke="#B89778"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  dot={false}
                  name="WMA Baseline"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Highest-Demand Menu Items"
          subtitle={`${currentPeriodForecast.time_period} item-level ranking`}
          action={
            <button
              onClick={() => setActivePage('menu')}
              className="text-xs text-[#6B4226] hover:text-[#2C1D14] font-semibold underline underline-offset-2"
            >
              View All
            </button>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={currentItemForecasts.slice(0, 6)}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#7D6452"
                  fontSize={11}
                  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
                />
                <YAxis type="category" dataKey="menu_item" width={115} stroke="#4E3728" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="predictedDemand" fill="#5C3A21" radius={[0, 2, 2, 0]} name="Predicted Units" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Upcoming Rush Periods & Active Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard
          title="Upcoming Rush & Event Periods"
          subtitle="Next 7 days high-traffic or event-driven service slots"
          action={<Layers className="w-4 h-4 text-[#6E4F3A]" />}
        >
          {upcomingRushSlots.length === 0 ? (
            <div className="text-xs text-[#6E4F3A] py-4">No high-rush periods detected in upcoming window.</div>
          ) : (
            <div className="divide-y divide-[#EAE0D3]">
              {upcomingRushSlots.map((slot) => (
                <div
                  key={`${slot.date}-${slot.time_period}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#1E130D]">
                      {slot.date} · {slot.day_name} ({slot.time_period})
                    </div>
                    <div className="text-[11px] text-[#6E4F3A] mt-0.5">
                      Comparable avg {slot.historicalComparableAvg} → Forecast{' '}
                      <span className="text-[#3A2314] font-bold">{slot.predictedDemand}</span> (
                      {slot.demandGrowthPct >= 0 ? '+' : ''}
                      {slot.demandGrowthPct}%)
                    </div>
                  </div>
                  <RushBadge level={slot.rushLevel} score={slot.rushIntensityScore} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Priority Operational Alerts"
          subtitle="Top shortages, demand spikes, and wastage risks"
          action={
            <button
              onClick={() => setActivePage('risks')}
              className="text-xs text-[#6B4226] hover:text-[#2C1D14] font-semibold underline underline-offset-2"
            >
              Open Risk Console
            </button>
          }
        >
          {alerts.length === 0 ? (
            <div className="text-xs text-[#5C3A21] py-4">All inventory and demand thresholds are nominal.</div>
          ) : (
            <div className="space-y-2.5">
              {alerts.slice(0, 5).map((al) => (
                <div
                  key={al.id}
                  className="bg-[#FAF7F2] border border-[#DFD3C3] rounded-sm px-3.5 py-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1E130D]">{al.title}</span>
                    <SeverityBadge severity={al.severity} />
                  </div>
                  <div className="text-[11px] font-mono text-[#4E3728]">{al.metricValue}</div>
                  <p className="text-[11px] text-[#6E4F3A] leading-snug">{al.recommendedAction}</p>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};
