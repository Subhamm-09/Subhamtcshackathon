import Papa from 'papaparse';
import {
  CalendarRow,
  DatasetSummary,
  IngestedDataset,
  OrderChannel,
  OrderRow,
  PreparationRow,
  TimePeriod,
  ValidationIssue,
} from '../types/rushwise';

const REQUIRED_ORDER_COLS = [
  'date',
  'time_period',
  'menu_item',
  'item_category',
  'quantity_ordered',
  'order_channel',
];

const REQUIRED_PREP_COLS = [
  'date',
  'time_period',
  'menu_item',
  'item_category',
  'quantity_prepared',
  'quantity_sold',
  'unsold_quantity',
  'shortage_quantity',
  'preparation_time_minutes',
  'synthetic_waste_flag',
];

const REQUIRED_CALENDAR_COLS = [
  'date',
  'day_of_week',
  'is_weekend',
  'is_holiday',
  'is_festival_or_event',
  'is_promotion',
];

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function parseCsvText(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });
  const headers = parsed.meta.fields ?? [];
  return { headers, rows: parsed.data };
}

function toSafeNumber(raw: string | undefined, fallback = 0): { val: number; missing: boolean; negative: boolean } {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { val: fallback, missing: true, negative: false };
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return { val: fallback, missing: true, negative: false };
  }
  if (n < 0) {
    return { val: 0, missing: false, negative: true };
  }
  return { val: n, missing: false, negative: false };
}

function normalizePeriod(raw: string): TimePeriod {
  const clean = (raw ?? '').trim().toLowerCase();
  return clean === 'dinner' ? 'Dinner' : 'Lunch';
}

function normalizeChannel(raw: string): OrderChannel {
  const clean = (raw ?? '').trim().toLowerCase();
  if (clean === 'takeaway') return 'Takeaway';
  if (clean === 'delivery') return 'Delivery';
  return 'Dine-in';
}

