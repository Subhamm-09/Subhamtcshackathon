import {
  AlertItem,
  ItemForecast,
  PeriodForecast,
  PreparationRow,
  PrepRecommendation,
  RiskCategory,
  TimePeriod,
  WastageItemStat,
} from '../types/rushwise';

export interface ItemEconomics {
  underageCost: number; // Margin lost per unmet unit (INR)
  overageCost: number; // Ingredient/prep waste cost per unsold unit (INR)
}

const DEFAULT_ITEM_ECONOMICS: Record<string, ItemEconomics> = {
  'Classic Burger': { underageCost: 96, overageCost: 50 },
  'Veg Burger': { underageCost: 84, overageCost: 44 },
  'Margherita Pizza': { underageCost: 132, overageCost: 70 },
  'Paneer Wrap': { underageCost: 92, overageCost: 48 },
  'French Fries': { underageCost: 60, overageCost: 30 },
  'Cold Coffee': { underageCost: 74, overageCost: 38 },
  'Veg Sandwich': { underageCost: 70, overageCost: 36 },
  Brownie: { underageCost: 64, overageCost: 32 },
};

export function getItemEconomics(item: string): ItemEconomics {
  return DEFAULT_ITEM_ECONOMICS[item] ?? { underageCost: 80, overageCost: 40 };
}

