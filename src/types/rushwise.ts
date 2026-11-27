export type TimePeriod = 'Lunch' | 'Dinner';
export type OrderChannel = 'Dine-in' | 'Takeaway' | 'Delivery';
export type RushLevel = 'LOW' | 'NORMAL' | 'HIGH';
export type RiskCategory = 'LOW RISK' | 'MODERATE RISK' | 'HIGH RISK' | 'CRITICAL';
export type PageId =
  | 'overview'
  | 'forecast'
  | 'menu'
  | 'kitchen'
  | 'risks'
  | 'simulation'
  | 'data';

export interface OrderRow {
  date: string;
  time_period: TimePeriod;
  menu_item: string;
  item_category: string;
  quantity_ordered: number;
  order_channel: OrderChannel;
  order_id?: string;
}

export interface PreparationRow {
  date: string;
  time_period: TimePeriod;
  menu_item: string;
  item_category: string;
  quantity_prepared: number;
  quantity_sold: number;
  unsold_quantity: number;
  shortage_quantity: number;
  preparation_time_minutes: number;
  synthetic_waste_flag: number;
}

export interface CalendarRow {
  date: string;
  day_of_week: string;
  is_weekend: number;
  is_holiday: number;
  holiday_name: string;
  is_festival_or_event: number;
  event_name: string;
  is_promotion: number;
  promotion_type: string;
  weather_condition?: string;
  notes?: string;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  file: 'orders.csv' | 'menu_preparation.csv' | 'calendar.csv' | 'cross-file';
  code: string;
  message: string;
  count: number;
  examples?: string[];
}

export interface FileValidationSummary {
  fileName: string;
  loaded: boolean;
  rowCount: number;
  missingValues: number;
  invalidDates: number;
  negativeQuantities: number;
  duplicateIds: number;
  missingColumns: string[];
  dateMin: string | null;
  dateMax: string | null;
}

export interface DatasetSummary {
  totalOrderRows: number;
  totalOrderUnits: number;
  totalPreparationRows: number;
  totalCalendarDays: number;
  uniqueMenuItems: number;
  menuItems: string[];
  categories: string[];
  channels: string[];
  dateMin: string;
  dateMax: string;
  calendarSpanDays: number;
  missingCalendarDates: string[];
  calendarCoveragePct: number;
  totalMissingValues: number;
  unknownMenuItems: string[];
  orderVsPrepMismatches: number;
  qualityStatus: 'HEALTHY' | 'WARNINGS' | 'ERRORS';
  files: {
    orders: FileValidationSummary;
    preparation: FileValidationSummary;
    calendar: FileValidationSummary;
  };
  issues: ValidationIssue[];
}

export interface IngestedDataset {
  orders: OrderRow[];
  preparation: PreparationRow[];
  calendar: CalendarRow[];
  summary: DatasetSummary;
  sourceLabel: string;
  loadedAt: string;
}

export interface PeriodFeatureRow {
  date: string;
  time_period: TimePeriod;
  period_code: number;
  is_lunch: number;
  is_dinner: number;
  dow_num: number;
  day_name: string;
  dom_num: number;
  month_num: number;
  is_weekend: number;
  is_holiday: number;
  holiday_name: string;
  is_festival_or_event: number;
  event_name: string;
  is_promotion: number;
  promotion_type: string;
  event_intensity: number;
  weather_condition_code: number;
  prev_day_demand: number;
  same_weekday_prev_week: number;
  rolling_3p_avg: number;
  rolling_7d_avg: number;
  rolling_14d_avg: number;
  rolling_30d_avg: number;
  prev_comparable_period: number;
  demand_trend: number;
  hist_wastage_rate_7d: number;
  wma_baseline: number;
  overall_hist_avg: number;
  channel_dinein_share: number;
  channel_takeaway_share: number;
  channel_delivery_share: number;
  actual_sold: number | null;
  actual_prepared: number | null;
  actual_unsold: number | null;
  actual_shortage: number | null;
  history_count: number;
}