export function ingestCsvTexts(
  ordersCsv: string,
  prepCsv: string,
  calendarCsv: string,
  sourceLabel = 'Bundled Synthetic Dataset'
): IngestedDataset {
  const issues: ValidationIssue[] = [];

  const parsedOrders = parseCsvText(ordersCsv);
  const parsedPrep = parseCsvText(prepCsv);
  const parsedCal = parseCsvText(calendarCsv);

  // 1. Validate required columns
  const missingOrderCols = REQUIRED_ORDER_COLS.filter((c) => !parsedOrders.headers.includes(c));
  const missingPrepCols = REQUIRED_PREP_COLS.filter((c) => !parsedPrep.headers.includes(c));
  const missingCalCols = REQUIRED_CALENDAR_COLS.filter((c) => !parsedCal.headers.includes(c));

  if (missingOrderCols.length > 0) {
    issues.push({
      id: 'orders-missing-cols',
      severity: 'error',
      file: 'orders.csv',
      code: 'MISSING_COLUMNS',
      message: `orders.csv is missing required columns: ${missingOrderCols.join(', ')}`,
      count: missingOrderCols.length,
    });
  }
  if (missingPrepCols.length > 0) {
    issues.push({
      id: 'prep-missing-cols',
      severity: 'error',
      file: 'menu_preparation.csv',
      code: 'MISSING_COLUMNS',
      message: `menu_preparation.csv is missing required columns: ${missingPrepCols.join(', ')}`,
      count: missingPrepCols.length,
    });
  }
  if (missingCalCols.length > 0) {
    issues.push({
      id: 'cal-missing-cols',
      severity: 'error',
      file: 'calendar.csv',
      code: 'MISSING_COLUMNS',
      message: `calendar.csv is missing required columns: ${missingCalCols.join(', ')}`,
      count: missingCalCols.length,
    });
  }

  // 2. Process orders.csv (never silently discard valid/recoverable records)
  const orders: OrderRow[] = [];
  let orderMissing = 0;
  let orderInvalidDates = 0;
  let orderNegQty = 0;
  let orderDupIds = 0;
  const seenOrderKeys = new Set<string>();
  const seenOrderIds = new Set<string>();
  const orderDateExamples: string[] = [];
  const dupExamples: string[] = [];
  const orderDates: string[] = [];

  parsedOrders.rows.forEach((raw, idx) => {
    const date = (raw.date ?? '').trim();
    const timePeriodRaw = (raw.time_period ?? '').trim();
    const menuItem = (raw.menu_item ?? '').trim();
    const itemCategory = (raw.item_category ?? '').trim();
    const channelRaw = (raw.order_channel ?? '').trim();
    const orderId = (raw.order_id ?? '').trim();

    if (!date || !timePeriodRaw || !menuItem || !itemCategory || !channelRaw) {
      orderMissing += 1;
    }
    if (!isValidIsoDate(date)) {
      orderInvalidDates += 1;
      if (orderDateExamples.length < 3) orderDateExamples.push(`Row ${idx + 2}: "${date}"`);
    } else {
      orderDates.push(date);
    }

    const qtyRes = toSafeNumber(raw.quantity_ordered, 0);
    if (qtyRes.missing) orderMissing += 1;
    if (qtyRes.negative) orderNegQty += 1;

    if (orderId) {
      if (seenOrderIds.has(orderId)) {
        orderDupIds += 1;
        if (dupExamples.length < 3) dupExamples.push(`order_id=${orderId}`);
      }
      seenOrderIds.add(orderId);
    } else {
      const compositeKey = `${date}|${timePeriodRaw}|${menuItem}|${channelRaw}`;
      if (seenOrderKeys.has(compositeKey)) {
        orderDupIds += 1;
        if (dupExamples.length < 3) dupExamples.push(compositeKey);
      }
      seenOrderKeys.add(compositeKey);
    }

    if (isValidIsoDate(date) && menuItem) {
      orders.push({
        date,
        time_period: normalizePeriod(timePeriodRaw),
        menu_item: menuItem,
        item_category: itemCategory || 'Uncategorized',
        quantity_ordered: qtyRes.val,
        order_channel: normalizeChannel(channelRaw),
        order_id: orderId || undefined,
      });
    }
  });

  // 3. Process menu_preparation.csv
  const preparation: PreparationRow[] = [];
  let prepMissing = 0;
  let prepInvalidDates = 0;
  let prepNegQty = 0;
  let prepDupKeys = 0;
  const seenPrepKeys = new Set<string>();
  const prepDates: string[] = [];

  parsedPrep.rows.forEach((raw) => {
    const date = (raw.date ?? '').trim();
    const timePeriodRaw = (raw.time_period ?? '').trim();
    const menuItem = (raw.menu_item ?? '').trim();
    const itemCategory = (raw.item_category ?? '').trim();

    if (!date || !timePeriodRaw || !menuItem || !itemCategory) prepMissing += 1;
    if (!isValidIsoDate(date)) {
      prepInvalidDates += 1;
    } else {
      prepDates.push(date);
    }

    const qPrep = toSafeNumber(raw.quantity_prepared, 0);
    const qSold = toSafeNumber(raw.quantity_sold, 0);
    const qUnsold = toSafeNumber(raw.unsold_quantity, 0);
    const qShort = toSafeNumber(raw.shortage_quantity, 0);
    const pTime = toSafeNumber(raw.preparation_time_minutes, 10);
    const wFlag = toSafeNumber(raw.synthetic_waste_flag, 0);

    prepMissing +=
      (qPrep.missing ? 1 : 0) +
      (qSold.missing ? 1 : 0) +
      (qUnsold.missing ? 1 : 0) +
      (qShort.missing ? 1 : 0) +
      (pTime.missing ? 1 : 0) +
      (wFlag.missing ? 1 : 0);

    prepNegQty +=
      (qPrep.negative ? 1 : 0) +
      (qSold.negative ? 1 : 0) +
      (qUnsold.negative ? 1 : 0) +
      (qShort.negative ? 1 : 0) +
      (pTime.negative ? 1 : 0);

    const key = `${date}|${timePeriodRaw}|${menuItem}`;
    if (seenPrepKeys.has(key)) prepDupKeys += 1;
    seenPrepKeys.add(key);

    if (isValidIsoDate(date) && menuItem) {
      preparation.push({
        date,
        time_period: normalizePeriod(timePeriodRaw),
        menu_item: menuItem,
        item_category: itemCategory || 'Uncategorized',
        quantity_prepared: qPrep.val,
        quantity_sold: qSold.val,
        unsold_quantity: qUnsold.val,
        shortage_quantity: qShort.val,
        preparation_time_minutes: pTime.val,
        synthetic_waste_flag: wFlag.val,
      });
    }
  });

  // 4. Process calendar.csv
  const calendar: CalendarRow[] = [];
  let calMissing = 0;
  let calInvalidDates = 0;
  let calDupDates = 0;
  const seenCalDates = new Set<string>();
  const calDates: string[] = [];

  parsedCal.rows.forEach((raw) => {
    const date = (raw.date ?? '').trim();
    const dow = (raw.day_of_week ?? '').trim();
    if (!date || !dow) calMissing += 1;
    if (!isValidIsoDate(date)) {
      calInvalidDates += 1;
    } else {
      calDates.push(date);
    }
    if (seenCalDates.has(date)) calDupDates += 1;
    seenCalDates.add(date);

    const isWeekend = toSafeNumber(raw.is_weekend, 0);
    const isHoliday = toSafeNumber(raw.is_holiday, 0);
    const isFestival = toSafeNumber(raw.is_festival_or_event, 0);
    const isPromo = toSafeNumber(raw.is_promotion, 0);
    calMissing +=
      (isWeekend.missing ? 1 : 0) +
      (isHoliday.missing ? 1 : 0) +
      (isFestival.missing ? 1 : 0) +
      (isPromo.missing ? 1 : 0);

    if (isValidIsoDate(date)) {
      calendar.push({
        date,
        day_of_week: dow,
        is_weekend: isWeekend.val ? 1 : 0,
        is_holiday: isHoliday.val ? 1 : 0,
        holiday_name: (raw.holiday_name ?? '').trim(),
        is_festival_or_event: isFestival.val ? 1 : 0,
        event_name: (raw.event_name ?? '').trim(),
        is_promotion: isPromo.val ? 1 : 0,
        promotion_type: (raw.promotion_type ?? '').trim(),
        weather_condition: (raw.weather_condition ?? '').trim() || undefined,
        notes: (raw.notes ?? '').trim() || undefined,
      });
    }
  });

  // 5. Cross-file consistency checks
  const orderItemsSet = new Set(orders.map((o) => o.menu_item));
  const prepItemsSet = new Set(preparation.map((p) => p.menu_item));
  const unknownMenuItems: string[] = [];

  orderItemsSet.forEach((item) => {
    if (!prepItemsSet.has(item)) unknownMenuItems.push(`${item} (missing in preparation)`);
  });
  prepItemsSet.forEach((item) => {
    if (!orderItemsSet.has(item)) unknownMenuItems.push(`${item} (missing in orders)`);
  });

  // Order sum vs quantity_sold check
  const orderAgg = new Map<string, number>();
  orders.forEach((o) => {
    const k = `${o.date}|${o.time_period}|${o.menu_item}`;
    orderAgg.set(k, (orderAgg.get(k) ?? 0) + o.quantity_ordered);
  });
  let orderVsPrepMismatches = 0;
  preparation.forEach((p) => {
    const k = `${p.date}|${p.time_period}|${p.menu_item}`;
    const ordQty = orderAgg.get(k) ?? 0;
    if (ordQty !== p.quantity_sold) orderVsPrepMismatches += 1;
  });

  // Missing calendar dates across min..max span
  const allDates = [...orderDates, ...prepDates, ...calDates].sort();
  const dateMin = allDates[0] ?? '2025-01-01';
  const dateMax = allDates[allDates.length - 1] ?? '2025-01-01';

  const calSet = new Set(calendar.map((c) => c.date));
  const missingCalendarDates: string[] = [];
  let calendarSpanDays = 0;
  if (isValidIsoDate(dateMin) && isValidIsoDate(dateMax)) {
    const startMs = Date.parse(`${dateMin}T00:00:00Z`);
    const endMs = Date.parse(`${dateMax}T00:00:00Z`);
    calendarSpanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
    for (let ms = startMs; ms <= endMs; ms += 86_400_000) {
      const iso = new Date(ms).toISOString().slice(0, 10);
      if (!calSet.has(iso)) missingCalendarDates.push(iso);
    }
  }

  // Emit validation issues
  if (orderMissing > 0) {
    issues.push({
      id: 'orders-missing-vals',
      severity: 'warning',
      file: 'orders.csv',
      code: 'MISSING_VALUES',
      message: `Detected ${orderMissing} missing required field values in orders.csv.`,
      count: orderMissing,
    });
  }
  if (orderInvalidDates > 0) {
    issues.push({
      id: 'orders-invalid-dates',
      severity: 'error',
      file: 'orders.csv',
      code: 'INVALID_DATE',
      message: `Detected ${orderInvalidDates} invalid ISO dates in orders.csv.`,
      count: orderInvalidDates,
      examples: orderDateExamples,
    });
  }
  if (orderNegQty > 0) {
    issues.push({
      id: 'orders-neg-qty',
      severity: 'error',
      file: 'orders.csv',
      code: 'NEGATIVE_QUANTITY',
      message: `Detected ${orderNegQty} negative quantities in orders.csv (clamped to 0 without dropping row).`,
      count: orderNegQty,
    });
  }
  if (orderDupIds > 0) {
    issues.push({
      id: 'orders-dup-ids',
      severity: 'warning',
      file: 'orders.csv',
      code: 'DUPLICATE_RECORDS',
      message: `Detected ${orderDupIds} duplicate order keys/IDs in orders.csv.`,
      count: orderDupIds,
      examples: dupExamples,
    });
  }
  if (prepMissing > 0 || prepNegQty > 0 || prepInvalidDates > 0 || prepDupKeys > 0) {
    if (prepInvalidDates > 0) {
      issues.push({
        id: 'prep-invalid-dates',
        severity: 'error',
        file: 'menu_preparation.csv',
        code: 'INVALID_DATE',
        message: `Detected ${prepInvalidDates} invalid dates in menu_preparation.csv.`,
        count: prepInvalidDates,
      });
    }
    if (prepNegQty > 0) {
      issues.push({
        id: 'prep-neg-qty',
        severity: 'error',
        file: 'menu_preparation.csv',
        code: 'NEGATIVE_QUANTITY',
        message: `Detected ${prepNegQty} negative numeric values in menu_preparation.csv.`,
        count: prepNegQty,
      });
    }
    if (prepMissing > 0) {
      issues.push({
        id: 'prep-missing-vals',
        severity: 'warning',
        file: 'menu_preparation.csv',
        code: 'MISSING_VALUES',
        message: `Detected ${prepMissing} missing required field values in menu_preparation.csv.`,
        count: prepMissing,
      });
    }
    if (prepDupKeys > 0) {
      issues.push({
        id: 'prep-dup-keys',
        severity: 'warning',
        file: 'menu_preparation.csv',
        code: 'DUPLICATE_RECORDS',
        message: `Detected ${prepDupKeys} duplicate (date, time_period, menu_item) rows in menu_preparation.csv.`,
        count: prepDupKeys,
      });
    }
  }
  if (calInvalidDates > 0 || calMissing > 0 || calDupDates > 0) {
    issues.push({
      id: 'cal-issues',
      severity: calInvalidDates > 0 ? 'error' : 'warning',
      file: 'calendar.csv',
      code: 'CALENDAR_VALIDATION',
      message: `calendar.csv check: ${calInvalidDates} invalid dates, ${calMissing} missing fields, ${calDupDates} duplicate dates.`,
      count: calInvalidDates + calMissing + calDupDates,
    });
  }
  if (unknownMenuItems.length > 0) {
    issues.push({
      id: 'unknown-items',
      severity: 'warning',
      file: 'cross-file',
      code: 'ITEM_CONSISTENCY',
      message: `Menu item mismatch across orders.csv and menu_preparation.csv.`,
      count: unknownMenuItems.length,
      examples: unknownMenuItems.slice(0, 5),
    });
  }
  if (missingCalendarDates.length > 0) {
    issues.push({
      id: 'missing-cal-dates',
      severity: 'warning',
      file: 'calendar.csv',
      code: 'MISSING_CALENDAR_DATES',
      message: `${missingCalendarDates.length} calendar dates are missing between ${dateMin} and ${dateMax}.`,
      count: missingCalendarDates.length,
      examples: missingCalendarDates.slice(0, 5),
    });
  }
  if (orderVsPrepMismatches > 0) {
    issues.push({
      id: 'order-prep-mismatch',
      severity: 'warning',
      file: 'cross-file',
      code: 'QUANTITY_RECONCILIATION',
      message: `${orderVsPrepMismatches} preparation records do not match summed order quantities.`,
      count: orderVsPrepMismatches,
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: 'all-clean',
      severity: 'info',
      file: 'cross-file',
      code: 'VALIDATION_PASSED',
      message:
        'All schema, date continuity, non-negativity, duplicate key, and cross-file reconciliation checks passed with zero errors.',
      count: 0,
    });
  }

  const menuItems = Array.from(new Set([...orderItemsSet, ...prepItemsSet])).sort();
  const categories = Array.from(new Set(preparation.map((p) => p.item_category))).sort();
  const channels = Array.from(new Set(orders.map((o) => o.order_channel))).sort();
  const totalOrderUnits = orders.reduce((acc, o) => acc + o.quantity_ordered, 0);
  const hasError = issues.some((i) => i.severity === 'error');
  const hasWarning = issues.some((i) => i.severity === 'warning');

  const summary: DatasetSummary = {
    totalOrderRows: orders.length,
    totalOrderUnits,
    totalPreparationRows: preparation.length,
    totalCalendarDays: calendar.length,
    uniqueMenuItems: menuItems.length,
    menuItems,
    categories,
    channels,
    dateMin,
    dateMax,
    calendarSpanDays,
    missingCalendarDates,
    calendarCoveragePct:
      calendarSpanDays > 0
        ? Math.min(100, Number((((calendarSpanDays - missingCalendarDates.length) / calendarSpanDays) * 100).toFixed(1)))
        : 0,
    totalMissingValues: orderMissing + prepMissing + calMissing,
    unknownMenuItems,
    orderVsPrepMismatches,
    qualityStatus: hasError ? 'ERRORS' : hasWarning ? 'WARNINGS' : 'HEALTHY',
    files: {
      orders: {
        fileName: 'orders.csv',
        loaded: parsedOrders.rows.length > 0,
        rowCount: parsedOrders.rows.length,
        missingValues: orderMissing,
        invalidDates: orderInvalidDates,
        negativeQuantities: orderNegQty,
        duplicateIds: orderDupIds,
        missingColumns: missingOrderCols,
        dateMin: orderDates.length ? [...orderDates].sort()[0] : null,
        dateMax: orderDates.length ? [...orderDates].sort()[orderDates.length - 1] : null,
      },
      preparation: {
        fileName: 'menu_preparation.csv',
        loaded: parsedPrep.rows.length > 0,
        rowCount: parsedPrep.rows.length,
        missingValues: prepMissing,
        invalidDates: prepInvalidDates,
        negativeQuantities: prepNegQty,
        duplicateIds: prepDupKeys,
        missingColumns: missingPrepCols,
        dateMin: prepDates.length ? [...prepDates].sort()[0] : null,
        dateMax: prepDates.length ? [...prepDates].sort()[prepDates.length - 1] : null,
      },
      calendar: {
        fileName: 'calendar.csv',
        loaded: parsedCal.rows.length > 0,
        rowCount: parsedCal.rows.length,
        missingValues: calMissing,
        invalidDates: calInvalidDates,
        negativeQuantities: 0,
        duplicateIds: calDupDates,
        missingColumns: missingCalCols,
        dateMin: calDates.length ? [...calDates].sort()[0] : null,
        dateMax: calDates.length ? [...calDates].sort()[calDates.length - 1] : null,
      },
    },
    issues,
  };

  return {
    orders,
    preparation,
    calendar,
    summary,
    sourceLabel,
    loadedAt: new Date().toISOString(),
  };
}

export async function loadBundledDatasets(): Promise<IngestedDataset> {
  const [ordersRes, prepRes, calRes] = await Promise.all([
    fetch('./datasets/orders.csv'),
    fetch('./datasets/menu_preparation.csv'),
    fetch('./datasets/calendar.csv'),
  ]);
  if (!ordersRes.ok || !prepRes.ok || !calRes.ok) {
    throw new Error('Failed to load bundled CSV datasets from ./datasets/');
  }
  const [ordersText, prepText, calText] = await Promise.all([
    ordersRes.text(),
    prepRes.text(),
    calRes.text(),
  ]);
  return ingestCsvTexts(ordersText, prepText, calText, 'Bundled Synthetic Dataset (180 Days)');
}
