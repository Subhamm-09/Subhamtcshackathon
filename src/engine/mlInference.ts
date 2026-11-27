import modelArtifactRaw from '../data/model_artifacts.json';
import {
  ExportedIsolationTree,
  ExportedTree,
  ItemFeatureRow,
  ItemForecast,
  ModelArtifact,
  PeriodFeatureRow,
  PeriodForecast,
  RushLevel,
  TimePeriod,
} from '../types/rushwise';

export const MODEL_ARTIFACT = modelArtifactRaw as unknown as ModelArtifact;

function evalRegressionTree(tree: ExportedTree, vec: number[]): number {
  let node = 0;
  while (tree.l[node] !== -1) {
    const featIdx = tree.f[node];
    node = vec[featIdx] <= tree.t[node] ? tree.l[node] : tree.r[node];
  }
  return (tree.v as number[])[node];
}

function evalClassifierTree(tree: ExportedTree, vec: number[]): number[] {
  let node = 0;
  while (tree.l[node] !== -1) {
    const featIdx = tree.f[node];
    node = vec[featIdx] <= tree.t[node] ? tree.l[node] : tree.r[node];
  }
  return (tree.v as number[][])[node];
}

function avgPathLength(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n;
}

function evalIsolationTreeDepth(tree: ExportedIsolationTree, vec: number[]): number {
  let node = 0;
  let depth = 0;
  while (tree.l[node] !== -1) {
    const featIdx = tree.f[node];
    node = vec[featIdx] <= tree.t[node] ? tree.l[node] : tree.r[node];
    depth += 1;
  }
  return depth + avgPathLength(tree.n[node]);
}

export function scoreIsolationForest(vec: number[]): number {
  const forest = MODEL_ARTIFACT.models.isolation_forest;
  let totalDepth = 0;
  for (let i = 0; i < forest.trees.length; i++) {
    totalDepth += evalIsolationTreeDepth(forest.trees[i], vec);
  }
  const meanDepth = totalDepth / Math.max(forest.trees.length, 1);
  const cMax = avgPathLength(forest.max_samples);
  const anomalyScore = Math.pow(2, -meanDepth / Math.max(cMax, 1e-6));
  // sklearn decision_function = offset_ - (-anomalyScore) => positive normal, negative anomaly
  return Number((-anomalyScore - forest.offset).toFixed(4));
}

function extractPeriodVector(row: PeriodFeatureRow): number[] {
  return [
    row.dow_num,
    row.dom_num,
    row.month_num,
    row.is_weekend,
    row.period_code,
    row.is_holiday,
    row.is_festival_or_event,
    row.is_promotion,
    row.event_intensity,
    row.prev_day_demand,
    row.same_weekday_prev_week,
    row.rolling_3p_avg,
    row.rolling_7d_avg,
    row.rolling_14d_avg,
    row.rolling_30d_avg,
    row.prev_comparable_period,
    row.demand_trend,
    row.hist_wastage_rate_7d,
  ];
}

function extractItemVector(row: ItemFeatureRow): number[] {
  return [
    row.item_idx,
    row.cat_idx,
    row.dow_num,
    row.dom_num,
    row.month_num,
    row.is_weekend,
    row.period_code,
    row.is_holiday,
    row.is_festival_or_event,
    row.is_promotion,
    row.event_intensity,
    row.prev_day_demand,
    row.same_weekday_prev_week,
    row.rolling_3p_avg,
    row.rolling_7d_avg,
    row.rolling_14d_avg,
    row.rolling_30d_avg,
    row.prev_comparable_period,
    row.item_demand_trend,
    row.hist_prep_7d,
    row.hist_unsold_7d,
    row.hist_wastage_rate_7d,
    row.avg_prep_time_hist,
  ];
}

export function predictWmaPeriod(row: PeriodFeatureRow): number {
  const w = MODEL_ARTIFACT.wma_calibration.period.weights;
  const val =
    w[0] * row.prev_comparable_period +
    w[1] * row.rolling_3p_avg +
    w[2] * row.rolling_7d_avg +
    w[3] * row.rolling_30d_avg;
  return Math.max(0, Math.round(val));
}