export interface ItemFeatureRow {
  date: string;
  time_period: TimePeriod;
  menu_item: string;
  item_category: string;
  item_idx: number;
  cat_idx: number;
  period_code: number;
  dow_num: number;
  dom_num: number;
  month_num: number;
  is_weekend: number;
  is_holiday: number;
  is_festival_or_event: number;
  is_promotion: number;
  event_intensity: number;
  weather_condition_code: number;
  prev_day_demand: number;
  same_weekday_prev_week: number;
  rolling_3p_avg: number;
  rolling_7d_avg: number;
  rolling_14d_avg: number;
  rolling_30d_avg: number;
  prev_comparable_period: number;
  item_demand_trend: number;
  hist_prep_7d: number;
  hist_unsold_7d: number;
  hist_wastage_rate_7d: number;
  avg_prep_time_hist: number;
  overall_hist_avg: number;
  wma_baseline: number;
  hist_std: number;
  hist_waste_flags_30d: number;
  history_count: number;
  actual_sold: number | null;
  actual_prepared: number | null;
  actual_unsold: number | null;
  actual_shortage: number | null;
}

export interface ExportedTree {
  l: number[];
  r: number[];
  f: number[];
  t: number[];
  v: number[] | number[][];
}

export interface ExportedIsolationTree {
  l: number[];
  r: number[];
  f: number[];
  t: number[];
  n: number[];
  max_samples: number;
}

export interface FeatureImportanceItem {
  feature: string;
  importance: number;
}

export interface RegressionMetrics {
  mae: number;
  rmse: number;
  wape_pct: number;
  r2: number;
}

export interface ModelArtifact {
  meta: {
    version: string;
    trained_at: string;
    dataset_start: string;
    dataset_end: string;
    warmup_cutoff: string;
    chronological_split_date: string;
    train_days: number;
    test_days: number;
    train_rows_item: number;
    test_rows_item: number;
    hardware: {
      nvidia_gpu: string | null;
      vram_mib: string | null;
      nvcc_available: boolean;
      torch_version: string | null;
      torch_cuda_available: boolean;
      sklearn_version: string | null;
      training_device: string;
      note: string;
    };
  };
  encodings: {
    items: string[];
    categories: string[];
    rush_classes: RushLevel[];
  };
  thresholds: Record<
    TimePeriod,
    { p25: number; p50: number; p75: number; p95: number; min: number; max: number }
  >;
  metrics: {
    period_rf: RegressionMetrics;
    period_wma: RegressionMetrics;
    item_rf: RegressionMetrics;
    item_wma: RegressionMetrics;
    rush_classifier: { accuracy: number; macro_f1: number };
  };
  wma_calibration: {
    period: { weights: number[]; train_mae: number };
    item: { weights: number[]; train_mae: number };
  };
  explainability: {
    period_permutation_importance: FeatureImportanceItem[];
    item_permutation_importance: FeatureImportanceItem[];
    period_rf_impurity_importance: FeatureImportanceItem[];
    item_rf_impurity_importance: FeatureImportanceItem[];
  };
  residuals: {
    period: Record<TimePeriod, { p10: number; p90: number; std: number }>;
    item: Record<
      string,
      { p10: number; p25: number; p50: number; p75: number; p90: number; std: number; mae: number }
    >;
  };
  models: {
    period_rf: { features: string[]; trees: ExportedTree[] };
    item_rf: { features: string[]; trees: ExportedTree[] };
    rush_rf: { features: string[]; classes: RushLevel[]; trees: ExportedTree[] };
    isolation_forest: {
      features: string[];
      offset: number;
      max_samples: number;
      trees: ExportedIsolationTree[];
    };
  };
}

export interface ChannelBreakdown {
  dineIn: number;
  takeaway: number;
  delivery: number;
  dineInPct: number;
  takeawayPct: number;
  deliveryPct: number;
}

export interface PeriodForecast {
  date: string;
  time_period: TimePeriod;
  day_name: string;
  is_weekend: boolean;
  is_holiday: boolean;
  holiday_name: string;
  is_festival_or_event: boolean;
  event_name: string;
  is_promotion: boolean;
  promotion_type: string;
  event_intensity: number;
  rfPrediction: number;
  wmaPrediction: number;
  predictedDemand: number;
  lowerBound: number;
  upperBound: number;
  historicalComparableAvg: number;
  demandGrowthPct: number;
  rushLevel: RushLevel;
  rushProbabilities: Record<RushLevel, number>;
  rushIntensityScore: number;
  confidencePct: number;
  anomalyDetected: boolean;
  anomalyDirection: 'SPIKE' | 'DROP' | 'NONE';
  anomalyZScore: number;
  isolationScore: number;
  channels: ChannelBreakdown;
  explanation: string;
  topDrivers: { label: string; impact: string; positive: boolean }[];
  actualSold: number | null;
  usingBundledRF: boolean;
}

