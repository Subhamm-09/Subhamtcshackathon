import React, { useMemo } from 'react';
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
import { KpiCard, RushBadge, SectionCard } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { MODEL_ARTIFACT } from '../engine/mlInference';

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFDF9',
  borderColor: '#CBB8A1',
  borderRadius: '2px',
  fontSize: '12px',
  color: '#1E130D',
};

export const DemandForecastPage: React.FC = () => {
  const {
    dataset,
    engineered,
    upcomingPeriodForecasts,
    historicalPeriodForecasts,
    backtestEffectiveness,
    selectedDate,
    contextOverrides,
    updateDateContext,
  } = useRushwise();

  const contextImpactData = useMemo(() => {
    if (!engineered) return [];
    const rows = engineered.periodRows.filter((r) => r.actual_sold !== null);
    const avg = (arr: typeof rows) =>
      arr.length > 0 ? Math.round(arr.reduce((a, b) => a + (b.actual_sold ?? 0), 0) / arr.length) : 0;

    return [
      {
        factor: 'Weekday Avg',
        Lunch: avg(rows.filter((r) => r.time_period === 'Lunch' && r.is_weekend === 0)),
        Dinner: avg(rows.filter((r) => r.time_period === 'Dinner' && r.is_weekend === 0)),
      },
      {
        factor: 'Weekend Avg',
        Lunch: avg(rows.filter((r) => r.time_period === 'Lunch' && r.is_weekend === 1)),
        Dinner: avg(rows.filter((r) => r.time_period === 'Dinner' && r.is_weekend === 1)),
      },
      {
        factor: 'Promotion',
        Lunch: avg(rows.filter((r) => r.time_period === 'Lunch' && r.is_promotion === 1)),
        Dinner: avg(rows.filter((r) => r.time_period === 'Dinner' && r.is_promotion === 1)),
      },
      {
        factor: 'Holiday',
        Lunch: avg(rows.filter((r) => r.time_period === 'Lunch' && r.is_holiday === 1)),
        Dinner: avg(rows.filter((r) => r.time_period === 'Dinner' && r.is_holiday === 1)),
      },
      {
        factor: 'Festival/Event',
        Lunch: avg(rows.filter((r) => r.time_period === 'Lunch' && r.is_festival_or_event === 1)),
        Dinner: avg(rows.filter((r) => r.time_period === 'Dinner' && r.is_festival_or_event === 1)),
      },
    ];
  }, [engineered]);

  const upcomingDailyChart = useMemo(() => {
    const map = new Map<
      string,
      { date: string; day: string; Lunch: number; Dinner: number; Total: number; Lower: number; Upper: number }
    >();
    upcomingPeriodForecasts.forEach((p) => {
      const entry = map.get(p.date) ?? {
        date: p.date.slice(5),
        day: p.day_name.slice(0, 3),
        Lunch: 0,
        Dinner: 0,
        Total: 0,
        Lower: 0,
        Upper: 0,
      };
      if (p.time_period === 'Lunch') entry.Lunch = p.predictedDemand;
      else entry.Dinner = p.predictedDemand;
      entry.Total += p.predictedDemand;
      entry.Lower += p.lowerBound;
      entry.Upper += p.upperBound;
      map.set(p.date, entry);
    });
    return Array.from(map.values());
  }, [upcomingPeriodForecasts]);

  const featureImportances = useMemo(() => {
    return MODEL_ARTIFACT.explainability.period_permutation_importance.slice(0, 8).map((f) => ({
      feature: f.feature.replace(/_/g, ' '),
      importance: Number((f.importance * 100).toFixed(2)),
    }));
  }, []);

  if (!dataset || !engineered) return null;

  const rfM = MODEL_ARTIFACT.metrics.period_rf;
  const wmaM = MODEL_ARTIFACT.metrics.period_wma;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="RF Period MAE (Test)"
          value={`${rfM.mae} units`}
          sublabel={`vs WMA Baseline MAE ${wmaM.mae} units (−${Math.round(((wmaM.mae - rfM.mae) / wmaM.mae) * 100)}% error)`}
          accent="emerald"
        />
        <KpiCard
          label="RF Period WAPE"
          value={`${rfM.wape_pct}%`}
          sublabel={`R² = ${rfM.r2} · RMSE = ${rfM.rmse} units`}
          accent="emerald"
        />
        <KpiCard
          label="Rush Classifier Accuracy"
          value={`${Math.round(MODEL_ARTIFACT.metrics.rush_classifier.accuracy * 100)}%`}
          sublabel={`Macro F1 = ${MODEL_ARTIFACT.metrics.rush_classifier.macro_f1} (3-class quantiles)`}
          accent="slate"
        />
        <KpiCard
          label="Chronological Test Window"
          value={`${MODEL_ARTIFACT.meta.test_days} days`}
          sublabel={`${MODEL_ARTIFACT.meta.chronological_split_date} → ${MODEL_ARTIFACT.meta.dataset_end}`}
          accent="slate"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="Upcoming 7-Day Daily & Period Forecast"
          subtitle="Lunch + Dinner stacked predictions with total uncertainty bounds"
          className="xl:col-span-2"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={upcomingDailyChart} margin={{ top: 10, right: 14, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" />
                <XAxis dataKey="date" stroke="#7D6452" fontSize={11} />
                <YAxis stroke="#7D6452" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="Lunch" stackId="a" fill="#A67C52" name="Lunch Forecast" />
                <Bar dataKey="Dinner" stackId="a" fill="#3A2314" radius={[2, 2, 0, 0]} name="Dinner Forecast" />
                <Line type="monotone" dataKey="Upper" stroke="#9C5B21" strokeDasharray="3 3" dot={false} name="Upper Bound" />
                <Line type="monotone" dataKey="Lower" stroke="#8B6B52" strokeDasharray="3 3" dot={false} name="Lower Bound" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Context Impact Breakdown"
          subtitle="Observed Lunch vs Dinner mean orders by calendar context"
          variant="parchment"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={contextImpactData} margin={{ top: 10, right: 10, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DDD0C0" />
                <XAxis dataKey="factor" stroke="#7D6452" fontSize={10} interval={0} angle={-15} textAnchor="end" height={48} />
                <YAxis stroke="#7D6452" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="Lunch" fill="#A67C52" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Dinner" fill="#3A2314" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="Chronological Validation: Actual vs RF vs WMA"
          subtitle="Out-of-sample daily demand comparison on the final 20% test split"
          className="xl:col-span-2"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={backtestEffectiveness?.periodComparison ?? []}
                margin={{ top: 10, right: 14, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} stroke="#7D6452" fontSize={11} />
                <YAxis stroke="#7D6452" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="actualSold"
                  fill="#C4B09B"
                  fillOpacity={0.25}
                  stroke="#8B5A3C"
                  strokeWidth={2}
                  name="Actual Sold"
                />
                <Line type="monotone" dataKey="rfPredicted" stroke="#2C1D14" strokeWidth={2.4} dot={false} name="Random Forest" />
                <Line
                  type="monotone"
                  dataKey="wmaPredicted"
                  stroke="#9C5B21"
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
          title="Validation Permutation Importance"
          subtitle="Measured RF accuracy drop when each feature is permuted on test split"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={featureImportances}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DACB" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#7D6452"
                  fontSize={11}
                  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
                />
                <YAxis type="category" dataKey="feature" width={125} stroke="#4E3728" fontSize={10} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="importance" fill="#5C3A21" radius={[0, 2, 2, 0]} name="Importance Score" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Upcoming 14-Period Forecast Schedule & Context Controls"
        subtitle="Toggle Holiday, Event, or Promotion on any upcoming date to verify real-time RF model response"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.12em]">
                <th className="py-2.5 px-3">Date & Day</th>
                <th className="py-2.5 px-3">Period</th>
                <th className="py-2.5 px-3">Context Controls</th>
                <th className="py-2.5 px-3 text-right">RF Forecast</th>
                <th className="py-2.5 px-3 text-right">Interval</th>
                <th className="py-2.5 px-3 text-right">WMA</th>
                <th className="py-2.5 px-3 text-right">Growth</th>
                <th className="py-2.5 px-3">Rush Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE0D3]">
              {upcomingPeriodForecasts.map((p) => {
                const ov = contextOverrides[p.date] ?? {};
                const promoOn = (ov.is_promotion ?? (p.is_promotion ? 1 : 0)) === 1;
                const eventOn = (ov.is_festival_or_event ?? (p.is_festival_or_event ? 1 : 0)) === 1;
                const holOn = (ov.is_holiday ?? (p.is_holiday ? 1 : 0)) === 1;

                return (
                  <tr
                    key={`${p.date}-${p.time_period}`}
                    className={p.date === selectedDate ? 'bg-[#F4EDE2]' : 'hover:bg-[#FAF7F2]'}
                  >
                    <td className="py-2.5 px-3 font-medium text-[#1E130D]">
                      {p.date} <span className="text-[#7D6452]">({p.day_name.slice(0, 3)})</span>
                    </td>
                    <td className="py-2.5 px-3 text-[#4E3728]">{p.time_period}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => updateDateContext(p.date, { is_promotion: promoOn ? 0 : 1 })}
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-medium border ${
                            promoOn
                              ? 'bg-[#3A2314] text-[#FFFDF9] border-[#241710]'
                              : 'bg-[#FFFFFF] text-[#7D6452] border-[#D8CBB8]'
                          }`}
                        >
                          Promo
                        </button>
                        <button
                          onClick={() => updateDateContext(p.date, { is_festival_or_event: eventOn ? 0 : 1 })}
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-medium border ${
                            eventOn
                              ? 'bg-[#9C5B21] text-[#FFFDF9] border-[#784314]'
                              : 'bg-[#FFFFFF] text-[#7D6452] border-[#D8CBB8]'
                          }`}
                        >
                          Event
                        </button>
                        <button
                          onClick={() => updateDateContext(p.date, { is_holiday: holOn ? 0 : 1 })}
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-medium border ${
                            holOn
                              ? 'bg-[#7A2E1D] text-[#FFFDF9] border-[#5B1F12]'
                              : 'bg-[#FFFFFF] text-[#7D6452] border-[#D8CBB8]'
                          }`}
                        >
                          Holiday
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1E130D]">
                      {p.predictedDemand}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#6E4F3A]">
                      {p.lowerBound}–{p.upperBound}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#7D6452]">{p.wmaPrediction}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono ${
                        p.demandGrowthPct >= 15 ? 'text-[#9C5B21] font-semibold' : 'text-[#4E3728]'
                      }`}
                    >
                      {p.demandGrowthPct >= 0 ? '+' : ''}
                      {p.demandGrowthPct}%
                    </td>
                    <td className="py-2.5 px-3">
                      <RushBadge level={p.rushLevel} score={p.rushIntensityScore} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 text-xs text-[#6E4F3A] flex flex-wrap justify-between gap-2 pt-3 border-t border-[#E6DACB]">
          <span>
            Historical test anomalies flagged by Isolation Forest + Z-score:{' '}
            <strong className="text-[#1E130D]">
              {historicalPeriodForecasts.filter((h) => h.anomalyDetected).length}
            </strong>{' '}
            out of {historicalPeriodForecasts.length} evaluated periods (ordinary weekends suppressed).
          </span>
          <span className="font-mono">
            Calibrated WMA weights: [{MODEL_ARTIFACT.wma_calibration.period.weights.join(', ')}]
          </span>
        </div>
      </SectionCard>
    </div>
  );
};
