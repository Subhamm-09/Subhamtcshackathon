import { addDays, format, parseISO } from 'date-fns';
import {
  CalendarRow,
  IngestedDataset,
  ItemFeatureRow,
  PeriodFeatureRow,
  TimePeriod,
} from '../types/rushwise';

export interface UpcomingContextOverride {
  is_holiday?: number;
  holiday_name?: string;
  is_festival_or_event?: number;
  event_name?: string;
  is_promotion?: number;
  promotion_type?: string;
  event_intensity?: number;
  weather_condition_code?: number;
}

export interface EngineeredDataset {
  periodRows: PeriodFeatureRow[];
  itemRows: ItemFeatureRow[];
  items: string[];
  categories: string[];
  itemToCategory: Record<string, string>;
  uniqueDates: string[];
  latestDate: string;
  splitDate: string;
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function getPythonDow(dateStr: string): number {
  const dt = parseISO(dateStr);
  // JS getDay(): Sun=0, Mon=1..Sat=6 -> Python dayofweek: Mon=0..Sun=6
  return (dt.getDay() + 6) % 7;
}

export function computeEventIntensity(cal: Pick<CalendarRow, 'is_holiday' | 'is_festival_or_event' | 'is_promotion'>): number {
  if (cal.is_holiday === 1 && cal.is_festival_or_event === 1) return 3;
  if (cal.is_festival_or_event === 1 || cal.is_holiday === 1) return 2;
  if (cal.is_promotion === 1) return 1;
  return 0;
}

export function encodeWeather(weather?: string): number {
  const w = (weather ?? '').toLowerCase();
  if (!w || w === 'clear' || w === 'sunny') return 0;
  if (w.includes('rain') || w.includes('storm')) return 2;
  return 1;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

function sum(arr: number[]): number {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s;
}

function stdDev(arr: number[]): number {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  let v = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    v += d * d;
  }
  return Math.sqrt(v / arr.length);
}

export function buildFeatureStore(
  dataset: IngestedDataset,
  knownItemOrder?: string[],
  knownCatOrder?: string[]
): EngineeredDataset {
  const calMap = new Map<string, CalendarRow>();
  dataset.calendar.forEach((c) => calMap.set(c.date, c));

  // Aggregate order channels per (date, time_period, menu_item)
  const chItemMap = new Map<string, { dine: number; take: number; deliv: number }>();
  const chPeriodMap = new Map<string, { dine: number; take: number; deliv: number }>();

  dataset.orders.forEach((o) => {
    const ik = `${o.date}|${o.time_period}|${o.menu_item}`;
    const pk = `${o.date}|${o.time_period}`;
    const ic = chItemMap.get(ik) ?? { dine: 0, take: 0, deliv: 0 };
    const pc = chPeriodMap.get(pk) ?? { dine: 0, take: 0, deliv: 0 };

    if (o.order_channel === 'Dine-in') {
      ic.dine += o.quantity_ordered;
      pc.dine += o.quantity_ordered;
    } else if (o.order_channel === 'Takeaway') {
      ic.take += o.quantity_ordered;
      pc.take += o.quantity_ordered;
    } else {
      ic.deliv += o.quantity_ordered;
      pc.deliv += o.quantity_ordered;
    }
    chItemMap.set(ik, ic);
    chPeriodMap.set(pk, pc);
  });

  const rawItems = Array.from(new Set(dataset.preparation.map((p) => p.menu_item))).sort();
  const rawCats = Array.from(new Set(dataset.preparation.map((p) => p.item_category))).sort();

  const items = knownItemOrder && rawItems.every((i) => knownItemOrder.includes(i)) ? knownItemOrder : rawItems;
  const categories = knownCatOrder && rawCats.every((c) => knownCatOrder.includes(c)) ? knownCatOrder : rawCats;

  const itemToIdx = new Map(items.map((it, i) => [it, i]));
  const catToIdx = new Map(categories.map((c, i) => [c, i]));
  const itemToCategory: Record<string, string> = {};
  dataset.preparation.forEach((p) => {
    itemToCategory[p.menu_item] = p.item_category;
  });

  // Sort preparation rows chronologically
  const sortedPrep = [...dataset.preparation].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.time_period !== b.time_period) return a.time_period === 'Lunch' ? -1 : 1;
    return a.menu_item.localeCompare(b.menu_item);
  });

  // Group strictly prior history per (menu_item, time_period)
  const itemHistMap = new Map<
    string,
    {
      dow: number;
      sold: number;
      prep: number;
      unsold: number;
      ptime: number;
      wasteFlag: number;
    }[]
  >();

  const itemRows: ItemFeatureRow[] = [];

  for (const row of sortedPrep) {
    const cal = calMap.get(row.date);
    const dow = getPythonDow(row.date);
    const dt = parseISO(row.date);
    const dom = dt.getDate();
    const month = dt.getMonth() + 1;
    const isWeekend = cal ? cal.is_weekend : dow >= 5 ? 1 : 0;
    const isHoliday = cal?.is_holiday ?? 0;
    const isFestival = cal?.is_festival_or_event ?? 0;
    const isPromo = cal?.is_promotion ?? 0;
    const eventIntensity = cal ? computeEventIntensity(cal) : 0;
    const weatherCode = encodeWeather(cal?.weather_condition);
    const periodCode = row.time_period === 'Dinner' ? 1 : 0;

    const key = `${row.menu_item}|${row.time_period}`;
    const hist = itemHistMap.get(key) ?? [];

    let prevDay = 0;
    let sameWdPrevWk = 0;
    let prevComparable = 0;
    let r3 = 0;
    let r7 = 0;
    let r14 = 0;
    let r30 = 0;
    let overallAvg = 0;
    let trend = 0;
    let hp7 = 0;
    let hu7 = 0;
    let hwRate7 = 0;
    let apt = row.preparation_time_minutes;
    let wma = 0;
    let histStd = 0;
    let wasteFlags30 = 0;

    if (hist.length > 0) {
      const soldArr = hist.map((h) => h.sold);
      const sameDow = hist.filter((h) => h.dow === dow).map((h) => h.sold);

      prevDay = soldArr[soldArr.length - 1];
      overallAvg = mean(soldArr);
      sameWdPrevWk = sameDow.length > 0 ? sameDow[sameDow.length - 1] : overallAvg;
      prevComparable = sameDow.length > 0 ? mean(sameDow.slice(-4)) : overallAvg;

      r3 = mean(soldArr.slice(-3));
      r7 = mean(soldArr.slice(-7));
      r14 = mean(soldArr.slice(-14));
      r30 = mean(soldArr.slice(-30));
      trend = (r7 - r30) / Math.max(r30, 1);

      const last7 = hist.slice(-7);
      hp7 = mean(last7.map((h) => h.prep));
      hu7 = mean(last7.map((h) => h.unsold));
      const sumP7 = sum(last7.map((h) => h.prep));
      const sumU7 = sum(last7.map((h) => h.unsold));
      hwRate7 = sumU7 / Math.max(sumP7, 1);

      apt = mean(hist.slice(-14).map((h) => h.ptime));
      wma = 0.4 * prevComparable + 0.3 * r3 + 0.2 * r7 + 0.1 * overallAvg;
      histStd = stdDev(soldArr.slice(-30));
      wasteFlags30 = sum(hist.slice(-30).map((h) => h.wasteFlag));
    }

    itemRows.push({
      date: row.date,
      time_period: row.time_period,
      menu_item: row.menu_item,
      item_category: row.item_category,
      item_idx: itemToIdx.get(row.menu_item) ?? 0,
      cat_idx: catToIdx.get(row.item_category) ?? 0,
      period_code: periodCode,
      dow_num: dow,
      dom_num: dom,
      month_num: month,
      is_weekend: isWeekend,
      is_holiday: isHoliday,
      is_festival_or_event: isFestival,
      is_promotion: isPromo,
      event_intensity: eventIntensity,
      weather_condition_code: weatherCode,
      prev_day_demand: prevDay,
      same_weekday_prev_week: sameWdPrevWk,
      rolling_3p_avg: r3,
      rolling_7d_avg: r7,
      rolling_14d_avg: r14,
      rolling_30d_avg: r30,
      prev_comparable_period: prevComparable,
      item_demand_trend: trend,
      hist_prep_7d: hp7,
      hist_unsold_7d: hu7,
      hist_wastage_rate_7d: hwRate7,
      avg_prep_time_hist: apt,
      overall_hist_avg: overallAvg,
      wma_baseline: wma,
      hist_std: histStd,
      hist_waste_flags_30d: wasteFlags30,
      history_count: hist.length,
      actual_sold: row.quantity_sold,
      actual_prepared: row.quantity_prepared,
      actual_unsold: row.unsold_quantity,
      actual_shortage: row.shortage_quantity,
    });

    // Append AFTER feature construction (strict no-leakage invariant)
    hist.push({
      dow,
      sold: row.quantity_sold,
      prep: row.quantity_prepared,
      unsold: row.unsold_quantity,
      ptime: row.preparation_time_minutes,
      wasteFlag: row.synthetic_waste_flag,
    });
    itemHistMap.set(key, hist);
  }

  // Aggregate period-level rows chronologically
  const periodAggMap = new Map<
    string,
    {
      date: string;
      time_period: TimePeriod;
      sold: number;
      prep: number;
      unsold: number;
      shortage: number;
    }
  >();

  for (const row of sortedPrep) {
    const pk = `${row.date}|${row.time_period}`;
    const existing = periodAggMap.get(pk) ?? {
      date: row.date,
      time_period: row.time_period,
      sold: 0,
      prep: 0,
      unsold: 0,
      shortage: 0,
    };
    existing.sold += row.quantity_sold;
    existing.prep += row.quantity_prepared;
    existing.unsold += row.unsold_quantity;
    existing.shortage += row.shortage_quantity;
    periodAggMap.set(pk, existing);
  }

  const sortedPeriods = Array.from(periodAggMap.values()).sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.time_period === 'Lunch' ? -1 : 1;
  });

  const periodHistMap = new Map<
    TimePeriod,
    {
      dow: number;
      sold: number;
      prep: number;
      unsold: number;
      dine: number;
      take: number;
      deliv: number;
    }[]
  >();

  const periodRows: PeriodFeatureRow[] = [];

  for (const p of sortedPeriods) {
    const cal = calMap.get(p.date);
    const dow = getPythonDow(p.date);
    const dt = parseISO(p.date);
    const dom = dt.getDate();
    const month = dt.getMonth() + 1;
    const isWeekend = cal ? cal.is_weekend : dow >= 5 ? 1 : 0;
    const isHoliday = cal?.is_holiday ?? 0;
    const isFestival = cal?.is_festival_or_event ?? 0;
    const isPromo = cal?.is_promotion ?? 0;
    const eventIntensity = cal ? computeEventIntensity(cal) : 0;
    const weatherCode = encodeWeather(cal?.weather_condition);
    const periodCode = p.time_period === 'Dinner' ? 1 : 0;
    const ch = chPeriodMap.get(`${p.date}|${p.time_period}`) ?? { dine: 0, take: 0, deliv: 0 };

    const hist = periodHistMap.get(p.time_period) ?? [];

    let prevDay = 0;
    let sameWdPrevWk = 0;
    let prevComparable = 0;
    let r3 = 0;
    let r7 = 0;
    let r14 = 0;
    let r30 = 0;
    let overallAvg = 0;
    let trend = 0;
    let hwRate7 = 0;
    let wma = 0;
    let dineShare = 0.48;
    let takeShare = 0.27;
    let delivShare = 0.25;

    if (hist.length > 0) {
      const soldArr = hist.map((h) => h.sold);
      const sameDow = hist.filter((h) => h.dow === dow).map((h) => h.sold);

      prevDay = soldArr[soldArr.length - 1];
      overallAvg = mean(soldArr);
      sameWdPrevWk = sameDow.length > 0 ? sameDow[sameDow.length - 1] : overallAvg;
      prevComparable = sameDow.length > 0 ? mean(sameDow.slice(-4)) : overallAvg;

      r3 = mean(soldArr.slice(-3));
      r7 = mean(soldArr.slice(-7));
      r14 = mean(soldArr.slice(-14));
      r30 = mean(soldArr.slice(-30));
      trend = (r7 - r30) / Math.max(r30, 1);

      const last7 = hist.slice(-7);
      hwRate7 = sum(last7.map((h) => h.unsold)) / Math.max(sum(last7.map((h) => h.prep)), 1);
      wma = 0.4 * prevComparable + 0.3 * r3 + 0.2 * r7 + 0.1 * overallAvg;

      const last14 = hist.slice(-14);
      const dSum = sum(last14.map((h) => h.dine));
      const tSum = sum(last14.map((h) => h.take));
      const dlSum = sum(last14.map((h) => h.deliv));
      const chTot = Math.max(dSum + tSum + dlSum, 1);
      dineShare = dSum / chTot;
      takeShare = tSum / chTot;
      delivShare = dlSum / chTot;
    }

    periodRows.push({
      date: p.date,
      time_period: p.time_period,
      period_code: periodCode,
      is_lunch: periodCode === 0 ? 1 : 0,
      is_dinner: periodCode === 1 ? 1 : 0,
      dow_num: dow,
      day_name: cal?.day_of_week || DAY_NAMES[dow],
      dom_num: dom,
      month_num: month,
      is_weekend: isWeekend,
      is_holiday: isHoliday,
      holiday_name: cal?.holiday_name ?? '',
      is_festival_or_event: isFestival,
      event_name: cal?.event_name ?? '',
      is_promotion: isPromo,
      promotion_type: cal?.promotion_type ?? '',
      event_intensity: eventIntensity,
      weather_condition_code: weatherCode,
      prev_day_demand: prevDay,
      same_weekday_prev_week: sameWdPrevWk,
      rolling_3p_avg: r3,
      rolling_7d_avg: r7,
      rolling_14d_avg: r14,
      rolling_30d_avg: r30,
      prev_comparable_period: prevComparable,
      demand_trend: trend,
      hist_wastage_rate_7d: hwRate7,
      wma_baseline: wma,
      overall_hist_avg: overallAvg,
      channel_dinein_share: dineShare,
      channel_takeaway_share: takeShare,
      channel_delivery_share: delivShare,
      actual_sold: p.sold,
      actual_prepared: p.prep,
      actual_unsold: p.unsold,
      actual_shortage: p.shortage,
      history_count: hist.length,
    });

    hist.push({
      dow,
      sold: p.sold,
      prep: p.prep,
      unsold: p.unsold,
      dine: ch.dine,
      take: ch.take,
      deliv: ch.deliv,
    });
    periodHistMap.set(p.time_period, hist);
  }

  const uniqueDates = Array.from(new Set(periodRows.map((r) => r.date))).sort();
  const latestDate = uniqueDates[uniqueDates.length - 1] ?? '2025-06-29';
  const splitIdx = Math.max(1, Math.floor(uniqueDates.length * 0.8));
  const splitDate = uniqueDates[splitIdx] ?? latestDate;

  return {
    periodRows,
    itemRows,
    items,
    categories,
    itemToCategory,
    uniqueDates,
    latestDate,
    splitDate,
  };
}

