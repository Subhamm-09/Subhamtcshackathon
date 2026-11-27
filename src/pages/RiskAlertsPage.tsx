import React, { useMemo, useState } from 'react';
import { AlertOctagon, AlertTriangle, ShieldAlert, TrendingDown } from 'lucide-react';
import { KpiCard, RiskBadge, SectionCard, SeverityBadge } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { AlertCategory, AlertSeverity } from '../types/rushwise';

export const RiskAlertsPage: React.FC = () => {
  const { alerts, prepRecommendations, wastageIntel, currentPeriodForecast } = useRushwise();
  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AlertCategory>('ALL');

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      return true;
    });
  }, [alerts, severityFilter, categoryFilter]);

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;
  const highCount = alerts.filter((a) => a.severity === 'HIGH').length;
  const spikeCount = alerts.filter((a) => a.category === 'DEMAND_SPIKE').length;
  const highWasteItems = (wastageIntel?.byItem ?? []).filter((w) => w.wastageRatePct >= 9.5);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Critical Shortages"
          value={criticalCount}
          sublabel="Forecast interval exceeds available stock"
          accent={criticalCount > 0 ? 'red' : 'emerald'}
          icon={<AlertOctagon className="w-4 h-4" />}
        />
        <KpiCard
          label="High-Priority Alerts"
          value={highCount}
          sublabel="Stockout risks, rush periods & spikes"
          accent={highCount > 0 ? 'amber' : 'emerald'}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <KpiCard
          label="Demand Spike Alerts"
          value={spikeCount}
          sublabel={
            currentPeriodForecast?.anomalyDetected
              ? `Period anomaly: ${currentPeriodForecast.anomalyDirection} (Z=${currentPeriodForecast.anomalyZScore})`
              : 'No false alerts on ordinary weekends'
          }
          accent={spikeCount > 0 ? 'amber' : 'slate'}
          icon={<ShieldAlert className="w-4 h-4" />}
        />
        <KpiCard
          label="High-Wastage SKUs"
          value={highWasteItems.length}
          sublabel="Items with ≥ 9.5% historical unsold rate"
          accent="slate"
          icon={<TrendingDown className="w-4 h-4" />}
        />
      </div>

      <SectionCard
        title="Operational Risk & Alert Feed"
        subtitle="Every alert includes quantitative evidence, model rationale, and recommended kitchen action"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'CRITICAL', 'HIGH', 'MODERATE', 'INFO'] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold border transition-colors ${
                  severityFilter === sev
                    ? 'bg-[#3A2314] text-[#FFFDF9] border-[#241710]'
                    : 'bg-[#FFFFFF] text-[#4E3728] border-[#CBB8A1] hover:border-[#8B6B52]'
                }`}
              >
                {sev}
              </button>
            ))}
            <select
              aria-label="Filter alert category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | AlertCategory)}
              className="bg-[#FFFFFF] border border-[#CBB8A1] rounded-sm px-2.5 py-1 text-xs text-[#1E130D]"
            >
              <option value="ALL">All Categories</option>
              <option value="CRITICAL_SHORTAGE">Critical Shortages</option>
              <option value="STOCKOUT_RISK">Potential Stockouts</option>
              <option value="DEMAND_SPIKE">Demand Spikes</option>
              <option value="UNUSUAL_PATTERN">Unusual Patterns</option>
              <option value="HIGH_WASTAGE">High-Wastage Products</option>
              <option value="UNRELIABLE_FORECAST">Unreliable Forecasts</option>
            </select>
          </div>
        }
      >
        {filteredAlerts.length === 0 ? (
          <div className="text-xs text-[#6E4F3A] py-6 text-center bg-[#FAF7F2] border border-[#DFD3C3] rounded-sm">
            No alerts match the selected severity and category filters.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAlerts.map((al) => (
              <div
                key={al.id}
                className="bg-[#FAF7F2] border border-[#D8CBB8] rounded-sm p-4 flex flex-col md:flex-row md:items-start justify-between gap-3"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={al.severity} />
                    <span className="text-[10px] font-mono text-[#7D6452] uppercase tracking-[0.1em]">
                      {al.category.replace('_', ' ')}
                    </span>
                    <span className="font-editorial text-sm font-bold text-[#1E130D]">{al.title}</span>
                  </div>
                  <p className="text-xs text-[#4E3728] leading-relaxed">{al.explanation}</p>
                  <div className="text-xs text-[#3A2314] font-semibold">
                    Recommended Action:{' '}
                    <span className="text-[#4E3728] font-normal">{al.recommendedAction}</span>
                  </div>
                </div>
                <div className="md:text-right shrink-0">
                  <div className="text-xs font-mono font-semibold text-[#1E130D] bg-[#FFFFFF] border border-[#CBB8A1] rounded-sm px-2.5 py-1">
                    {al.metricValue}
                  </div>
                  <div className="text-[11px] text-[#7D6452] mt-1">
                    {al.date} · {al.time_period}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard
          title="Item Risk Matrix (Current Service)"
          subtitle="Post-prep residual risk and pre-prep operational risk categories"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.1em]">
                  <th className="py-2 px-2.5">Item</th>
                  <th className="py-2 px-2.5 text-right">Demand</th>
                  <th className="py-2 px-2.5 text-right">Stock</th>
                  <th className="py-2 px-2.5 text-right">Exp Short</th>
                  <th className="py-2 px-2.5 text-right">Short %</th>
                  <th className="py-2 px-2.5 text-right">Waste %</th>
                  <th className="py-2 px-2.5">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE0D3]">
                {prepRecommendations.map((p) => (
                  <tr key={p.menu_item} className="hover:bg-[#FAF7F2]">
                    <td className="py-2 px-2.5 font-semibold text-[#1E130D]">{p.menu_item}</td>
                    <td className="py-2 px-2.5 text-right font-mono">{p.expectedDemand}</td>
                    <td className="py-2 px-2.5 text-right font-mono">{p.availableInventory}</td>
                    <td className="py-2 px-2.5 text-right font-mono text-[#9C5B21]">{p.expectedShortageUnits}</td>
                    <td className="py-2 px-2.5 text-right font-mono">{p.shortageRiskPct}%</td>
                    <td className="py-2 px-2.5 text-right font-mono">{p.wastageRiskPct}%</td>
                    <td className="py-2 px-2.5">
                      <RiskBadge risk={p.riskCategory} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="Historical Overproduction & Wastage Watchlist"
          subtitle="Ranked by Wastage Rate = Unsold / Prepared × 100 and demand instability (CV)"
          variant="parchment"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.1em]">
                  <th className="py-2 px-2.5">Menu Item</th>
                  <th className="py-2 px-2.5 text-right">Wastage Rate</th>
                  <th className="py-2 px-2.5 text-right">Total Unsold</th>
                  <th className="py-2 px-2.5 text-right">Waste Flags</th>
                  <th className="py-2 px-2.5 text-right">Demand CV</th>
                  <th className="py-2 px-2.5 text-right">Risk Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD0C0]">
                {(wastageIntel?.byItem ?? []).map((w) => (
                  <tr key={w.menu_item} className="hover:bg-[#FFFFFF]/60">
                    <td className="py-2 px-2.5 font-semibold text-[#1E130D]">{w.menu_item}</td>
                    <td className="py-2 px-2.5 text-right font-mono text-[#9C5B21] font-semibold">
                      {w.wastageRatePct}%
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono text-[#4E3728]">{w.totalUnsold}</td>
                    <td className="py-2 px-2.5 text-right font-mono text-[#4E3728]">{w.wasteFlagCount}</td>
                    <td className="py-2 px-2.5 text-right font-mono text-[#4E3728]">{w.demandCV}</td>
                    <td className="py-2 px-2.5 text-right font-mono font-bold text-[#1E130D]">
                      {w.wastageRiskScore}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