export interface ItemForecast {
  date: string;
  time_period: TimePeriod;
  menu_item: string;
  item_category: string;
  rfPrediction: number;
  wmaPrediction: number;
  predictedDemand: number;
  lowerBound: number;
  upperBound: number;
  historicalAvg: number;
  demandGrowthPct: number;
  confidencePct: number;
  confidenceLabel: 'HIGH' | 'MEDIUM' | 'LOW';
  spikeStatus: 'SPIKE' | 'ELEVATED' | 'NORMAL' | 'LOW';
  zScore: number;
  residualStd: number;
  histWastageRatePct: number;
  histPrepTimeMin: number;
  histWasteFlags30d: number;
  historyCount: number;
  explanation: string;
  actualSold: number | null;
  actualPrepared: number | null;
  actualUnsold: number | null;
  actualShortage: number | null;
}

export interface PrepRecommendation {
  menu_item: string;
  item_category: string;
  time_period: TimePeriod;
  expectedDemand: number;
  lowerBound: number;
  upperBound: number;
  availableInventory: number;
  recommendedTargetStock: number;
  additionalToPrepare: number;
  preparationTimeMinutes: number;
  estimatedPrepStartTime: string;
  shortageRiskPct: number;
  wastageRiskPct: number;
  expectedShortageUnits: number;
  expectedWastageUnits: number;
  riskCategory: RiskCategory;
  underageCost: number;
  overageCost: number;
  criticalRatio: number;
  histWastageRatePct: number;
  wastageRiskScore: number;
  explanation: string;
}

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'INFO';
export type AlertCategory =
  | 'CRITICAL_SHORTAGE'
  | 'STOCKOUT_RISK'
  | 'DEMAND_SPIKE'
  | 'UNUSUAL_PATTERN'
  | 'HIGH_WASTAGE'
  | 'UNRELIABLE_FORECAST';

export interface AlertItem {
  id: string;
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  menu_item: string | null;
  time_period: TimePeriod;
  date: string;
  metricValue: string;
  explanation: string;
  recommendedAction: string;
}

export interface WastageItemStat {
  menu_item: string;
  item_category: string;
  totalPrepared: number;
  totalSold: number;
  totalUnsold: number;
  totalShortage: number;
  wastageRatePct: number;
  wasteFlagCount: number;
  demandCV: number;
  wastageRiskScore: number;
}

export interface SimulationParams {
  promotionIntensity: number; // 0 to 1.5 (0 = none, 1 = standard promo, 1.5 = aggressive)
  eventIntensity: number; // 0 to 3
  inventoryScalePct: number; // 50 to 150 (% of default starting inventory)
  preparationBufferPct: number; // -20 to +30 (%)
  demandMultiplier: number; // 0.7 to 1.6
}

export interface SimulationResult {
  baselinePeriod: PeriodForecast;
  simulatedPeriod: PeriodForecast;
  baselineItems: ItemForecast[];
  simulatedItems: ItemForecast[];
  baselinePreps: PrepRecommendation[];
  simulatedPreps: PrepRecommendation[];
  summary: {
    baselineDemand: number;
    simulatedDemand: number;
    baselinePrepTotal: number;
    simulatedPrepTotal: number;
    baselineShortageUnits: number;
    simulatedShortageUnits: number;
    baselineWastageUnits: number;
    simulatedWastageUnits: number;
    shortageDeltaUnits: number;
    wastageDeltaUnits: number;
    estimatedNetImpactInr: number;
  };
}

export interface BacktestEffectiveness {
  evaluatedPeriods: number;
  dateStart: string;
  dateEnd: string;
  historicalPreparedTotal: number;
  rushwiseTargetTotal: number;
  historicalUnsoldTotal: number;
  rushwiseExpectedUnsoldTotal: number;
  historicalShortageTotal: number;
  rushwiseExpectedShortageTotal: number;
  wastageReductionPct: number;
  shortageReductionPct: number;
  periodComparison: {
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
  }[];
}
