import React from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard, RushBadge, SectionCard } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { DEFAULT_SIMULATION_PARAMS } from '../engine/simulationEngine';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFDF9',
  borderColor: '#CBB8A1',
  borderRadius: '2px',
  fontSize: '12px',
  color: '#1E130D',
};

export const SimulationLabPage: React.FC = () => {
  const { simulationParams, setSimulationParams, simulationResult } = useRushwise();

  if (!simulationResult) {
    return <div className="text-sm text-[#6E4F3A]">Load a dataset to run simulations.</div>;
  }

  const { baselinePeriod, simulatedPeriod, baselinePreps, simulatedPreps, summary } = simulationResult;

  const comparisonChartData = baselinePreps.map((bp, idx) => ({
    item: bp.menu_item.replace('Margherita ', 'M. '),
    BaselinePrep: bp.recommendedTargetStock,
    SimulatedPrep: simulatedPreps[idx]?.recommendedTargetStock ?? bp.recommendedTargetStock,
    SimulatedDemand: simulationResult.simulatedItems[idx]?.predictedDemand ?? bp.expectedDemand,
  }));

  const applyPreset = (preset: 'promo' | 'event' | 'crunch' | 'reset') => {
    if (preset === 'reset') {
      setSimulationParams(DEFAULT_SIMULATION_PARAMS);
    } else if (preset === 'promo') {
      setSimulationParams({
        promotionIntensity: 1.2,
        eventIntensity: 1,
        inventoryScalePct: 100,
        preparationBufferPct: 5,
        demandMultiplier: 1.15,
      });
    } else if (preset === 'event') {
      setSimulationParams({
        promotionIntensity: 1.0,
        eventIntensity: 3,
        inventoryScalePct: 90,
        preparationBufferPct: 10,
        demandMultiplier: 1.25,
      });
    } else if (preset === 'crunch') {
      setSimulationParams({
        promotionIntensity: 0,
        eventIntensity: 0,
        inventoryScalePct: 55,
        preparationBufferPct: -5,
        demandMultiplier: 1.0,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Simulated vs Baseline Demand"
          value={`${summary.simulatedDemand} units`}
          sublabel={`Original RF baseline: ${summary.baselineDemand} units (${
            summary.simulatedDemand >= summary.baselineDemand ? '+' : ''
          }${summary.simulatedDemand - summary.baselineDemand})`}
          accent="emerald"
        />
        <KpiCard
          label="Simulated Rush Score"
          value={`${simulatedPeriod.rushLevel} (${simulatedPeriod.rushIntensityScore}/100)`}
          sublabel={`Original model: ${baselinePeriod.rushLevel} (${baselinePeriod.rushIntensityScore}/100)`}
          accent={simulatedPeriod.rushLevel === 'HIGH' ? 'red' : 'emerald'}
        />
        <KpiCard
          label="Shortage & Wastage Delta"
          value={`${summary.shortageDeltaUnits >= 0 ? '+' : ''}${summary.shortageDeltaUnits} / ${
            summary.wastageDeltaUnits >= 0 ? '+' : ''
          }${summary.wastageDeltaUnits} u`}
          sublabel={`Shortage Δ / Wastage Δ · Target ${summary.simulatedPrepTotal} vs ${summary.baselinePrepTotal}`}
          accent={summary.shortageDeltaUnits > 2 ? 'amber' : 'slate'}
        />
        <KpiCard
          label="Est. Net Margin Impact"
          value={`${summary.estimatedNetImpactInr >= 0 ? '+₹' : '-₹'}${Math.abs(
            summary.estimatedNetImpactInr
          ).toLocaleString()}`}
          sublabel="Net served margin minus expected wastage cost"
          accent={summary.estimatedNetImpactInr >= 0 ? 'emerald' : 'red'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="What-If Scenario Controls"
          subtitle="All models, Newsvendor targets & risks recalculate instantly in browser"
          action={<Sliders className="w-4 h-4 text-[#5C3A21]" />}
          variant="parchment"
        >
          <div className="flex flex-wrap gap-1.5 mb-4">
            <button
              onClick={() => applyPreset('promo')}
              className="px-2.5 py-1 rounded-sm text-[11px] font-semibold bg-[#3A2314] text-[#FFFDF9]"
            >
              Flash Promo
            </button>
            <button
              onClick={() => applyPreset('event')}
              className="px-2.5 py-1 rounded-sm text-[11px] font-semibold bg-[#9C5B21] text-[#FFFDF9]"
            >
              Local Festival Surge
            </button>
            <button
              onClick={() => applyPreset('crunch')}
              className="px-2.5 py-1 rounded-sm text-[11px] font-semibold bg-[#7A2E1D] text-[#FFFDF9]"
            >
              Low Stock Crunch
            </button>
            <button
              onClick={() => applyPreset('reset')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[11px] font-semibold bg-[#FFFFFF] text-[#4E3728] border border-[#CBB8A1]"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#4E3728] font-medium">Promotion Intensity</span>
                <span className="font-mono font-bold text-[#1E130D]">{simulationParams.promotionIntensity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.1}
                value={simulationParams.promotionIntensity}
                onChange={(e) =>
                  setSimulationParams((p) => ({ ...p, promotionIntensity: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#4E3728] font-medium">Event / Festival Intensity (0–3)</span>
                <span className="font-mono font-bold text-[#9C5B21]">Level {simulationParams.eventIntensity}</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={1}
                value={simulationParams.eventIntensity}
                onChange={(e) =>
                  setSimulationParams((p) => ({ ...p, eventIntensity: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#4E3728] font-medium">Available Opening Inventory Scale</span>
                <span className="font-mono font-bold text-[#4E3728]">{simulationParams.inventoryScalePct}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={5}
                value={simulationParams.inventoryScalePct}
                onChange={(e) =>
                  setSimulationParams((p) => ({ ...p, inventoryScalePct: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#4E3728] font-medium">Kitchen Preparation Buffer</span>
                <span className="font-mono font-bold text-[#1E130D]">
                  {simulationParams.preparationBufferPct >= 0 ? '+' : ''}
                  {simulationParams.preparationBufferPct}%
                </span>
              </div>
              <input
                type="range"
                min={-20}
                max={30}
                step={2}
                value={simulationParams.preparationBufferPct}
                onChange={(e) =>
                  setSimulationParams((p) => ({ ...p, preparationBufferPct: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#4E3728] font-medium">Expected Demand Multiplier</span>
                <span className="font-mono font-bold text-[#1E130D]">{simulationParams.demandMultiplier.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.6}
                step={0.05}
                value={simulationParams.demandMultiplier}
                onChange={(e) =>
                  setSimulationParams((p) => ({ ...p, demandMultiplier: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Preparation Strategy Comparison"
          subtitle="Original Model Target Stock vs Simulated Scenario Target Stock"
          action={<RushBadge level={simulatedPeriod.rushLevel} score={simulatedPeriod.rushIntensityScore} />}
          className="xl:col-span-2"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" />
                <XAxis dataKey="item" stroke="#7D6452" fontSize={10} interval={0} angle={-15} textAnchor="end" height={46} />
                <YAxis stroke="#7D6452" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="BaselinePrep" fill="#C4B09B" radius={[2, 2, 0, 0]} name="Original Target Q*" />
                <Bar dataKey="SimulatedPrep" fill="#3A2314" radius={[2, 2, 0, 0]} name="Simulated Target Q*" />
                <Bar dataKey="SimulatedDemand" fill="#9C5B21" radius={[2, 2, 0, 0]} name="Simulated Demand" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Item-Level Simulation Matrix"
        subtitle="Clear separation between original model predictions and interactive simulation output"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.1em]">
                <th className="py-2.5 px-3">Menu Item</th>
                <th className="py-2.5 px-3 text-right">Orig Demand</th>
                <th className="py-2.5 px-3 text-right">Sim Demand</th>
                <th className="py-2.5 px-3 text-right">Orig Prep Q*</th>
                <th className="py-2.5 px-3 text-right">Sim Prep Q*</th>
                <th className="py-2.5 px-3 text-right">Sim Add'l Prep</th>
                <th className="py-2.5 px-3 text-right">Sim Short Risk</th>
                <th className="py-2.5 px-3 text-right">Sim Waste Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE0D3]">
              {simulatedPreps.map((sp, idx) => {
                const bp = baselinePreps[idx];
                return (
                  <tr key={sp.menu_item} className="hover:bg-[#FAF7F2]">
                    <td className="py-2 px-3 font-semibold text-[#1E130D]">{sp.menu_item}</td>
                    <td className="py-2 px-3 text-right font-mono text-[#7D6452]">{bp.expectedDemand}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-[#9C5B21]">
                      {sp.expectedDemand}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-[#7D6452]">{bp.recommendedTargetStock}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-[#1E130D]">
                      {sp.recommendedTargetStock}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-[#4E3728]">{sp.additionalToPrepare}</td>
                    <td className="py-2 px-3 text-right font-mono text-[#9C5B21]">{sp.shortageRiskPct}%</td>
                    <td className="py-2 px-3 text-right font-mono text-[#6E4F3A]">{sp.wastageRiskPct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};