/** Standard normal PDF */
export function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/** Standard normal CDF (Abramowitz & Stegun approximation, max error < 7.5e-8) */
export function normalCdf(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/** Inverse standard normal CDF (Acklam's rational approximation) */
export function normalQuantile(p: number): number {
  const clamped = Math.min(0.999, Math.max(0.001, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number;
  let r: number;

  if (clamped < pLow) {
    q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    q = clamped - 0.5;
    r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

function formatMinutesToClock(totalMins: number): string {
  const m = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mins = m % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;
}

export function estimatePrepStartTime(
  period: TimePeriod,
  prepTimeMinutes: number,
  additionalToPrepare: number
): string {
  if (additionalToPrepare <= 0) return 'Ready (No Prep)';
  // Lunch service opens 11:30 AM (690m); Dinner service opens 06:30 PM (1110m)
  const serviceStartMin = period === 'Lunch' ? 11 * 60 + 30 : 18 * 60 + 30;
  const batchLead = Math.min(28, Math.ceil(additionalToPrepare / 10) * 3);
  const startMin = serviceStartMin - (prepTimeMinutes + batchLead);
  return formatMinutesToClock(startMin);
}

export function computeExpectedLosses(mu: number, sigma: number, stock: number): {
  expectedShortage: number;
  expectedWastage: number;
  shortageProbPct: number;
  wastageProbPct: number;
} {
  const safeSigma = Math.max(sigma, 1.5);
  const z = (stock - mu) / safeSigma;
  const cdf = normalCdf(z);
  const pdf = normalPdf(z);

  const expectedShortage = Math.max(0, safeSigma * (pdf - z * (1 - cdf)));
  const expectedWastage = Math.max(0, safeSigma * (pdf + z * cdf));
  const shortageProbPct = Math.round((1 - cdf) * 100);
  const wastageProbPct = Math.round(cdf * 100);

  return {
    expectedShortage: Number(expectedShortage.toFixed(1)),
    expectedWastage: Number(expectedWastage.toFixed(1)),
    shortageProbPct,
    wastageProbPct,
  };
}

export function optimizeKitchenItem(
  forecast: ItemForecast,
  availableInventory: number,
  bufferPct = 0
): PrepRecommendation {
  const econ = getItemEconomics(forecast.menu_item);
  const cleanInv = Math.max(0, Math.round(availableInventory));

  // Wastage-aware overage cost penalty: high-wastage items receive moderately higher effective Co
  // so excessive overproduction is discouraged unless underage cost strongly dominates.
  const wastagePenaltyMultiplier =
    forecast.histWastageRatePct > 10.5 || forecast.histWasteFlags30d >= 6
      ? 1 + Math.min(0.18, (forecast.histWastageRatePct - 8.5) * 0.025)
      : 1.0;

  const effectiveCo = Number((econ.overageCost * wastagePenaltyMultiplier).toFixed(2));
  const criticalRatio = Number((econ.underageCost / (econ.underageCost + effectiveCo)).toFixed(3));

  const sigma = Math.max(forecast.residualStd, forecast.predictedDemand * 0.11, 2.0);
  const zOpt = normalQuantile(criticalRatio);
  const rawQStar = forecast.predictedDemand + zOpt * sigma;
  const bufferedQStar = rawQStar * (1 + bufferPct / 100);
  const recommendedTargetStock = Math.max(1, Math.round(bufferedQStar));
  const additionalToPrepare = Math.max(0, recommendedTargetStock - cleanInv);
  const finalStockAfterPrep = Math.max(cleanInv, recommendedTargetStock);

  // Pre-prep shortage risk (if kitchen prepares nothing) vs post-prep residual risk
  const postLosses = computeExpectedLosses(forecast.predictedDemand, sigma, finalStockAfterPrep);
  const preLosses = computeExpectedLosses(forecast.predictedDemand, sigma, cleanInv);

  // Operational risk reflects pre-prep gap if stock is below demand, or post-prep residual/waste risk
  const coverageRatio = cleanInv / Math.max(forecast.predictedDemand, 1);
  let riskCategory: RiskCategory = 'LOW RISK';
  if (coverageRatio < 0.35 && forecast.predictedDemand >= 25) {
    riskCategory = 'CRITICAL';
  } else if (coverageRatio < 0.65 || forecast.spikeStatus === 'SPIKE') {
    riskCategory = 'HIGH RISK';
  } else if (coverageRatio < 0.95 || forecast.histWastageRatePct >= 11) {
    riskCategory = 'MODERATE RISK';
  }

  const wastageRiskScore = Math.min(
    100,
    Math.round(
      forecast.histWastageRatePct * 4.2 +
        forecast.histWasteFlags30d * 2.5 +
        (postLosses.expectedWastage / Math.max(finalStockAfterPrep, 1)) * 120
    )
  );

  const estimatedPrepStartTime = estimatePrepStartTime(
    forecast.time_period,
    forecast.histPrepTimeMin,
    additionalToPrepare
  );

  let explanation: string;
  if (additionalToPrepare === 0) {
    explanation = `Hold preparation (0 additional units): current usable inventory (${cleanInv}) already covers the Newsvendor target stock (${recommendedTargetStock} units at CR ${(criticalRatio * 100).toFixed(0)}%).`;
  } else {
    const wasteNote =
      forecast.histWastageRatePct >= 10.5
        ? `capped for elevated ${forecast.histWastageRatePct}% historical wastage`
        : `backed by a controlled ${forecast.histWastageRatePct}% historical wastage rate`;
    explanation = `Prepare ${additionalToPrepare} additional units (target stock ${recommendedTargetStock} vs ${cleanInv} on hand) because projected demand is ${forecast.predictedDemand} units (interval ${forecast.lowerBound}–${forecast.upperBound}), Newsvendor critical ratio is ${(criticalRatio * 100).toFixed(0)}%, and safety stock is ${wasteNote}. Pre-prep stockout risk is ${preLosses.shortageProbPct}%.`;
  }

  return {
    menu_item: forecast.menu_item,
    item_category: forecast.item_category,
    time_period: forecast.time_period,
    expectedDemand: forecast.predictedDemand,
    lowerBound: forecast.lowerBound,
    upperBound: forecast.upperBound,
    availableInventory: cleanInv,
    recommendedTargetStock,
    additionalToPrepare,
    preparationTimeMinutes: forecast.histPrepTimeMin,
    estimatedPrepStartTime,
    shortageRiskPct: postLosses.shortageProbPct,
    wastageRiskPct: postLosses.wastageProbPct,
    expectedShortageUnits: postLosses.expectedShortage,
    expectedWastageUnits: postLosses.expectedWastage,
    riskCategory,
    underageCost: econ.underageCost,
    overageCost: effectiveCo,
    criticalRatio,
    histWastageRatePct: forecast.histWastageRatePct,
    wastageRiskScore,
    explanation,
  };
}

export function buildDefaultInventoryMap(items: ItemForecast[]): Record<string, number> {
  const map: Record<string, number> = {};
  items.forEach((it, idx) => {
    // Realistic partial opening kitchen stock (20% to 55% of historical avg, creating realistic prep & shortage flags)
    const factor = idx % 3 === 0 ? 0.22 : idx % 3 === 1 ? 0.38 : 0.48;
    map[it.menu_item] = Math.max(2, Math.round(it.historicalAvg * factor));
  });
  return map;
}

export function computeWastageIntelligence(preparation: PreparationRow[]): {
  overallWastageRatePct: number;
  totalPrepared: number;
  totalUnsold: number;
  totalShortage: number;
  byItem: WastageItemStat[];
  byPeriod: { period: TimePeriod; wastageRatePct: number; unsold: number; prepared: number }[];
  byCategory: { category: string; wastageRatePct: number; unsold: number; prepared: number }[];
  monthlyTrend: { month: string; wastageRatePct: number; unsold: number; shortage: number }[];
} {
  let totalPrepared = 0;
  let totalUnsold = 0;
  let totalShortage = 0;

  const itemAgg = new Map<
    string,
    { cat: string; prep: number; sold: number; unsold: number; short: number; flags: number; soldArr: number[] }
  >();
  const periodAgg = new Map<TimePeriod, { prep: number; unsold: number }>();
  const catAgg = new Map<string, { prep: number; unsold: number }>();
  const monthAgg = new Map<string, { prep: number; unsold: number; short: number }>();

  for (const r of preparation) {
    totalPrepared += r.quantity_prepared;
    totalUnsold += r.unsold_quantity;
    totalShortage += r.shortage_quantity;

    const ia = itemAgg.get(r.menu_item) ?? {
      cat: r.item_category,
      prep: 0,
      sold: 0,
      unsold: 0,
      short: 0,
      flags: 0,
      soldArr: [],
    };
    ia.prep += r.quantity_prepared;
    ia.sold += r.quantity_sold;
    ia.unsold += r.unsold_quantity;
    ia.short += r.shortage_quantity;
    ia.flags += r.synthetic_waste_flag;
    ia.soldArr.push(r.quantity_sold);
    itemAgg.set(r.menu_item, ia);

    const pa = periodAgg.get(r.time_period) ?? { prep: 0, unsold: 0 };
    pa.prep += r.quantity_prepared;
    pa.unsold += r.unsold_quantity;
    periodAgg.set(r.time_period, pa);

    const ca = catAgg.get(r.item_category) ?? { prep: 0, unsold: 0 };
    ca.prep += r.quantity_prepared;
    ca.unsold += r.unsold_quantity;
    catAgg.set(r.item_category, ca);

    const mKey = r.date.slice(0, 7);
    const ma = monthAgg.get(mKey) ?? { prep: 0, unsold: 0, short: 0 };
    ma.prep += r.quantity_prepared;
    ma.unsold += r.unsold_quantity;
    ma.short += r.shortage_quantity;
    monthAgg.set(mKey, ma);
  }

  const byItem: WastageItemStat[] = Array.from(itemAgg.entries())
    .map(([menu_item, v]) => {
      const meanSold = v.sold / Math.max(v.soldArr.length, 1);
      const variance =
        v.soldArr.reduce((acc, s) => acc + Math.pow(s - meanSold, 2), 0) /
        Math.max(v.soldArr.length, 1);
      const cv = Math.sqrt(variance) / Math.max(meanSold, 1);
      const rate = (v.unsold / Math.max(v.prep, 1)) * 100;
      const riskScore = Math.min(100, Math.round(rate * 5 + (v.flags / Math.max(v.soldArr.length, 1)) * 120 + cv * 25));
      return {
        menu_item,
        item_category: v.cat,
        totalPrepared: v.prep,
        totalSold: v.sold,
        totalUnsold: v.unsold,
        totalShortage: v.short,
        wastageRatePct: Number(rate.toFixed(2)),
        wasteFlagCount: v.flags,
        demandCV: Number(cv.toFixed(2)),
        wastageRiskScore: riskScore,
      };
    })
    .sort((a, b) => b.wastageRatePct - a.wastageRatePct);

  const byPeriod = (['Lunch', 'Dinner'] as TimePeriod[]).map((period) => {
    const v = periodAgg.get(period) ?? { prep: 1, unsold: 0 };
    return {
      period,
      wastageRatePct: Number(((v.unsold / Math.max(v.prep, 1)) * 100).toFixed(2)),
      unsold: v.unsold,
      prepared: v.prep,
    };
  });

  const byCategory = Array.from(catAgg.entries())
    .map(([category, v]) => ({
      category,
      wastageRatePct: Number(((v.unsold / Math.max(v.prep, 1)) * 100).toFixed(2)),
      unsold: v.unsold,
      prepared: v.prep,
    }))
    .sort((a, b) => b.wastageRatePct - a.wastageRatePct);

  const monthlyTrend = Array.from(monthAgg.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      wastageRatePct: Number(((v.unsold / Math.max(v.prep, 1)) * 100).toFixed(2)),
      unsold: v.unsold,
      shortage: v.short,
    }));

  return {
    overallWastageRatePct: Number(((totalUnsold / Math.max(totalPrepared, 1)) * 100).toFixed(2)),
    totalPrepared,
    totalUnsold,
    totalShortage,
    byItem,
    byPeriod,
    byCategory,
    monthlyTrend,
  };
}

export function generateOperationalAlerts(
  periodForecast: PeriodForecast,
  itemForecasts: ItemForecast[],
  preps: PrepRecommendation[],
  wastageStats: WastageItemStat[]
): AlertItem[] {
  const alerts: AlertItem[] = [];
  const wasteByItem = new Map(wastageStats.map((w) => [w.menu_item, w]));

  // 1. Period-level rush or anomaly alert
  if (periodForecast.rushLevel === 'HIGH') {
    alerts.push({
      id: `rush-${periodForecast.date}-${periodForecast.time_period}`,
      severity: periodForecast.rushIntensityScore >= 85 ? 'CRITICAL' : 'HIGH',
      category: 'UNUSUAL_PATTERN',
      title: `High Rush Period Expected (${periodForecast.time_period})`,
      menu_item: null,
      time_period: periodForecast.time_period,
      date: periodForecast.date,
      metricValue: `${periodForecast.predictedDemand} orders (Intensity ${periodForecast.rushIntensityScore}/100)`,
      explanation: periodForecast.explanation,
      recommendedAction: 'Pre-stage batch prep 25–30 minutes prior to service opening and verify fryer/grill staffing.',
    });
  }

  if (periodForecast.anomalyDetected) {
    alerts.push({
      id: `anom-${periodForecast.date}-${periodForecast.time_period}`,
      severity: 'HIGH',
      category: 'UNUSUAL_PATTERN',
      title:
        periodForecast.anomalyDirection === 'SPIKE'
          ? `Statistical Demand Spike Detected`
          : `Unusually Low Demand Pattern Detected`,
      menu_item: null,
      time_period: periodForecast.time_period,
      date: periodForecast.date,
      metricValue: `Z=${periodForecast.anomalyZScore}, Isolation=${periodForecast.isolationScore}`,
      explanation: `Demand deviates significantly from comparable ${periodForecast.day_name} ${periodForecast.time_period} history (Z-score ${periodForecast.anomalyZScore}, Isolation Forest score ${periodForecast.isolationScore}).`,
      recommendedAction:
        periodForecast.anomalyDirection === 'SPIKE'
          ? 'Monitor live ticket queue and prepare contingency backup batch.'
          : 'Throttle mid-service batch cooking to avoid end-of-shift overproduction.',
    });
  }

  // 2. Item-level shortage, spike, wastage, and confidence alerts
  const prepByItem = new Map(preps.map((p) => [p.menu_item, p]));
  for (const item of itemForecasts) {
    const prep = prepByItem.get(item.menu_item);
    const wStat = wasteByItem.get(item.menu_item);

    if (prep && prep.availableInventory < item.lowerBound) {
      const gap = item.predictedDemand - prep.availableInventory;
      const isCrit = prep.availableInventory < item.predictedDemand * 0.45 && item.predictedDemand >= 25;
      alerts.push({
        id: `short-${item.menu_item}-${item.date}`,
        severity: isCrit ? 'CRITICAL' : 'HIGH',
        category: isCrit ? 'CRITICAL_SHORTAGE' : 'STOCKOUT_RISK',
        title: `${isCrit ? 'Critical Shortage' : 'Stockout'} Risk: ${item.menu_item}`,
        menu_item: item.menu_item,
        time_period: item.time_period,
        date: item.date,
        metricValue: `Stock ${prep.availableInventory} vs Forecast ${item.predictedDemand} (Gap ${gap})`,
        explanation: `High shortage risk because forecast demand interval (${item.lowerBound}–${item.upperBound} units) exceeds current usable inventory (${prep.availableInventory} units).`,
        recommendedAction: `Prepare ${prep.additionalToPrepare} additional units starting at ${prep.estimatedPrepStartTime}.`,
      });
    }

    if (item.spikeStatus === 'SPIKE') {
      alerts.push({
        id: `spike-${item.menu_item}-${item.date}`,
        severity: 'HIGH',
        category: 'DEMAND_SPIKE',
        title: `Demand Spike Alert: ${item.menu_item}`,
        menu_item: item.menu_item,
        time_period: item.time_period,
        date: item.date,
        metricValue: `+${item.demandGrowthPct}% (Z=${item.zScore})`,
        explanation: item.explanation,
        recommendedAction: `Prioritize ${item.menu_item} on prep line; allocate ${prep?.recommendedTargetStock ?? item.predictedDemand} target units.`,
      });
    }

    if (wStat && wStat.wastageRatePct >= 9.8 && wStat.wasteFlagCount >= 65) {
      alerts.push({
        id: `waste-${item.menu_item}-${item.date}`,
        severity: 'MODERATE',
        category: 'HIGH_WASTAGE',
        title: `Elevated Historical Wastage: ${item.menu_item}`,
        menu_item: item.menu_item,
        time_period: item.time_period,
        date: item.date,
        metricValue: `${wStat.wastageRatePct}% unsold (${wStat.wasteFlagCount} waste flags)`,
        explanation: `${item.menu_item} has accumulated ${wStat.totalUnsold} unsold units across historical periods (${wStat.wasteFlagCount} flagged overproduction events). Newsvendor safety buffer has been tightened.`,
        recommendedAction: `Cap batch preparation at ${prep?.recommendedTargetStock ?? item.predictedDemand} units and split into 2 smaller cooking waves.`,
      });
    }

    if (item.historyCount < 14 || item.confidenceLabel === 'LOW') {
      alerts.push({
        id: `conf-${item.menu_item}-${item.date}`,
        severity: 'INFO',
        category: 'UNRELIABLE_FORECAST',
        title: `Low Forecast Confidence: ${item.menu_item}`,
        menu_item: item.menu_item,
        time_period: item.time_period,
        date: item.date,
        metricValue: `${item.confidencePct}% confidence (${item.historyCount} prior periods)`,
        explanation: `Forecast uncertainty is elevated due to ${item.historyCount < 14 ? 'limited historical observations' : 'high demand volatility'} (residual std ±${item.residualStd}).`,
        recommendedAction: 'Review manager override before committing full batch prep.',
      });
    }
  }

  const sevRank = { CRITICAL: 0, HIGH: 1, MODERATE: 2, INFO: 3 };
  return alerts.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);
}

/** Generates prep-quantity vs expected wastage/shortage tradeoff curve for a single item */
export function computePrepTradeoffCurve(
  forecast: ItemForecast,
  recommendedTarget: number
): { prepQty: number; expectedWastage: number; expectedShortage: number; isRecommended: boolean }[] {
  const sigma = Math.max(forecast.residualStd, forecast.predictedDemand * 0.11, 2.0);
  const minQ = Math.max(2, Math.round(forecast.predictedDemand * 0.6));
  const maxQ = Math.round(forecast.predictedDemand * 1.45);
  const step = Math.max(1, Math.round((maxQ - minQ) / 10));
  const points: { prepQty: number; expectedWastage: number; expectedShortage: number; isRecommended: boolean }[] = [];

  for (let q = minQ; q <= maxQ; q += step) {
    const l = computeExpectedLosses(forecast.predictedDemand, sigma, q);
    points.push({
      prepQty: q,
      expectedWastage: l.expectedWastage,
      expectedShortage: l.expectedShortage,
      isRecommended: Math.abs(q - recommendedTarget) <= Math.ceil(step / 2),
    });
  }
  return points;
}
