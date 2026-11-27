import React, { useMemo, useState } from 'react';
import { Printer, RotateCcw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard, RiskBadge, SectionCard } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { computePrepTradeoffCurve } from '../engine/kitchenOptimizer';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFDF9',
  borderColor: '#CBB8A1',
  borderRadius: '2px',
  fontSize: '12px',
  color: '#1E130D',
};

export const KitchenPlannerPage: React.FC = () => {
  const {
    prepRecommendations,
    currentItemForecasts,
    updateInventoryItem,
    resetInventoryDefaults,
    wastageIntel,
    selectedDate,
    selectedPeriod,
  } = useRushwise();

  const [selectedTradeoffItem, setSelectedTradeoffItem] = useState<string>('');

  const activeItemName =
    selectedTradeoffItem && currentItemForecasts.some((i) => i.menu_item === selectedTradeoffItem)
      ? selectedTradeoffItem
      : currentItemForecasts[0]?.menu_item ?? '';

  const tradeoffData = useMemo(() => {
    const fc = currentItemForecasts.find((i) => i.menu_item === activeItemName);
    const rec = prepRecommendations.find((p) => p.menu_item === activeItemName);
    if (!fc || !rec) return [];
    return computePrepTradeoffCurve(fc, rec.recommendedTargetStock);
  }, [currentItemForecasts, prepRecommendations, activeItemName]);

  const totalExpectedDemand = prepRecommendations.reduce((a, b) => a + b.expectedDemand, 0);
  const totalAdditionalPrep = prepRecommendations.reduce((a, b) => a + b.additionalToPrepare, 0);
  const totalTargetStock = prepRecommendations.reduce((a, b) => a + b.recommendedTargetStock, 0);
  const totalAvail = prepRecommendations.reduce((a, b) => a + b.availableInventory, 0);

  return (
    <div className="space-y-6">
      <div className="hidden print-only border-b-2 border-[#2C1D14] pb-3 mb-4">
        <h1 className="font-editorial text-xl font-bold text-[#1E130D]">
          RUSHWISE — Kitchen Preparation Sheet
        </h1>
        <p className="text-sm text-[#4E3728]">
          Service Date: {selectedDate} · Period: {selectedPeriod} · Generated locally by Newsvendor Optimizer
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <KpiCard
          label="Total Expected Demand"
          value={`${totalExpectedDemand} units`}
          sublabel={`${prepRecommendations.length} menu items for ${selectedPeriod}`}
          accent="slate"
        />
        <KpiCard
          label="Newsvendor Target Stock (Q*)"
          value={`${totalTargetStock} units`}
          sublabel="Balances underage (stockout) vs overage (waste) cost"
          accent="emerald"
        />
        <KpiCard
          label="Additional Prep Required"
          value={`${totalAdditionalPrep} units`}
          sublabel={`Current usable stock: ${totalAvail} units`}
          accent={totalAdditionalPrep > 0 ? 'amber' : 'emerald'}
        />
        <KpiCard
          label="Historical Kitchen Wastage"
          value={`${wastageIntel?.overallWastageRatePct ?? 0}%`}
          sublabel={`${wastageIntel?.totalUnsold.toLocaleString() ?? 0} unsold / ${wastageIntel?.totalPrepared.toLocaleString() ?? 0} prepared`}
          accent="slate"
        />
      </div>

      <SectionCard
        title="Newsvendor Kitchen Preparation Schedule"
        subtitle="Edit available inventory inline to immediately recalculate optimal batch prep, start times, and risk"
        action={
          <div className="flex items-center gap-2 no-print">
            <button
              onClick={resetInventoryDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium bg-[#FAF7F2] border border-[#CBB8A1] text-[#4E3728] hover:text-[#1E130D]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Stock
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold bg-[#3A2314] text-[#FFFDF9] hover:bg-[#241710]"
            >
              <Printer className="w-3.5 h-3.5" /> Print Prep Report
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.12em]">
                <th className="py-2.5 px-3">Menu Item</th>
                <th className="py-2.5 px-3 text-right">Expected Demand</th>
                <th className="py-2.5 px-3 text-right">Available Inventory</th>
                <th className="py-2.5 px-3 text-right">Target Q*</th>
                <th className="py-2.5 px-3 text-right">Prepare Qty</th>
                <th className="py-2.5 px-3 text-right">Prep Time</th>
                <th className="py-2.5 px-3">Start Time</th>
                <th className="py-2.5 px-3 text-right">Shortage Risk</th>
                <th className="py-2.5 px-3 text-right">Wastage Risk</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE0D3]">
              {prepRecommendations.map((rec) => (
                <tr key={rec.menu_item} className="hover:bg-[#FAF7F2]">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#1E130D]">{rec.menu_item}</div>
                    <div className="text-[10px] text-[#7D6452] font-mono">
                      CR {(rec.criticalRatio * 100).toFixed(0)}% · Cu ₹{rec.underageCost} / Co ₹{rec.overageCost}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#1E130D]">
                    {rec.expectedDemand}
                    <div className="text-[10px] text-[#7D6452]">
                      ({rec.lowerBound}–{rec.upperBound})
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      min={0}
                      max={999}
                      aria-label={`Available inventory for ${rec.menu_item}`}
                      value={rec.availableInventory}
                      onChange={(e) => updateInventoryItem(rec.menu_item, Number(e.target.value) || 0)}
                      className="w-20 text-right font-mono bg-[#FAF7F2] border border-[#CBB8A1] focus:border-[#3A2314] rounded-sm px-2 py-1 text-[#1E130D] focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#4E3728]">
                    {rec.recommendedTargetStock}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-[#3A2314] text-sm">
                    {rec.additionalToPrepare}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#4E3728]">
                    {rec.preparationTimeMinutes} min
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[#1E130D]">{rec.estimatedPrepStartTime}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#9C5B21]">
                    {rec.shortageRiskPct}%
                    <div className="text-[10px] text-[#7D6452]">~{rec.expectedShortageUnits}u</div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#6E4F3A]">
                    {rec.wastageRiskPct}%
                    <div className="text-[10px] text-[#7D6452]">~{rec.expectedWastageUnits}u</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <RiskBadge risk={rec.riskCategory} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-[#E6DACB]">
          {prepRecommendations.slice(0, 4).map((rec) => (
            <div key={rec.menu_item} className="texture-parchment border border-[#D8CBB8] rounded-sm p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#1E130D] mb-1">
                <span>{rec.menu_item}</span>
                <span className="font-mono text-[#3A2314]">+{rec.additionalToPrepare} units</span>
              </div>
              <p className="text-[11px] text-[#4E3728] leading-relaxed">{rec.explanation}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 no-print">
        <SectionCard
          title="Prep Quantity vs Expected Wastage & Shortage"
          subtitle="Analytical Newsvendor risk curve for selected item"
          action={
            <select
              value={activeItemName}
              onChange={(e) => setSelectedTradeoffItem(e.target.value)}
              className="bg-[#FAF7F2] border border-[#CBB8A1] rounded-sm px-2.5 py-1 text-xs text-[#1E130D]"
            >
              {currentItemForecasts.map((it) => (
                <option key={it.menu_item} value={it.menu_item}>
                  {it.menu_item}
                </option>
              ))}
            </select>
          }
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={tradeoffData} margin={{ top: 10, right: 14, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" />
                <XAxis dataKey="prepQty" stroke="#7D6452" fontSize={11} />
                <YAxis stroke="#7D6452" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line
                  type="monotone"
                  dataKey="expectedWastage"
                  stroke="#9C5B21"
                  strokeWidth={2.2}
                  name="Expected Wastage (units)"
                />
                <Line
                  type="monotone"
                  dataKey="expectedShortage"
                  stroke="#7A2E1D"
                  strokeWidth={2.2}
                  name="Expected Shortage (units)"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Wastage Intelligence by Menu Item"
          subtitle="Historical Wastage Rate = Unsold / Prepared × 100 (capped safety buffers applied)"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={wastageIntel?.byItem ?? []}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#7D6452"
                  fontSize={11}
                  unit="%"
                  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
                />
                <YAxis type="category" dataKey="menu_item" width={115} stroke="#4E3728" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="wastageRatePct" fill="#8B5A3C" radius={[0, 2, 2, 0]} name="Wastage Rate %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