export function predictWmaItem(row: ItemFeatureRow): number {
  const w = MODEL_ARTIFACT.wma_calibration.item.weights;
  const val =
    w[0] * row.prev_comparable_period +
    w[1] * row.rolling_3p_avg +
    w[2] * row.rolling_7d_avg +
    w[3] * row.rolling_30d_avg;
  return Math.max(0, Math.round(val));
}

function contextMultiplierFallback(row: {
  is_weekend: number;
  is_holiday: number;
  is_festival_or_event: number;
  is_promotion: number;
  event_intensity: number;
}): number {
  let m = 1.0;
  if (row.is_promotion) m *= 1.18;
  if (row.is_holiday) m *= 1.32;
  if (row.is_festival_or_event) m *= 1.38;
  if (row.event_intensity >= 3) m *= 1.08;
  return m;
}

export function classifyRush(
  demand: number,
  period: TimePeriod,
  vec?: number[],
  useBundledRF = true,
  customThresholds?: Record<TimePeriod, { p25: number; p75: number; p95: number; min: number; max: number }>
): {
  rushLevel: RushLevel;
  rushProbabilities: Record<RushLevel, number>;
  rushIntensityScore: number;
} {
  const th = customThresholds?.[period] ?? MODEL_ARTIFACT.thresholds[period];
  let probs: Record<RushLevel, number> = { LOW: 0.1, NORMAL: 0.8, HIGH: 0.1 };

  if (useBundledRF && vec) {
    const trees = MODEL_ARTIFACT.models.rush_rf.trees;
    const sumProbs = [0, 0, 0];
    for (let i = 0; i < trees.length; i++) {
      const p = evalClassifierTree(trees[i], vec);
      sumProbs[0] += p[0] ?? 0;
      sumProbs[1] += p[1] ?? 0;
      sumProbs[2] += p[2] ?? 0;
    }
    const n = Math.max(trees.length, 1);
    probs = {
      LOW: Number((sumProbs[0] / n).toFixed(3)),
      NORMAL: Number((sumProbs[1] / n).toFixed(3)),
      HIGH: Number((sumProbs[2] / n).toFixed(3)),
    };
  } else {
    if (demand < th.p25) probs = { LOW: 0.82, NORMAL: 0.16, HIGH: 0.02 };
    else if (demand > th.p75) probs = { LOW: 0.02, NORMAL: 0.18, HIGH: 0.8 };
    else probs = { LOW: 0.15, NORMAL: 0.72, HIGH: 0.13 };
  }

  // Deterministic quantile threshold check aligned with RF probability
  let rushLevel: RushLevel = 'NORMAL';
  if (demand < th.p25) rushLevel = 'LOW';
  else if (demand > th.p75) rushLevel = 'HIGH';
  else if (probs.HIGH > 0.58) rushLevel = 'HIGH';
  else if (probs.LOW > 0.58) rushLevel = 'LOW';

  // Rush Intensity Score 0..100 mapped cleanly across min..p95 range
  const span = Math.max(th.p95 - th.min, 1);
  const rawScore = ((demand - th.min) / span) * 100;
  const rushIntensityScore = Math.max(5, Math.min(100, Math.round(rawScore)));

  return { rushLevel, rushProbabilities: probs, rushIntensityScore };
}

