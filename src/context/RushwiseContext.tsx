import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ingestCsvTexts, loadBundledDatasets } from '../engine/csvIngestion';
import {
  buildFeatureStore,
  buildHorizonFeatures,
  EngineeredDataset,
  UpcomingContextOverride,
} from '../engine/featureEngineering';
import {
  buildDefaultInventoryMap,
  computeWastageIntelligence,
  generateOperationalAlerts,
  optimizeKitchenItem,
} from '../engine/kitchenOptimizer';
import { forecastItem, forecastPeriod, MODEL_ARTIFACT } from '../engine/mlInference';
import {
  computeBacktestEffectiveness,
  DEFAULT_SIMULATION_PARAMS,
  runWhatIfSimulation,
} from '../engine/simulationEngine';
import {
  AlertItem,
  BacktestEffectiveness,
  IngestedDataset,
  ItemFeatureRow,
  ItemForecast,
  PageId,
  PeriodFeatureRow,
  PeriodForecast,
  PrepRecommendation,
  SimulationParams,
  SimulationResult,
  TimePeriod,
  WastageItemStat,
} from '../types/rushwise';

const LS_INVENTORY_KEY = 'rushwise_inventory_v1';
const LS_CAL_OVERRIDES_KEY = 'rushwise_cal_overrides_v1';
const LS_SIM_PARAMS_KEY = 'rushwise_sim_params_v1';

interface RushwiseContextValue {
  activePage: PageId;
  setActivePage: (p: PageId) => void;
  loading: boolean;
  error: string | null;
  dataset: IngestedDataset | null;
  engineered: EngineeredDataset | null;
  knownItemsMatch: boolean;
  availableTargetDates: { date: string; isUpcoming: boolean; label: string }[];
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  selectedPeriod: TimePeriod;
  setSelectedPeriod: (p: TimePeriod) => void;
  contextOverrides: Record<string, UpcomingContextOverride>;
  updateDateContext: (date: string, patch: Partial<UpcomingContextOverride>) => void;
  upcomingPeriodForecasts: PeriodForecast[];
  historicalPeriodForecasts: PeriodForecast[];
  currentPeriodForecast: PeriodForecast | null;
  currentItemForecasts: ItemForecast[];
  inventoryMap: Record<string, number>;
  updateInventoryItem: (menuItem: string, qty: number) => void;
  resetInventoryDefaults: () => void;
  prepRecommendations: PrepRecommendation[];
  wastageIntel: {
    overallWastageRatePct: number;
    totalPrepared: number;
    totalUnsold: number;
    totalShortage: number;
    byItem: WastageItemStat[];
    byPeriod: { period: TimePeriod; wastageRatePct: number; unsold: number; prepared: number }[];
    byCategory: { category: string; wastageRatePct: number; unsold: number; prepared: number }[];
    monthlyTrend: { month: string; wastageRatePct: number; unsold: number; shortage: number }[];
  } | null;
  alerts: AlertItem[];
  simulationParams: SimulationParams;
  setSimulationParams: React.Dispatch<React.SetStateAction<SimulationParams>>;
  simulationResult: SimulationResult | null;
  backtestEffectiveness: BacktestEffectiveness | null;
  reloadBundled: () => Promise<void>;
  uploadCustomCsvs: (ordersCsv: string, prepCsv: string, calendarCsv: string, label: string) => void;
}

