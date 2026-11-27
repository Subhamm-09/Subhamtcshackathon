import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ingestCsvTexts } from '../csvIngestion';
import { buildFeatureStore, buildHorizonFeatures } from '../featureEngineering';
import { optimizeKitchenItem } from '../kitchenOptimizer';
import { forecastItem, forecastPeriod, MODEL_ARTIFACT } from '../mlInference';
import { computeBacktestEffectiveness, runWhatIfSimulation } from '../simulationEngine';

const DATASETS_DIR = path.resolve(process.cwd(), 'Datasets');

function loadRealCsvs() {
  const orders = fs.readFileSync(path.join(DATASETS_DIR, 'orders.csv'), 'utf-8');
  const prep = fs.readFileSync(path.join(DATASETS_DIR, 'menu_preparation.csv'), 'utf-8');
  const cal = fs.readFileSync(path.join(DATASETS_DIR, 'calendar.csv'), 'utf-8');
  return ingestCsvTexts(orders, prep, cal, 'Test Real CSVs');
}

describe('RUSHWISE Core Engine', () => {
  it('ingests and validates bundled synthetic CSVs cleanly', () => {
    const ds = loadRealCsvs();
    expect(ds.summary.totalOrderRows).toBe(8612);
    expect(ds.summary.totalPreparationRows).toBe(2880);
    expect(ds.summary.totalCalendarDays).toBe(180);
    expect(ds.summary.uniqueMenuItems).toBe(8);
    expect(ds.summary.qualityStatus).toBe('HEALTHY');
    expect(ds.summary.orderVsPrepMismatches).toBe(0);
    expect(ds.summary.missingCalendarDates).toHaveLength(0);
  });

  it('detects missing values, negative quantities, duplicate IDs, unknown items, and missing dates', () => {
    const orders = [
      'date,time_period,menu_item,item_category,quantity_ordered,order_channel,order_id',
      '2025-01-01,Lunch,Classic Burger,Burgers,10,Dine-in,ORD-1',
      '2025-01-01,Lunch,Ghost Burger,Burgers,-4,Dine-in,ORD-1',
      'bad-date,Dinner,Classic Burger,Burgers,,Delivery,ORD-2',
    ].join('\n');
    const prep = [
      'date,time_period,menu_item,item_category,quantity_prepared,quantity_sold,unsold_quantity,shortage_quantity,preparation_time_minutes,synthetic_waste_flag',
      '2025-01-01,Lunch,Classic Burger,Burgers,12,10,2,0,10,0',
      '2025-01-03,Lunch,Classic Burger,Burgers,15,14,1,0,10,0',
    ].join('\n');
    const cal = [
      'date,day_of_week,is_weekend,is_holiday,holiday_name,is_festival_or_event,event_name,is_promotion,promotion_type',
      '2025-01-01,Wednesday,0,0,,0,,0,',
      '2025-01-03,Friday,0,0,,0,,0,',
    ].join('\n');

    const res = ingestCsvTexts(orders, prep, cal, 'Bad Test');
    expect(res.summary.qualityStatus).toBe('ERRORS');
    expect(res.summary.files.orders.negativeQuantities).toBeGreaterThan(0);
    expect(res.summary.files.orders.invalidDates).toBe(1);
    expect(res.summary.files.orders.duplicateIds).toBe(1);
    expect(res.summary.unknownMenuItems.length).toBeGreaterThan(0);
    expect(res.summary.missingCalendarDates).toContain('2025-01-02');
  });

  it('builds strictly leakage-free chronological features', () => {
    const ds = loadRealCsvs();
    const eng1 = buildFeatureStore(ds, MODEL_ARTIFACT.encodings.items, MODEL_ARTIFACT.encodings.categories);

    // Mutate the last day's actual_sold dramatically; earlier dates must remain identical
    const mutatedPrep = ds.preparation.map((p) =>
      p.date === '2025-06-29' ? { ...p, quantity_sold: p.quantity_sold + 5000 } : p
    );
    const eng2 = buildFeatureStore(
      { ...ds, preparation: mutatedPrep },
      MODEL_ARTIFACT.encodings.items,
      MODEL_ARTIFACT.encodings.categories
    );

    const earlyRow1 = eng1.periodRows.find((r) => r.date === '2025-06-15' && r.time_period === 'Dinner');
    const earlyRow2 = eng2.periodRows.find((r) => r.date === '2025-06-15' && r.time_period === 'Dinner');
    expect(earlyRow1).toEqual(earlyRow2);
  });

  it('context flags influence RF predictions and ordinary weekends do not trigger false anomalies', () => {
    const ds = loadRealCsvs();
    const eng = buildFeatureStore(ds, MODEL_ARTIFACT.encodings.items, MODEL_ARTIFACT.encodings.categories);
    const baseHorizon = buildHorizonFeatures(eng, 7);
    const promoHorizon = buildHorizonFeatures(eng, 7, {
      '2025-06-30': { is_promotion: 1, is_festival_or_event: 1, event_intensity: 3 },
    });

    const pBase = baseHorizon.upcomingPeriods.find((p) => p.date === '2025-06-30' && p.time_period === 'Dinner')!;
    const pBoost = promoHorizon.upcomingPeriods.find((p) => p.date === '2025-06-30' && p.time_period === 'Dinner')!;

    const fcBase = forecastPeriod(pBase, true);
    const fcBoost = forecastPeriod(pBoost, true);
    expect(fcBoost.predictedDemand).toBeGreaterThan(fcBase.predictedDemand);

    // Ordinary weekend in test split (no holiday/event) should not fire false anomaly
    const ordinarySaturday = eng.periodRows.find(
      (r) => r.date === '2025-06-21' && r.time_period === 'Dinner'
    )!;
    const fcSat = forecastPeriod(ordinarySaturday, true);
    expect(fcSat.anomalyDetected).toBe(false);
  });

  it('Newsvendor optimizer enforces non-negative integers and zero prep when stock exceeds Q*', () => {
    const ds = loadRealCsvs();
    const eng = buildFeatureStore(ds, MODEL_ARTIFACT.encodings.items, MODEL_ARTIFACT.encodings.categories);
    const horizon = buildHorizonFeatures(eng, 7);
    const itemRows = horizon.upcomingItemsByKey.get('2025-06-30|Dinner')!;
    const fc = forecastItem(itemRows[0], true);

    const lowInvRec = optimizeKitchenItem(fc, 5);
    expect(lowInvRec.additionalToPrepare).toBeGreaterThan(0);
    expect(Number.isInteger(lowInvRec.additionalToPrepare)).toBe(true);

    const excessInvRec = optimizeKitchenItem(fc, 500);
    expect(excessInvRec.additionalToPrepare).toBe(0);
  });

  it('runs instant what-if simulations and historical effectiveness backtest', () => {
    const ds = loadRealCsvs();
    const eng = buildFeatureStore(ds, MODEL_ARTIFACT.encodings.items, MODEL_ARTIFACT.encodings.categories);
    const horizon = buildHorizonFeatures(eng, 7);
    const pRow = horizon.upcomingPeriods[0];
    const iRows = horizon.upcomingItemsByKey.get(`${pRow.date}|${pRow.time_period}`)!;

    const sim = runWhatIfSimulation(
      pRow,
      iRows,
      {},
      {
        promotionIntensity: 1.2,
        eventIntensity: 2,
        inventoryScalePct: 100,
        preparationBufferPct: 10,
        demandMultiplier: 1.25,
      },
      true
    );
    expect(sim.summary.simulatedDemand).toBeGreaterThan(sim.summary.baselineDemand);
    expect(sim.summary.simulatedPrepTotal).toBeGreaterThan(sim.summary.baselinePrepTotal);

    const backtest = computeBacktestEffectiveness(eng, true);
    expect(backtest.evaluatedPeriods).toBeGreaterThan(50);
    expect(backtest.wastageReductionPct).toBeGreaterThan(0);
  });
});