export function forecastPeriod(
  row: PeriodFeatureRow,
  knownItemsMatch: boolean,
  customThresholds?: Record<TimePeriod, { p25: number; p75: number; p95: number; min: number; max: number }>
): PeriodForecast {
  const vec = extractPeriodVector(row);
  const wmaPrediction = predictWmaPeriod(row);

  let rfRaw = wmaPrediction;
  if (knownItemsMatch && row.history_count >= 7) {
    const trees = MODEL_ARTIFACT.models.period_rf.trees;
    let sumPred = 0;
    for (let i = 0; i < trees.length; i++) {
      sumPred += evalRegressionTree(trees[i], vec);
    }
    rfRaw = sumPred / Math.max(trees.length, 1);
  } else {
    rfRaw = wmaPrediction * contextMultiplierFallback(row);
  }

  const predictedDemand = Math.max(1, Math.round(rfRaw));
  const resBand = MODEL_ARTIFACT.residuals.period[row.time_period];
  const lowerBound = Math.max(1, Math.round(predictedDemand + resBand.p10));
  const upperBound = Math.max(predictedDemand + 1, Math.round(predictedDemand + resBand.p90));

  const historicalComparableAvg = Math.max(1, Math.round(row.prev_comparable_period || row.rolling_7d_avg || predictedDemand));
  const demandGrowthPct = Number(
    (((predictedDemand - historicalComparableAvg) / historicalComparableAvg) * 100).toFixed(1)
  );

  const rush = classifyRush(predictedDemand, row.time_period, vec, knownItemsMatch, customThresholds);

  // Anomaly detection: check BOTH comparable deviation and Isolation Forest (prevent false positives on ordinary weekends!)
  const targetForAnomaly = row.actual_sold ?? predictedDemand;
  const isoVec = [
    row.is_weekend,
    row.period_code,
    row.is_holiday,
    row.is_festival_or_event,
    row.is_promotion,
    row.prev_comparable_period,
    row.rolling_7d_avg,
    targetForAnomaly,
  ];
  const isolationScore = knownItemsMatch ? scoreIsolationForest(isoVec) : 0;

  // Compare against comparable baseline (weekend vs weekday already normalized via prev_comparable_period)
  const expectedStd = Math.max(resBand.std, historicalComparableAvg * 0.1);
  const anomalyZScore = Number(((targetForAnomaly - historicalComparableAvg) / expectedStd).toFixed(2));
  const isOrdinaryWeekend =
    row.is_weekend === 1 && row.is_holiday === 0 && row.is_festival_or_event === 0 && Math.abs(anomalyZScore) < 2.2;
  const anomalyDetected =
    !isOrdinaryWeekend && (Math.abs(anomalyZScore) >= 2.2 || (isolationScore < -0.04 && Math.abs(anomalyZScore) >= 1.6));
  const anomalyDirection: 'SPIKE' | 'DROP' | 'NONE' = anomalyDetected
    ? anomalyZScore >= 0
      ? 'SPIKE'
      : 'DROP'
    : 'NONE';

  // Confidence calibrated by history depth and interval tightness
  const historyFactor = Math.min(1, row.history_count / 30);
  const relSpread = (upperBound - lowerBound) / Math.max(predictedDemand, 1);
  const confidencePct = Math.round(Math.max(58, Math.min(96, 94 * historyFactor - relSpread * 22)));

  // Channel distribution
  const dineIn = Math.round(predictedDemand * row.channel_dinein_share);
  const takeaway = Math.round(predictedDemand * row.channel_takeaway_share);
  const delivery = Math.max(0, predictedDemand - dineIn - takeaway);

  // Grounded drivers & explanation
  const drivers: { label: string; impact: string; positive: boolean }[] = [];
  if (row.is_weekend) {
    drivers.push({ label: `${row.day_name} weekend pattern`, impact: '+38% to +42% vs weekday avg', positive: true });
  } else {
    drivers.push({ label: `${row.day_name} ${row.time_period} baseline`, impact: `${historicalComparableAvg} units avg`, positive: true });
  }
  if (row.is_festival_or_event) {
    drivers.push({
      label: row.event_name ? `Event: ${row.event_name}` : 'Festival / local event active',
      impact: 'Major surge driver',
      positive: true,
    });
  }
  if (row.is_holiday) {
    drivers.push({
      label: row.holiday_name ? `Holiday: ${row.holiday_name}` : 'Public holiday active',
      impact: 'High footfall lift',
      positive: true,
    });
  }
  if (row.is_promotion) {
    drivers.push({
      label: row.promotion_type ? `Promo: ${row.promotion_type}` : 'Active promotion',
      impact: '+18% to +22% lift',
      positive: true,
    });
  }
  const trendPct = Number((row.demand_trend * 100).toFixed(1));
  if (Math.abs(trendPct) >= 2.5) {
    drivers.push({
      label: '7d vs 30d momentum',
      impact: `${trendPct > 0 ? '+' : ''}${trendPct}%`,
      positive: trendPct > 0,
    });
  }

  const reasons: string[] = [];
  if (row.is_weekend) reasons.push(`${row.day_name} ${row.time_period.toLowerCase()} periods historically see elevated weekend traffic`);
  if (row.is_festival_or_event) reasons.push(`an event (${row.event_name || 'festival/local event'}) is scheduled`);
  if (row.is_holiday) reasons.push(`a holiday (${row.holiday_name || 'holiday'}) drives extra orders`);
  if (row.is_promotion) reasons.push(`an active promotion (${row.promotion_type || 'combo discount'}) boosts conversion`);
  if (trendPct > 3) reasons.push(`recent 7-day demand is trending +${trendPct}% above the 30-day average`);
  if (reasons.length === 0) {
    reasons.push(`demand aligns with recent ${row.day_name} ${row.time_period.toLowerCase()} comparable periods (${historicalComparableAvg} units avg)`);
  }

  const explanation = `Expected ${row.time_period.toLowerCase()} demand is ${predictedDemand} orders (${demandGrowthPct >= 0 ? '+' : ''}${demandGrowthPct}% vs comparable average) because ${reasons.join(', and ')}.`;

  return {
    date: row.date,
    time_period: row.time_period,
    day_name: row.day_name,
    is_weekend: row.is_weekend === 1,
    is_holiday: row.is_holiday === 1,
    holiday_name: row.holiday_name,
    is_festival_or_event: row.is_festival_or_event === 1,
    event_name: row.event_name,
    is_promotion: row.is_promotion === 1,
    promotion_type: row.promotion_type,
    event_intensity: row.event_intensity,
    rfPrediction: Math.round(rfRaw),
    wmaPrediction,
    predictedDemand,
    lowerBound,
    upperBound,
    historicalComparableAvg,
    demandGrowthPct,
    rushLevel: rush.rushLevel,
    rushProbabilities: rush.rushProbabilities,
    rushIntensityScore: rush.rushIntensityScore,
    confidencePct,
    anomalyDetected,
    anomalyDirection,
    anomalyZScore,
    isolationScore,
    channels: {
      dineIn,
      takeaway,
      delivery,
      dineInPct: Math.round(row.channel_dinein_share * 100),
      takeawayPct: Math.round(row.channel_takeaway_share * 100),
      deliveryPct: Math.round(row.channel_delivery_share * 100),
    },
    explanation,
    topDrivers: drivers,
    actualSold: row.actual_sold,
    usingBundledRF: knownItemsMatch && row.history_count >= 7,
  };
}