const RushwiseContext = createContext<RushwiseContextValue | null>(null);

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const RushwiseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dataset, setDataset] = useState<IngestedDataset | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<TimePeriod>('Dinner');

  const [contextOverrides, setContextOverrides] = useState<Record<string, UpcomingContextOverride>>(() =>
    readStorage(LS_CAL_OVERRIDES_KEY, {})
  );
  const [inventoryOverrides, setInventoryOverrides] = useState<Record<string, number>>(() =>
    readStorage(LS_INVENTORY_KEY, {})
  );
  const [simulationParams, setSimulationParams] = useState<SimulationParams>(() =>
    readStorage(LS_SIM_PARAMS_KEY, DEFAULT_SIMULATION_PARAMS)
  );

  useEffect(() => {
    try {
      localStorage.setItem(LS_CAL_OVERRIDES_KEY, JSON.stringify(contextOverrides));
    } catch {
      // ignore storage quota errors
    }
  }, [contextOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_INVENTORY_KEY, JSON.stringify(inventoryOverrides));
    } catch {
      // ignore
    }
  }, [inventoryOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SIM_PARAMS_KEY, JSON.stringify(simulationParams));
    } catch {
      // ignore
    }
  }, [simulationParams]);

  const reloadBundled = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ds = await loadBundledDatasets();
      setDataset(ds);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bundled datasets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadBundled();
  }, [reloadBundled]);

  const uploadCustomCsvs = useCallback(
    (ordersCsv: string, prepCsv: string, calendarCsv: string, label: string) => {
      try {
        setError(null);
        const ds = ingestCsvTexts(ordersCsv, prepCsv, calendarCsv, label);
        setDataset(ds);
        setSelectedDate('');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to parse uploaded CSV files.');
      }
    },
    []
  );

  const knownItemsMatch = useMemo(() => {
    if (!dataset) return true;
    const trainedItems = new Set(MODEL_ARTIFACT.encodings.items);
    return (
      dataset.summary.menuItems.length > 0 &&
      dataset.summary.menuItems.every((it) => trainedItems.has(it))
    );
  }, [dataset]);

  const engineered = useMemo(() => {
    if (!dataset) return null;
    return buildFeatureStore(
      dataset,
      MODEL_ARTIFACT.encodings.items,
      MODEL_ARTIFACT.encodings.categories
    );
  }, [dataset]);

  const horizon = useMemo(() => {
    if (!engineered) return null;
    return buildHorizonFeatures(engineered, 7, contextOverrides);
  }, [engineered, contextOverrides]);

  const availableTargetDates = useMemo(() => {
    if (!engineered || !horizon) return [];
    const upcomingDates = Array.from(new Set(horizon.upcomingPeriods.map((p) => p.date))).map((d) => ({
      date: d,
      isUpcoming: true,
      label: `${d} (Upcoming Forecast)`,
    }));
    const testDates = engineered.uniqueDates
      .filter((d) => d >= engineered.splitDate)
      .slice(-14)
      .reverse()
      .map((d) => ({
        date: d,
        isUpcoming: false,
        label: `${d} (Historical Backtest)`,
      }));
    return [...upcomingDates, ...testDates];
  }, [engineered, horizon]);

  useEffect(() => {
    if (availableTargetDates.length > 0 && !availableTargetDates.some((d) => d.date === selectedDate)) {
      setSelectedDate(availableTargetDates[0].date);
    }
  }, [availableTargetDates, selectedDate]);

  const customThresholds = useMemo(() => {
    if (!engineered || knownItemsMatch) return undefined;
    const buildTh = (period: TimePeriod) => {
      const vals = engineered.periodRows
        .filter((r) => r.time_period === period && r.actual_sold !== null)
        .map((r) => r.actual_sold as number)
        .sort((a, b) => a - b);
      if (vals.length === 0) return MODEL_ARTIFACT.thresholds[period];
      const q = (p: number) => vals[Math.min(vals.length - 1, Math.floor(p * (vals.length - 1)))];
      return { p25: q(0.25), p75: q(0.75), p95: q(0.95), min: vals[0], max: vals[vals.length - 1] };
    };
    return { Lunch: buildTh('Lunch'), Dinner: buildTh('Dinner') };
  }, [engineered, knownItemsMatch]);

  const upcomingPeriodForecasts = useMemo(() => {
    if (!horizon) return [];
    return horizon.upcomingPeriods.map((p) => forecastPeriod(p, knownItemsMatch, customThresholds));
  }, [horizon, knownItemsMatch, customThresholds]);

  const historicalPeriodForecasts = useMemo(() => {
    if (!engineered) return [];
    return engineered.periodRows
      .filter((p) => p.history_count >= 7)
      .map((p) => forecastPeriod(p, knownItemsMatch, customThresholds));
  }, [engineered, knownItemsMatch, customThresholds]);

  const { currentPeriodRow, currentItemRows } = useMemo<{
    currentPeriodRow: PeriodFeatureRow | null;
    currentItemRows: ItemFeatureRow[];
  }>(() => {
    if (!engineered || !horizon || !selectedDate) {
      return { currentPeriodRow: null, currentItemRows: [] };
    }
    const upMatch = horizon.upcomingPeriods.find(
      (p) => p.date === selectedDate && p.time_period === selectedPeriod
    );
    if (upMatch) {
      return {
        currentPeriodRow: upMatch,
        currentItemRows: horizon.upcomingItemsByKey.get(`${selectedDate}|${selectedPeriod}`) ?? [],
      };
    }
    const histMatch = engineered.periodRows.find(
      (p) => p.date === selectedDate && p.time_period === selectedPeriod
    );
    const histItems = engineered.itemRows.filter(
      (it) => it.date === selectedDate && it.time_period === selectedPeriod
    );
    return { currentPeriodRow: histMatch ?? null, currentItemRows: histItems };
  }, [engineered, horizon, selectedDate, selectedPeriod]);

  const currentPeriodForecast = useMemo(() => {
    if (!currentPeriodRow) return null;
    return forecastPeriod(currentPeriodRow, knownItemsMatch, customThresholds);
  }, [currentPeriodRow, knownItemsMatch, customThresholds]);

  const currentItemForecasts = useMemo(() => {
    return currentItemRows
      .map((r) => forecastItem(r, knownItemsMatch))
      .sort((a, b) => b.predictedDemand - a.predictedDemand);
  }, [currentItemRows, knownItemsMatch]);

  const defaultInventoryMap = useMemo(() => {
    return buildDefaultInventoryMap(currentItemForecasts);
  }, [currentItemForecasts]);

  const inventoryMap = useMemo(() => {
    const merged: Record<string, number> = { ...defaultInventoryMap };
    Object.keys(merged).forEach((item) => {
      if (inventoryOverrides[item] !== undefined) {
        merged[item] = inventoryOverrides[item];
      }
    });
    return merged;
  }, [defaultInventoryMap, inventoryOverrides]);

  const updateInventoryItem = useCallback((menuItem: string, qty: number) => {
    setInventoryOverrides((prev) => ({
      ...prev,
      [menuItem]: Math.max(0, Math.round(qty)),
    }));
  }, []);

  const resetInventoryDefaults = useCallback(() => {
    setInventoryOverrides({});
  }, []);

  const updateDateContext = useCallback((date: string, patch: Partial<UpcomingContextOverride>) => {
    setContextOverrides((prev) => ({
      ...prev,
      [date]: { ...prev[date], ...patch },
    }));
  }, []);

  const prepRecommendations = useMemo(() => {
    return currentItemForecasts.map((it) =>
      optimizeKitchenItem(it, inventoryMap[it.menu_item] ?? 0, 0)
    );
  }, [currentItemForecasts, inventoryMap]);

  const wastageIntel = useMemo(() => {
    if (!dataset) return null;
    return computeWastageIntelligence(dataset.preparation);
  }, [dataset]);

  const alerts = useMemo(() => {
    if (!currentPeriodForecast || !wastageIntel) return [];
    return generateOperationalAlerts(
      currentPeriodForecast,
      currentItemForecasts,
      prepRecommendations,
      wastageIntel.byItem
    );
  }, [currentPeriodForecast, currentItemForecasts, prepRecommendations, wastageIntel]);

  const simulationResult = useMemo(() => {
    if (!currentPeriodRow || currentItemRows.length === 0) return null;
    return runWhatIfSimulation(
      currentPeriodRow,
      currentItemRows,
      inventoryMap,
      simulationParams,
      knownItemsMatch,
      customThresholds
    );
  }, [currentPeriodRow, currentItemRows, inventoryMap, simulationParams, knownItemsMatch, customThresholds]);

  const backtestEffectiveness = useMemo(() => {
    if (!engineered) return null;
    return computeBacktestEffectiveness(engineered, knownItemsMatch);
  }, [engineered, knownItemsMatch]);

  const value: RushwiseContextValue = {
    activePage,
    setActivePage,
    loading,
    error,
    dataset,
    engineered,
    knownItemsMatch,
    availableTargetDates,
    selectedDate,
    setSelectedDate,
    selectedPeriod,
    setSelectedPeriod,
    contextOverrides,
    updateDateContext,
    upcomingPeriodForecasts,
    historicalPeriodForecasts,
    currentPeriodForecast,
    currentItemForecasts,
    inventoryMap,
    updateInventoryItem,
    resetInventoryDefaults,
    prepRecommendations,
    wastageIntel,
    alerts,
    simulationParams,
    setSimulationParams,
    simulationResult,
    backtestEffectiveness,
    reloadBundled,
    uploadCustomCsvs,
  };

  return <RushwiseContext.Provider value={value}>{children}</RushwiseContext.Provider>;
};

export function useRushwise(): RushwiseContextValue {
  const ctx = useContext(RushwiseContext);
  if (!ctx) throw new Error('useRushwise must be used inside RushwiseProvider');
  return ctx;
}
