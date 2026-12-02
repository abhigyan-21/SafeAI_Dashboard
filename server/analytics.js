export const DEGRADATION_RED_THRESHOLD_PERCENTAGE_POINTS = 0.5;

const COMPARISON_WINDOW_DAYS = 7;

export function calculateMetrics(records) {
  let requestCount = 0;
  let errorCount = 0;
  let worstP95 = null;

  for (const record of records) {
    requestCount += record.requests;
    errorCount += record.errors;

    if (
      typeof record.p95_ms === 'number' &&
      Number.isFinite(record.p95_ms) &&
      (worstP95 === null || record.p95_ms > worstP95.valueMs)
    ) {
      worstP95 = {
        valueMs: record.p95_ms,
        service: record.service,
        date: record.date,
      };
    }
  }

  return {
    requestCount,
    errorRatePercent:
      requestCount === 0 ? null : (errorCount / requestCount) * 100,
    worstP95,
  };
}

function shiftCalendarDate(date, days) {
  const shiftedDate = new Date(`${date}T00:00:00Z`);
  shiftedDate.setUTCDate(shiftedDate.getUTCDate() + days);
  return shiftedDate.toISOString().slice(0, 10);
}

export function getRollingDateRange(datasetDates, days) {
  const dates = [...datasetDates].sort();
  if (dates.length === 0) {
    return { period: { from: null, to: null }, dates: [] };
  }

  const to = dates.at(-1);
  const requestedFrom = shiftCalendarDate(to, -(days - 1));
  const from = requestedFrom < dates[0] ? dates[0] : requestedFrom;

  return {
    period: { from, to },
    dates: dates.filter((date) => date >= from && date <= to),
  };
}

export function filterRecords(records, { service = null, period = null } = {}) {
  return records.filter((record) =>
    (service === null || record.service === service) &&
    (period === null || (record.date >= period.from && record.date <= period.to)),
  );
}

function getWindowMetrics(records, from, to) {
  const windowRecords = records.filter(({ date }) => date >= from && date <= to);
  const requests = windowRecords.reduce((total, record) => total + record.requests, 0);
  const errors = windowRecords.reduce((total, record) => total + record.errors, 0);

  return {
    errorRatePercent: requests === 0 ? null : (errors / requests) * 100,
    coverage: {
      // A service-day is observed if at least one usable regional row exists for that date.
      observedDays: new Set(windowRecords.map(({ date }) => date)).size,
      expectedDays: COMPARISON_WINDOW_DAYS,
    },
  };
}

function classifyErrorRateChange(changePercentagePoints) {
  if (changePercentagePoints <= 0) return 'green';
  if (changePercentagePoints < DEGRADATION_RED_THRESHOLD_PERCENTAGE_POINTS) {
    return 'orange';
  }
  return 'red';
}

export function calculateDegradationInsights(records, datasetDates) {
  if (datasetDates.length === 0) {
    return {
      datasetLatestDate: null,
      previousPeriod: null,
      recentPeriod: null,
      services: [],
      leadingIncrease: null,
    };
  }

  const datasetLatestDate = [...datasetDates].sort().at(-1);
  const recentPeriod = {
    from: shiftCalendarDate(datasetLatestDate, -(COMPARISON_WINDOW_DAYS - 1)),
    to: datasetLatestDate,
  };
  const previousPeriod = {
    from: shiftCalendarDate(recentPeriod.from, -COMPARISON_WINDOW_DAYS),
    to: shiftCalendarDate(recentPeriod.from, -1),
  };
  const recordsByService = new Map();

  for (const record of records) {
    const serviceRecords = recordsByService.get(record.service) ?? [];
    serviceRecords.push(record);
    recordsByService.set(record.service, serviceRecords);
  }

  const services = [...recordsByService.entries()]
    .sort(([serviceA], [serviceB]) => serviceA.localeCompare(serviceB))
    .map(([service, serviceRecords]) => {
      const previous = getWindowMetrics(
        serviceRecords,
        previousPeriod.from,
        previousPeriod.to,
      );
      const recent = getWindowMetrics(
        serviceRecords,
        recentPeriod.from,
        recentPeriod.to,
      );
      const hasCompleteCoverage =
        previous.coverage.observedDays === previous.coverage.expectedDays &&
        recent.coverage.observedDays === recent.coverage.expectedDays;
      const hasDefinedRates =
        previous.errorRatePercent !== null && recent.errorRatePercent !== null;
      const sufficientData = hasCompleteCoverage && hasDefinedRates;
      const changePercentagePoints = sufficientData
        ? recent.errorRatePercent - previous.errorRatePercent
        : null;

      return {
        service,
        previousErrorRatePercent: previous.errorRatePercent,
        recentErrorRatePercent: recent.errorRatePercent,
        changePercentagePoints,
        previousCoverage: previous.coverage,
        recentCoverage: recent.coverage,
        status: sufficientData ? 'sufficient-data' : 'insufficient-data',
        classification: sufficientData
          ? classifyErrorRateChange(changePercentagePoints)
          : 'gray',
      };
    });

  const leadingIncrease = services
    .filter(
      ({ changePercentagePoints }) =>
        changePercentagePoints !== null && changePercentagePoints > 0,
    )
    .sort(
      (serviceA, serviceB) =>
        serviceB.changePercentagePoints - serviceA.changePercentagePoints ||
        serviceA.service.localeCompare(serviceB.service),
    )[0] ?? null;

  return {
    datasetLatestDate,
    previousPeriod,
    recentPeriod,
    services,
    leadingIncrease,
  };
}

export function calculateDailySeries(records, dates) {
  const recordsByDate = new Map();

  for (const record of records) {
    const dateRecords = recordsByDate.get(record.date) ?? [];
    dateRecords.push(record);
    recordsByDate.set(record.date, dateRecords);
  }

  const dailyMetrics = dates.map((date) => ({
    date,
    ...calculateMetrics(recordsByDate.get(date) ?? []),
  }));

  return {
    errorRate: dailyMetrics.map(({ date, errorRatePercent }) => ({
      date,
      valuePercent: errorRatePercent,
    })),
    maxP95: dailyMetrics.map(({ date, worstP95 }) => ({
      date,
      valueMs: worstP95?.valueMs ?? null,
    })),
  };
}

export function calculateServiceSummaries(records, dates, availableServices = null) {
  const recordsByService = new Map();

  for (const record of records) {
    const serviceRecords = recordsByService.get(record.service) ?? [];
    serviceRecords.push(record);
    recordsByService.set(record.service, serviceRecords);
  }

  const services = availableServices ?? [...recordsByService.keys()];

  return [...new Set([...services, ...recordsByService.keys()])]
    .sort((serviceA, serviceB) => serviceA.localeCompare(serviceB))
    .map((service) => {
      const serviceRecords = recordsByService.get(service) ?? [];

      return {
      service,
      ...calculateMetrics(serviceRecords),
      dailyErrorRate: calculateDailySeries(serviceRecords, dates).errorRate,
      };
    });
}

export function calculateObservationCoverage(observedCount, missingCount) {
  const expectedCount = observedCount + missingCount;

  return {
    observedCount,
    expectedCount,
    missingCount,
    coveragePercent:
      expectedCount === 0 ? null : (observedCount / expectedCount) * 100,
  };
}

export function calculateSourceRecordUsability(usableCount, sourceRecordCount) {
  return {
    usableCount,
    sourceRecordCount,
    usabilityPercent:
      sourceRecordCount === 0 ? null : (usableCount / sourceRecordCount) * 100,
  };
}