/**
 * Builds feature vectors for an upcoming (future) date and time period using all
 * historical records strictly prior to `targetDate`, without any target leakage.
 */
export function buildHorizonFeatures(
  engineered: EngineeredDataset,
  horizonDays = 7,
  contextOverrides?: Record<string, UpcomingContextOverride>
): {
  upcomingPeriods: PeriodFeatureRow[];
  upcomingItemsByKey: Map<string, ItemFeatureRow[]>;
} {
  const upcomingPeriods: PeriodFeatureRow[] = [];
  const upcomingItemsByKey = new Map<string, ItemFeatureRow[]>();
  const baseDate = parseISO(engineered.latestDate);

  // Pre-seed rolling histories from observed data
  const periodHist = new Map<TimePeriod, PeriodFeatureRow[]>();
  (['Lunch', 'Dinner'] as TimePeriod[]).forEach((per) => {
    periodHist.set(
      per,
      engineered.periodRows.filter((r) => r.time_period === per)
    );
  });

  const itemHist = new Map<string, ItemFeatureRow[]>();
  engineered.itemRows.forEach((r) => {
    const k = `${r.menu_item}|${r.time_period}`;
    const arr = itemHist.get(k) ?? [];
    arr.push(r);
    itemHist.set(k, arr);
  });

  // Default realistic promotional/event schedule for upcoming demo week if user doesn't override
  for (let d = 1; d <= horizonDays; d++) {
    const dateStr = format(addDays(baseDate, d), 'yyyy-MM-dd');
    const dt = parseISO(dateStr);
    const dow = getPythonDow(dateStr);
    const dom = dt.getDate();
    const month = dt.getMonth() + 1;
    const isWeekend = dow >= 5 ? 1 : 0;
    const override = contextOverrides?.[dateStr];

    // Friday gets a synthetic combo promo if no override
    const defaultPromo = dow === 4 ? 1 : 0;
    const isHoliday = override?.is_holiday ?? 0;
    const isFestival = override?.is_festival_or_event ?? 0;
    const isPromo = override?.is_promotion ?? defaultPromo;
    const eventIntensity =
      override?.event_intensity ??
      computeEventIntensity({
        is_holiday: isHoliday,
        is_festival_or_event: isFestival,
        is_promotion: isPromo,
      });

    for (const period of ['Lunch', 'Dinner'] as TimePeriod[]) {
      const periodCode = period === 'Dinner' ? 1 : 0;
      const pHist = periodHist.get(period) ?? [];
      const soldArr = pHist.map((h) => h.actual_sold ?? h.wma_baseline);
      const sameDow = pHist
        .filter((h) => h.dow_num === dow)
        .map((h) => h.actual_sold ?? h.wma_baseline);

      const prevDay = soldArr[soldArr.length - 1] ?? 350;
      const overallAvg = mean(soldArr);
      const sameWdPrevWk = sameDow[sameDow.length - 1] ?? overallAvg;
      const prevComparable = sameDow.length > 0 ? mean(sameDow.slice(-4)) : overallAvg;
      const r3 = mean(soldArr.slice(-3));
      const r7 = mean(soldArr.slice(-7));
      const r14 = mean(soldArr.slice(-14));
      const r30 = mean(soldArr.slice(-30));
      const trend = (r7 - r30) / Math.max(r30, 1);

      const last7 = pHist.slice(-7);
      const sumP = sum(last7.map((h) => h.actual_prepared ?? 0));
      const sumU = sum(last7.map((h) => h.actual_unsold ?? 0));
      const hwRate7 = sumP > 0 ? sumU / sumP : 0.09;
      const wma = 0.4 * prevComparable + 0.3 * r3 + 0.2 * r7 + 0.1 * overallAvg;

      const lastRow = pHist[pHist.length - 1];
      const pFeat: PeriodFeatureRow = {
        date: dateStr,
        time_period: period,
        period_code: periodCode,
        is_lunch: periodCode === 0 ? 1 : 0,
        is_dinner: periodCode === 1 ? 1 : 0,
        dow_num: dow,
        day_name: DAY_NAMES[dow],
        dom_num: dom,
        month_num: month,
        is_weekend: isWeekend,
        is_holiday: isHoliday,
        holiday_name: override?.holiday_name ?? '',
        is_festival_or_event: isFestival,
        event_name: override?.event_name ?? '',
        is_promotion: isPromo,
        promotion_type: override?.promotion_type ?? (isPromo ? 'Combo discount' : ''),
        event_intensity: eventIntensity,
        weather_condition_code: override?.weather_condition_code ?? 0,
        prev_day_demand: prevDay,
        same_weekday_prev_week: sameWdPrevWk,
        rolling_3p_avg: r3,
        rolling_7d_avg: r7,
        rolling_14d_avg: r14,
        rolling_30d_avg: r30,
        prev_comparable_period: prevComparable,
        demand_trend: trend,
        hist_wastage_rate_7d: hwRate7,
        wma_baseline: wma,
        overall_hist_avg: overallAvg,
        channel_dinein_share: lastRow?.channel_dinein_share ?? 0.48,
        channel_takeaway_share: lastRow?.channel_takeaway_share ?? 0.27,
        channel_delivery_share: lastRow?.channel_delivery_share ?? 0.25,
        actual_sold: null,
        actual_prepared: null,
        actual_unsold: null,
        actual_shortage: null,
        history_count: pHist.length,
      };
      upcomingPeriods.push(pFeat);

      const itemList: ItemFeatureRow[] = [];
      engineered.items.forEach((itemName, itemIdx) => {
        const cat = engineered.itemToCategory[itemName] ?? 'Uncategorized';
        const catIdx = Math.max(0, engineered.categories.indexOf(cat));
        const ih = itemHist.get(`${itemName}|${period}`) ?? [];
        const iSold = ih.map((h) => h.actual_sold ?? h.wma_baseline);
        const iSameDow = ih
          .filter((h) => h.dow_num === dow)
          .map((h) => h.actual_sold ?? h.wma_baseline);

        const iPrevDay = iSold[iSold.length - 1] ?? 30;
        const iOverall = mean(iSold);
        const iSameWdWk = iSameDow[iSameDow.length - 1] ?? iOverall;
        const iPrevComp = iSameDow.length > 0 ? mean(iSameDow.slice(-4)) : iOverall;
        const ir3 = mean(iSold.slice(-3));
        const ir7 = mean(iSold.slice(-7));
        const ir14 = mean(iSold.slice(-14));
        const ir30 = mean(iSold.slice(-30));
        const iTrend = (ir7 - ir30) / Math.max(ir30, 1);

        const iLast7 = ih.slice(-7);
        const hp7 = mean(iLast7.map((h) => h.actual_prepared ?? h.hist_prep_7d));
        const hu7 = mean(iLast7.map((h) => h.actual_unsold ?? h.hist_unsold_7d));
        const sP7 = sum(iLast7.map((h) => h.actual_prepared ?? 0));
        const sU7 = sum(iLast7.map((h) => h.actual_unsold ?? 0));
        const ihw = sP7 > 0 ? sU7 / sP7 : 0.09;
        const apt = ih[ih.length - 1]?.avg_prep_time_hist ?? 11;
        const iwma = 0.4 * iPrevComp + 0.3 * ir3 + 0.2 * ir7 + 0.1 * iOverall;
        const iStd = stdDev(iSold.slice(-30));
        const wf30 = ih[ih.length - 1]?.hist_waste_flags_30d ?? 0;

        itemList.push({
          date: dateStr,
          time_period: period,
          menu_item: itemName,
          item_category: cat,
          item_idx: itemIdx,
          cat_idx: catIdx,
          period_code: periodCode,
          dow_num: dow,
          dom_num: dom,
          month_num: month,
          is_weekend: isWeekend,
          is_holiday: isHoliday,
          is_festival_or_event: isFestival,
          is_promotion: isPromo,
          event_intensity: eventIntensity,
          weather_condition_code: override?.weather_condition_code ?? 0,
          prev_day_demand: iPrevDay,
          same_weekday_prev_week: iSameWdWk,
          rolling_3p_avg: ir3,
          rolling_7d_avg: ir7,
          rolling_14d_avg: ir14,
          rolling_30d_avg: ir30,
          prev_comparable_period: iPrevComp,
          item_demand_trend: iTrend,
          hist_prep_7d: hp7,
          hist_unsold_7d: hu7,
          hist_wastage_rate_7d: ihw,
          avg_prep_time_hist: apt,
          overall_hist_avg: iOverall,
          wma_baseline: iwma,
          hist_std: iStd,
          hist_waste_flags_30d: wf30,
          history_count: ih.length,
          actual_sold: null,
          actual_prepared: null,
          actual_unsold: null,
          actual_shortage: null,
        });
      });

      upcomingItemsByKey.set(`${dateStr}|${period}`, itemList);
    }
  }

  return { upcomingPeriods, upcomingItemsByKey };
}