export function forecastItem(row: ItemFeatureRow, knownItemsMatch: boolean): ItemForecast {
  const vec = extractItemVector(row);
  const wmaPrediction = predictWmaItem(row);

  let rfRaw = wmaPrediction;
  if (knownItemsMatch && row.history_count >= 7 && MODEL_ARTIFACT.encodings.items.includes(row.menu_item)) {
    const trees = MODEL_ARTIFACT.models.item_rf.trees;
    let sumPred = 0;
    for (let i = 0; i < trees.length; i++) {
      sumPred += evalRegressionTree(trees[i], vec);
    }
    rfRaw = sumPred / Math.max(trees.length, 1);
  } else {
    rfRaw = wmaPrediction * contextMultiplierFallback(row);
  }

  const predictedDemand = Math.max(1, Math.round(rfRaw));
  const resKey = `${row.menu_item}__${row.time_period}`;
  const resStats = MODEL_ARTIFACT.residuals.item[resKey];
  const residualStd = resStats ? resStats.std : Math.max(3, row.hist_std * 0.45);
  const lowerBound = Math.max(0, Math.round(predictedDemand + (resStats ? resStats.p10 : -1.28 * residualStd)));
  const upperBound = Math.max(predictedDemand + 1, Math.round(predictedDemand + (resStats ? resStats.p90 : 1.28 * residualStd)));

  const historicalAvg = Math.max(1, Math.round(row.prev_comparable_period || row.rolling_7d_avg || predictedDemand));
  const demandGrowthPct = Number((((predictedDemand - historicalAvg) / historicalAvg) * 100).toFixed(1));

  // Z-score relative to comparable baseline & empirical residual std (avoids flagging ordinary weekends)
  const denom = Math.max(residualStd, historicalAvg * 0.14, 2.5);
  const zScore = Number(((predictedDemand - historicalAvg) / denom).toFixed(2));
  const isOrdinaryWeekend =
    row.is_weekend === 1 && row.is_holiday === 0 && row.is_festival_or_event === 0 && row.is_promotion === 0 && zScore < 2.1;

  let spikeStatus: ItemForecast['spikeStatus'] = 'NORMAL';
  if (!isOrdinaryWeekend && (zScore >= 2.0 || demandGrowthPct >= 32)) spikeStatus = 'SPIKE';
  else if (demandGrowthPct >= 15) spikeStatus = 'ELEVATED';
  else if (demandGrowthPct <= -18) spikeStatus = 'LOW';

  const histDepthFactor = Math.min(1, row.history_count / 25);
  const cvPenalty = (residualStd / Math.max(predictedDemand, 1)) * 45;
  const confidencePct = Math.round(Math.max(52, Math.min(96, 93 * histDepthFactor - cvPenalty)));
  const confidenceLabel: ItemForecast['confidenceLabel'] =
    confidencePct >= 82 ? 'HIGH' : confidencePct >= 68 ? 'MEDIUM' : 'LOW';

  const factors: string[] = [];
  if (row.is_weekend) factors.push(`${row.time_period.toLowerCase()} weekend demand lift`);
  if (row.is_promotion) factors.push('active promotion');
  if (row.is_festival_or_event) factors.push('local festival/event surge');
  if (row.is_holiday) factors.push('public holiday traffic');
  if (row.item_demand_trend > 0.04) factors.push(`upward 7-day trend (+${(row.item_demand_trend * 100).toFixed(1)}%)`);
  else if (row.item_demand_trend < -0.04) factors.push(`softening 7-day trend (${(row.item_demand_trend * 100).toFixed(1)}%)`);
  if (factors.length === 0) factors.push(`consistent comparable-${row.time_period.toLowerCase()} baseline (${historicalAvg} units)`);

  const explanation = `${row.menu_item} demand is projected at ${predictedDemand} units (${demandGrowthPct >= 0 ? '+' : ''}${demandGrowthPct}% vs comparable avg) driven by ${factors.join(', ')}.`;

  return {
    date: row.date,
    time_period: row.time_period,
    menu_item: row.menu_item,
    item_category: row.item_category,
    rfPrediction: Math.round(rfRaw),
    wmaPrediction,
    predictedDemand,
    lowerBound,
    upperBound,
    historicalAvg,
    demandGrowthPct,
    confidencePct,
    confidenceLabel,
    spikeStatus,
    zScore,
    residualStd: Number(residualStd.toFixed(2)),
    histWastageRatePct: Number((row.hist_wastage_rate_7d * 100).toFixed(1)),
    histPrepTimeMin: Math.round(row.avg_prep_time_hist || 10),
    histWasteFlags30d: row.hist_waste_flags_30d,
    historyCount: row.history_count,
    explanation,
    actualSold: row.actual_sold,
    actualPrepared: row.actual_prepared,
    actualUnsold: row.actual_unsold,
    actualShortage: row.actual_shortage,
  };
}
