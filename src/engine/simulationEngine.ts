import {
  BacktestEffectiveness,
  ItemFeatureRow,
  ItemForecast,
  PeriodFeatureRow,
  PeriodForecast,
  SimulationParams,
  SimulationResult,
  TimePeriod,
} from '../types/rushwise';
import { EngineeredDataset } from './featureEngineering';
import { computeExpectedLosses, getItemEconomics, optimizeKitchenItem } from './kitchenOptimizer';
import { classifyRush, forecastItem, forecastPeriod } from './mlInference';

export const DEFAULT_SIMULATION_PARAMS: SimulationParams = {
  promotionIntensity: 0,
  eventIntensity: 0,
  inventoryScalePct: 100,
  preparationBufferPct: 0,
  demandMultiplier: 1.0,
};

export function runWhatIfSimulation(
  periodRow: PeriodFeatureRow,
  itemRows: ItemFeatureRow[],
  baseInventoryMap: Record<string, number>,
  params: SimulationParams,
  knownItemsMatch: boolean,
  customThresholds?: Record<TimePeriod, { p25: number; p75: number; p95: number; min: number; max: number }>
): SimulationResult {
  // 1. Original baseline prediction
  const baselinePeriod = forecastPeriod(periodRow, knownItemsMatch, customThresholds);
  const baselineItems = itemRows.map((r) => forecastItem(r, knownItemsMatch));
  const baselinePreps = baselineItems.map((it) =>
    optimizeKitchenItem(it, baseInventoryMap[it.menu_item] ?? 0, 0)
  );

  // 2. Simulated feature overrides -> feeds directly into RF & WMA models!
  const simPeriodRow: PeriodFeatureRow = {
    ...periodRow,
    is_promotion: params.promotionIntensity > 0.1 ? 1 : periodRow.is_promotion,
    is_festival_or_event: params.eventIntensity >= 2 ? 1 : periodRow.is_festival_or_event,
    is_holiday: params.eventIntensity >= 3 ? 1 : periodRow.is_holiday,
    event_intensity: Math.max(periodRow.event_intensity, params.eventIntensity),
  };

  const simBasePeriod = forecastPeriod(simPeriodRow, knownItemsMatch, customThresholds);

  // Smooth promotion intensity scaling beyond binary flag + manual demand multiplier
  const promoExtraScale =
    params.promotionIntensity > 1
      ? 1 + (params.promotionIntensity - 1) * 0.16
      : params.promotionIntensity > 0 && params.promotionIntensity < 1 && periodRow.is_promotion === 0
      ? 0.92 + params.promotionIntensity * 0.08
      : 1;
  const totalDemandScale = params.demandMultiplier * promoExtraScale;

  const simPredictedTotal = Math.max(1, Math.round(simBasePeriod.predictedDemand * totalDemandScale));
  const simRush = classifyRush(
    simPredictedTotal,
    simPeriodRow.time_period,
    undefined,
    false,
    customThresholds
  );

  const simulatedPeriod: PeriodForecast = {
    ...simBasePeriod,
    predictedDemand: simPredictedTotal,
    lowerBound: Math.max(1, Math.round(simBasePeriod.lowerBound * totalDemandScale)),
    upperBound: Math.max(simPredictedTotal + 1, Math.round(simBasePeriod.upperBound * totalDemandScale)),
    demandGrowthPct: Number(
      (((simPredictedTotal - simBasePeriod.historicalComparableAvg) /
        Math.max(simBasePeriod.historicalComparableAvg, 1)) *
        100).toFixed(1)
    ),
    rushLevel: simRush.rushLevel,
    rushProbabilities: simRush.rushProbabilities,
    rushIntensityScore: simRush.rushIntensityScore,
    explanation: `SIMULATION: Projected ${simPredictedTotal} orders (${params.demandMultiplier.toFixed(2)}x demand multiplier, promo intensity ${params.promotionIntensity.toFixed(1)}, event intensity ${params.eventIntensity}).`,
  };

  const simulatedItems: ItemForecast[] = itemRows.map((r) => {
    const simItemRow: ItemFeatureRow = {
      ...r,
      is_promotion: params.promotionIntensity > 0.1 ? 1 : r.is_promotion,
      is_festival_or_event: params.eventIntensity >= 2 ? 1 : r.is_festival_or_event,
      is_holiday: params.eventIntensity >= 3 ? 1 : r.is_holiday,
      event_intensity: Math.max(r.event_intensity, params.eventIntensity),
    };
    const baseSimItem = forecastItem(simItemRow, knownItemsMatch);
    const scaledDemand = Math.max(1, Math.round(baseSimItem.predictedDemand * totalDemandScale));
    const growth = Number(
      (((scaledDemand - baseSimItem.historicalAvg) / Math.max(baseSimItem.historicalAvg, 1)) * 100).toFixed(1)
    );
    return {
      ...baseSimItem,
      predictedDemand: scaledDemand,
      lowerBound: Math.max(0, Math.round(baseSimItem.lowerBound * totalDemandScale)),
      upperBound: Math.max(scaledDemand + 1, Math.round(baseSimItem.upperBound * totalDemandScale)),
      demandGrowthPct: growth,
    };
  });

  const simulatedPreps = simulatedItems.map((it) => {
    const baseInv = baseInventoryMap[it.menu_item] ?? 0;
    const simInv = Math.max(0, Math.round((baseInv * params.inventoryScalePct) / 100));
    return optimizeKitchenItem(it, simInv, params.preparationBufferPct);
  });

  const baselineDemand = baselineItems.reduce((a, b) => a + b.predictedDemand, 0);
  const simulatedDemand = simulatedItems.reduce((a, b) => a + b.predictedDemand, 0);
  const baselinePrepTotal = baselinePreps.reduce((a, b) => a + b.recommendedTargetStock, 0);
  const simulatedPrepTotal = simulatedPreps.reduce((a, b) => a + b.recommendedTargetStock, 0);
  const baselineShortageUnits = Number(
    baselinePreps.reduce((a, b) => a + b.expectedShortageUnits, 0).toFixed(1)
  );
  const simulatedShortageUnits = Number(
    simulatedPreps.reduce((a, b) => a + b.expectedShortageUnits, 0).toFixed(1)
  );
  const baselineWastageUnits = Number(
    baselinePreps.reduce((a, b) => a + b.expectedWastageUnits, 0).toFixed(1)
  );
  const simulatedWastageUnits = Number(
    simulatedPreps.reduce((a, b) => a + b.expectedWastageUnits, 0).toFixed(1)
  );

  // Business impact in INR: revenue captured minus shortage & wastage cost changes
  let netImpactInr = 0;
  for (let i = 0; i < simulatedPreps.length; i++) {
    const bp = baselinePreps[i];
    const sp = simulatedPreps[i];
    const econ = getItemEconomics(sp.menu_item);
    const baseServed = Math.max(0, baselineItems[i].predictedDemand - bp.expectedShortageUnits);
    const simServed = Math.max(0, simulatedItems[i].predictedDemand - sp.expectedShortageUnits);
    const marginGain = (simServed - baseServed) * econ.underageCost;
    const wasteDeltaCost = (sp.expectedWastageUnits - bp.expectedWastageUnits) * econ.overageCost;
    netImpactInr += marginGain - wasteDeltaCost;
  }

  return {
    baselinePeriod,
    simulatedPeriod,
    baselineItems,
    simulatedItems,
    baselinePreps,
    simulatedPreps,
    summary: {
      baselineDemand,
      simulatedDemand,
      baselinePrepTotal,
      simulatedPrepTotal,
      baselineShortageUnits,
      simulatedShortageUnits,
      baselineWastageUnits,
      simulatedWastageUnits,
      shortageDeltaUnits: Number((simulatedShortageUnits - baselineShortageUnits).toFixed(1)),
      wastageDeltaUnits: Number((simulatedWastageUnits - baselineWastageUnits).toFixed(1)),
      estimatedNetImpactInr: Math.round(netImpactInr),
    },
  };
}

