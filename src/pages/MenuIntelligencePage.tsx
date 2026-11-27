import React, { useMemo, useState } from 'react';
import { Filter, Flame, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard, SectionCard } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { ItemForecast } from '../types/rushwise';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFDF9',
  borderColor: '#CBB8A1',
  borderRadius: '2px',
  fontSize: '12px',
  color: '#1E130D',
};

export const MenuIntelligencePage: React.FC = () => {
  const {
    currentItemForecasts,
    engineered,
    selectedPeriod,
    setSelectedPeriod,
    selectedDate,
  } = useRushwise();

  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [demandLevelFilter, setDemandLevelFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [highGrowthOnly, setHighGrowthOnly] = useState<boolean>(false);
  const [selectedItem, setSelectedItem] = useState<ItemForecast | null>(null);

  const filteredItems = useMemo(() => {
    return currentItemForecasts.filter((it) => {
      if (categoryFilter !== 'ALL' && it.item_category !== categoryFilter) return false;
      if (highGrowthOnly && it.demandGrowthPct < 15) return false;
      if (demandLevelFilter === 'HIGH' && it.predictedDemand < 65) return false;
      if (demandLevelFilter === 'MEDIUM' && (it.predictedDemand < 30 || it.predictedDemand >= 65)) return false;
      if (demandLevelFilter === 'LOW' && it.predictedDemand >= 30) return false;
      return true;
    });
  }, [currentItemForecasts, categoryFilter, demandLevelFilter, highGrowthOnly]);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    currentItemForecasts.forEach((it) => {
      map.set(it.item_category, (map.get(it.item_category) ?? 0) + it.predictedDemand);
    });
    return Array.from(map.entries())
      .map(([category, demand]) => ({ category, demand }))
      .sort((a, b) => b.demand - a.demand);
  }, [currentItemForecasts]);

  const activeInspection = selectedItem ?? filteredItems[0] ?? currentItemForecasts[0] ?? null;
  const spikeItems = currentItemForecasts.filter((i) => i.spikeStatus === 'SPIKE' || i.spikeStatus === 'ELEVATED');
  const topItem = currentItemForecasts[0];
  const avgConfidence = currentItemForecasts.length
    ? Math.round(currentItemForecasts.reduce((a, b) => a + b.confidencePct, 0) / currentItemForecasts.length)
    : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Top Kitchen Priority"
          value={topItem ? topItem.menu_item : '—'}
          sublabel={topItem ? `${topItem.predictedDemand} units (${topItem.item_category})` : ''}
          accent="emerald"
          icon={<Flame className="w-4 h-4" />}
        />
        <KpiCard
          label="Total Menu Units Forecast"
          value={currentItemForecasts.reduce((a, b) => a + b.predictedDemand, 0)}
          sublabel={`${currentItemForecasts.length} active SKUs · ${selectedPeriod} (${selectedDate})`}
          accent="slate"
        />
        <KpiCard
          label="Spikes / Elevated Items"
          value={spikeItems.length}
          sublabel={
            spikeItems.length > 0
              ? spikeItems.map((s) => s.menu_item).slice(0, 2).join(', ')
              : 'All items within normal band'
          }
          accent={spikeItems.length > 0 ? 'amber' : 'emerald'}
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <KpiCard
          label="Mean Item Confidence"
          value={`${avgConfidence}%`}
          sublabel="Calibrated by history depth & residual spread"
          accent="emerald"
        />
      </div>

      <SectionCard
        title="Menu Priority & Demand Filters"
        subtitle="Filter ranked SKU forecasts by category, volume tier, period, and growth surge"
        action={<Filter className="w-4 h-4 text-[#6E4F3A]" />}
        variant="parchment"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#4E3728] font-medium">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#FFFFFF] border border-[#CBB8A1] rounded-sm px-2.5 py-1.5 text-xs text-[#1E130D]"
            >
              <option value="ALL">All Categories</option>
              {(engineered?.categories ?? []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#4E3728] font-medium">Demand Tier:</span>
            <select
              value={demandLevelFilter}
              onChange={(e) => setDemandLevelFilter(e.target.value as typeof demandLevelFilter)}
              className="bg-[#FFFFFF] border border-[#CBB8A1] rounded-sm px-2.5 py-1.5 text-xs text-[#1E130D]"
            >
              <option value="ALL">All Levels</option>
              <option value="HIGH">High Volume (≥ 65)</option>
              <option value="MEDIUM">Medium Volume (30–64)</option>
              <option value="LOW">Low Volume (&lt; 30)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#4E3728] font-medium">Period:</span>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value as 'Lunch' | 'Dinner')}
              className="bg-[#FFFFFF] border border-[#CBB8A1] rounded-sm px-2.5 py-1.5 text-xs text-[#1E130D]"
            >
              <option value="Lunch">Lunch</option>
              <option value="Dinner">Dinner</option>
            </select>
          </div>

          <button
            onClick={() => setHighGrowthOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-sm text-xs font-semibold border transition-colors ${
              highGrowthOnly
                ? 'bg-[#9C5B21] text-[#FFFDF9] border-[#784314]'
                : 'bg-[#FFFFFF] text-[#4E3728] border-[#CBB8A1] hover:border-[#8B6B52]'
            }`}
          >
            High-Growth Items Only (≥ +15%)
          </button>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="Item-Level Demand Ranking"
          subtitle="Click any item to inspect its model explanation and uncertainty interval"
          className="xl:col-span-2"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.08em]">
                  <th className="py-2.5 px-2">Rank</th>
                  <th className="py-2.5 px-2">Menu Item</th>
                  <th className="py-2.5 px-2">Category</th>
                  <th className="py-2.5 px-2 text-right">Predicted</th>
                  <th className="py-2.5 px-2 text-right">Hist Avg</th>
                  <th className="py-2.5 px-2 text-right">Growth</th>
                  <th className="py-2.5 px-2 text-right">Confidence</th>
                  <th className="py-2.5 px-2">Spike Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE0D3]">
                {filteredItems.map((it, idx) => {
                  const spikeCls =
                    it.spikeStatus === 'SPIKE'
                      ? 'bg-[#7A2E1D] text-[#FFF9F4] border-[#5B1F12]'
                      : it.spikeStatus === 'ELEVATED'
                      ? 'bg-[#F5E4D3] text-[#7C4418] border-[#C78F5E]'
                      : it.spikeStatus === 'LOW'
                      ? 'bg-[#FFFFFF] text-[#7D6452] border-[#D8CBB8]'
                      : 'bg-[#F4EDE2] text-[#3A2314] border-[#CBB8A1]';

                  return (
                    <tr
                      key={it.menu_item}
                      onClick={() => setSelectedItem(it)}
                      className={`cursor-pointer transition-colors ${
                        activeInspection?.menu_item === it.menu_item
                          ? 'bg-[#EFE4D4]'
                          : 'hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <td className="py-2.5 px-2 font-mono text-[#7D6452]">#{idx + 1}</td>
                      <td className="py-2.5 px-2 font-semibold text-[#1E130D]">{it.menu_item}</td>
                      <td className="py-2.5 px-2 text-[#6E4F3A]">{it.item_category}</td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-[#1E130D]">
                        {it.predictedDemand}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#4E3728]">{it.historicalAvg}</td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono ${
                          it.demandGrowthPct >= 15
                            ? 'text-[#9C5B21] font-semibold'
                            : it.demandGrowthPct < 0
                            ? 'text-[#7D6452]'
                            : 'text-[#3A2314]'
                        }`}
                      >
                        {it.demandGrowthPct >= 0 ? '+' : ''}
                        {it.demandGrowthPct}%
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#4E3728]">
                        {it.confidencePct}% ({it.confidenceLabel})
                      </td>
                      <td className="py-2.5 px-2">
                        <span className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold border ${spikeCls}`}>
                          {it.spikeStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <div className="space-y-4">
          <SectionCard title="Category Demand Distribution" subtitle="Total projected units by category">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" />
                  <XAxis dataKey="category" stroke="#7D6452" fontSize={10} interval={0} angle={-18} textAnchor="end" height={45} />
                  <YAxis stroke="#7D6452" fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="demand" radius={[2, 2, 0, 0]} name="Predicted Units">
                    {categoryChartData.map((_, i) => (
                      <Cell key={i} fill={i === 0 ? '#3A2314' : i === 1 ? '#6B4226' : '#A67C52'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          {activeInspection && (
            <SectionCard
              title={`Item Rationale: ${activeInspection.menu_item}`}
              subtitle={`${activeInspection.item_category} · ${activeInspection.time_period}`}
              variant="parchment"
            >
              <p className="font-editorial text-xs text-[#1E130D] leading-relaxed bg-[#FFFFFF] border-l-4 border-[#3A2314] p-3">
                {activeInspection.explanation}
              </p>
              <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                <div className="bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-2">
                  <span className="text-[#7D6452] block text-[10px] uppercase">Prediction Band</span>
                  <span className="font-mono font-semibold text-[#1E130D]">
                    {activeInspection.lowerBound} – {activeInspection.upperBound} units
                  </span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-2">
                  <span className="text-[#7D6452] block text-[10px] uppercase">WMA Baseline</span>
                  <span className="font-mono font-semibold text-[#1E130D]">{activeInspection.wmaPrediction} units</span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-2">
                  <span className="text-[#7D6452] block text-[10px] uppercase">7d Wastage Rate</span>
                  <span className="font-mono font-semibold text-[#9C5B21]">{activeInspection.histWastageRatePct}%</span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-2">
                  <span className="text-[#7D6452] block text-[10px] uppercase">Z-Score Deviation</span>
                  <span className="font-mono font-semibold text-[#1E130D]">{activeInspection.zScore}σ</span>
                </div>
              </div>
              {activeInspection.actualSold !== null && (
                <div className="mt-2.5 text-xs bg-[#3A2314] text-[#FFFDF9] rounded-sm p-2 flex justify-between">
                  <span>Historical Actual Sold</span>
                  <span className="font-mono font-bold">{activeInspection.actualSold} units</span>
                </div>
              )}
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
};