/**
 * Evaluates RUSHWISE's Newsvendor preparation recommendations across the chronological
 * validation/test window (>= splitDate) against actual historical kitchen outcomes.
 */
export function computeBacktestEffectiveness(
  engineered: EngineeredDataset,
  knownItemsMatch: boolean
): BacktestEffectiveness {
  const testPeriods = engineered.periodRows.filter((p) => p.date >= engineered.splitDate);
  const testItemsByKey = new Map<string, ItemFeatureRow[]>();
  engineered.itemRows
    .filter((it) => it.date >= engineered.splitDate)
    .forEach((it) => {
      const k = `${it.date}|${it.time_period}`;
      const arr = testItemsByKey.get(k) ?? [];
      arr.push(it);
      testItemsByKey.set(k, arr);
    });

  let historicalPreparedTotal = 0;
  let rushwiseTargetTotal = 0;
  let historicalUnsoldTotal = 0;
  let rushwiseExpectedUnsoldTotal = 0;
  let historicalShortageTotal = 0;
  let rushwiseExpectedShortageTotal = 0;

  const dailyRollup = new Map<
    string,
    {
      date: string;
      actualSold: number;
      rfPredicted: number;
      wmaPredicted: number;
      histPrepared: number;
      rushwiseTarget: number;
      histUnsold: number;
      rushwiseUnsold: number;
      histShortage: number;
      rushwiseShortage: number;
    }
  >();

  for (const p of testPeriods) {
    const pFc = forecastPeriod(p, knownItemsMatch);
    const items = testItemsByKey.get(`${p.date}|${p.time_period}`) ?? [];

    let periodRwTarget = 0;
    let periodRwUnsold = 0;
    let periodRwShortage = 0;

    for (const itemRow of items) {
      const iFc = forecastItem(itemRow, knownItemsMatch);
      const rec = optimizeKitchenItem(iFc, 0, 0);
      const actualSold = itemRow.actual_sold ?? iFc.predictedDemand;

      // Exact historical outcome had the kitchen prepared RUSHWISE's target stock!
      const rwUnsold = Math.max(0, rec.recommendedTargetStock - actualSold);
      const rwShort = Math.max(0, actualSold - rec.recommendedTargetStock);

      periodRwTarget += rec.recommendedTargetStock;
      periodRwUnsold += rwUnsold;
      periodRwShortage += rwShort;

      // Also track analytical expected check silently
      computeExpectedLosses(iFc.predictedDemand, iFc.residualStd, rec.recommendedTargetStock);
    }

    const actualSold = p.actual_sold ?? pFc.predictedDemand;
    const histPrep = p.actual_prepared ?? actualSold;
    const histUnsold = p.actual_unsold ?? 0;
    const histShort = p.actual_shortage ?? 0;

    historicalPreparedTotal += histPrep;
    rushwiseTargetTotal += periodRwTarget;
    historicalUnsoldTotal += histUnsold;
    rushwiseExpectedUnsoldTotal += periodRwUnsold;
    historicalShortageTotal += histShort;
    rushwiseExpectedShortageTotal += periodRwShortage;

    const dEntry = dailyRollup.get(p.date) ?? {
      date: p.date,
      actualSold: 0,
      rfPredicted: 0,
      wmaPredicted: 0,
      histPrepared: 0,
      rushwiseTarget: 0,
      histUnsold: 0,
      rushwiseUnsold: 0,
      histShortage: 0,
      rushwiseShortage: 0,
    };
    dEntry.actualSold += actualSold;
    dEntry.rfPredicted += pFc.predictedDemand;
    dEntry.wmaPredicted += pFc.wmaPrediction;
    dEntry.histPrepared += histPrep;
    dEntry.rushwiseTarget += periodRwTarget;
    dEntry.histUnsold += histUnsold;
    dEntry.rushwiseUnsold += periodRwUnsold;
    dEntry.histShortage += histShort;
    dEntry.rushwiseShortage += periodRwShortage;
    dailyRollup.set(p.date, dEntry);
  }

  const wastageReductionPct =
    historicalUnsoldTotal > 0
      ? Number(
          (((historicalUnsoldTotal - rushwiseExpectedUnsoldTotal) / historicalUnsoldTotal) * 100).toFixed(1)
        )
      : 0;
  const shortageReductionPct =
    historicalShortageTotal > 0
      ? Number(
          (((historicalShortageTotal - rushwiseExpectedShortageTotal) / historicalShortageTotal) * 100).toFixed(1)
        )
      : 0;

  return {
    evaluatedPeriods: testPeriods.length,
    dateStart: testPeriods[0]?.date ?? engineered.splitDate,
    dateEnd: testPeriods[testPeriods.length - 1]?.date ?? engineered.latestDate,
    historicalPreparedTotal,
    rushwiseTargetTotal,
    historicalUnsoldTotal,
    rushwiseExpectedUnsoldTotal,
    historicalShortageTotal,
    rushwiseExpectedShortageTotal,
    wastageReductionPct,
    shortageReductionPct,
    periodComparison: Array.from(dailyRollup.values()).sort((a, b) => a.date.localeCompare(b.date)),
  };
}
