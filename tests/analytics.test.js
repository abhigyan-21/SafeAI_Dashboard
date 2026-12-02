import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateDailySeries,
  calculateDegradationInsights,
  calculateMetrics,
  calculateObservationCoverage,
  calculateSourceRecordUsability,
  calculateServiceSummaries,
  filterRecords,
  getRollingDateRange,
} from '../server/analytics.js';

function calendarDates(startDate, count) {
  const start = new Date(`${startDate}T00:00:00Z`);

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

function dailyRecords(service, dates, requests, errorsForDate) {
  return dates.map((date) => ({
    date,
    service,
    requests,
    errors: errorsForDate(date),
    p95_ms: 100,
  }));
}

test('calculates total requests and request-weighted error rate as a percentage', () => {
  const records = [
    { requests: 100, errors: 10, p95_ms: 100, service: 'small', date: '2026-10-01' },
    { requests: 900, errors: 9, p95_ms: 200, service: 'large', date: '2026-10-02' },
  ];

  const metrics = calculateMetrics(records);

  assert.equal(metrics.requestCount, 1_000);
  assert.equal(metrics.errorRatePercent, 1.9);
});

test('returns the maximum observed daily p95 with its service and date', () => {
  const records = [
    { requests: 10, errors: 1, p95_ms: 300, service: 'search', date: '2026-10-02' },
    { requests: 10, errors: 1, p95_ms: null, service: 'auth-api', date: '2026-10-03' },
    { requests: 10, errors: 1, p95_ms: 500, service: 'reports', date: '2026-10-04' },
  ];

  assert.deepEqual(calculateMetrics(records).worstP95, {
    valueMs: 500,
    service: 'reports',
    date: '2026-10-04',
  });
});

test('returns explicit unavailable metrics for empty input', () => {
  assert.deepEqual(calculateMetrics([]), {
    requestCount: 0,
    errorRatePercent: null,
    worstP95: null,
  });
});

test('returns unavailable latency when every p95 value is null', () => {
  const metrics = calculateMetrics([
    { requests: 5, errors: 1, p95_ms: null, service: 'media-resize', date: '2026-10-05' },
  ]);

  assert.equal(metrics.requestCount, 5);
  assert.equal(metrics.worstP95, null);
});

test('returns an unavailable error rate when total requests are zero', () => {
  const metrics = calculateMetrics([
    { requests: 0, errors: 0, p95_ms: null, service: 'search', date: '2026-10-01' },
  ]);

  assert.equal(metrics.requestCount, 0);
  assert.equal(metrics.errorRatePercent, null);
  assert.equal(metrics.worstP95, null);
});

test('calculates latency independently when all requests are zero', () => {
  const metrics = calculateMetrics([
    { requests: 0, errors: 0, p95_ms: 75, service: 'auth-api', date: '2026-10-01' },
  ]);

  assert.equal(metrics.errorRatePercent, null);
  assert.deepEqual(metrics.worstP95, {
    valueMs: 75,
    service: 'auth-api',
    date: '2026-10-01',
  });
});

test('does not mutate records while calculating metrics', () => {
  const records = [
    { requests: 100, errors: 2, p95_ms: 75, service: 'auth-api', date: '2026-10-01' },
  ];
  const original = structuredClone(records);

  calculateMetrics(records);

  assert.deepEqual(records, original);
});

test('calculates weighted daily error rates and daily maximum p95 with null gaps', () => {
  const records = [
    { date: '2026-10-01', service: 'auth-api', requests: 100, errors: 10, p95_ms: 100 },
    { date: '2026-10-01', service: 'search', requests: 900, errors: 9, p95_ms: 200 },
    { date: '2026-10-02', service: 'auth-api', requests: 0, errors: 0, p95_ms: null },
  ];

  assert.deepEqual(
    calculateDailySeries(records, ['2026-10-01', '2026-10-02', '2026-10-03']),
    {
      errorRate: [
        { date: '2026-10-01', valuePercent: 1.9 },
        { date: '2026-10-02', valuePercent: null },
        { date: '2026-10-03', valuePercent: null },
      ],
      maxP95: [
        { date: '2026-10-01', valueMs: 200 },
        { date: '2026-10-02', valueMs: null },
        { date: '2026-10-03', valueMs: null },
      ],
    },
  );
});

test('summarizes each service independently and preserves dates in its trend', () => {
  const records = [
    { date: '2026-10-01', service: 'auth-api', requests: 100, errors: 10, p95_ms: 100 },
    { date: '2026-10-01', service: 'search', requests: 900, errors: 9, p95_ms: 200 },
  ];

  assert.deepEqual(
    calculateServiceSummaries(records, ['2026-10-01', '2026-10-02']),
    [
      {
        service: 'auth-api',
        requestCount: 100,
        errorRatePercent: 10,
        worstP95: { valueMs: 100, service: 'auth-api', date: '2026-10-01' },
        dailyErrorRate: [
          { date: '2026-10-01', valuePercent: 10 },
          { date: '2026-10-02', valuePercent: null },
        ],
      },
      {
        service: 'search',
        requestCount: 900,
        errorRatePercent: 1,
        worstP95: { valueMs: 200, service: 'search', date: '2026-10-01' },
        dailyErrorRate: [
          { date: '2026-10-01', valuePercent: 1 },
          { date: '2026-10-02', valuePercent: null },
        ],
      },
    ],
  );
});

test('distinguishes expected observation coverage from source record usability', () => {
  assert.deepEqual(calculateObservationCoverage(239, 1), {
    observedCount: 239,
    expectedCount: 240,
    missingCount: 1,
    coveragePercent: (239 / 240) * 100,
  });

  assert.deepEqual(calculateObservationCoverage(0, 0), {
    observedCount: 0,
    expectedCount: 0,
    missingCount: 0,
    coveragePercent: null,
  });

  assert.deepEqual(calculateSourceRecordUsability(239, 241), {
    usableCount: 239,
    sourceRecordCount: 241,
    usabilityPercent: (239 / 241) * 100,
  });
  assert.deepEqual(calculateSourceRecordUsability(0, 0), {
    usableCount: 0,
    sourceRecordCount: 0,
    usabilityPercent: null,
  });
});

test('compares request-weighted rates in the two seven-day windows anchored to the dataset date', () => {
  const dates = calendarDates('2026-10-01', 21);
  const previousDates = dates.slice(7, 14);
  const recentDates = dates.slice(14, 21);
  const records = [
    ...dailyRecords('search', previousDates.slice(1), 1_000, () => 19),
    { date: previousDates[0], service: 'search', requests: 100, errors: 10, p95_ms: 100 },
    { date: previousDates[0], service: 'search', requests: 900, errors: 9, p95_ms: 200 },
    ...dailyRecords('search', recentDates.slice(1), 1_000, () => 40),
    { date: recentDates[0], service: 'search', requests: 100, errors: 40, p95_ms: 100 },
    { date: recentDates[0], service: 'search', requests: 900, errors: 0, p95_ms: 200 },
    { date: dates[6], service: 'search', requests: 1_000_000, errors: 1_000_000, p95_ms: 1 },
  ];

  const result = calculateDegradationInsights(records, dates);

  assert.deepEqual(result.previousPeriod, { from: '2026-10-08', to: '2026-10-14' });
  assert.deepEqual(result.recentPeriod, { from: '2026-10-15', to: '2026-10-21' });
  assert.deepEqual(result.services[0], {
    service: 'search',
    previousErrorRatePercent: 1.9,
    recentErrorRatePercent: 4,
    changePercentagePoints: 2.1,
    previousCoverage: { observedDays: 7, expectedDays: 7 },
    recentCoverage: { observedDays: 7, expectedDays: 7 },
    status: 'sufficient-data',
    classification: 'red',
  });
  assert.equal(result.leadingIncrease.service, 'search');
});

test('classifies non-positive, below-threshold, and threshold changes explicitly', async () => {
  const dates = calendarDates('2026-10-01', 14);
  const previousDates = dates.slice(0, 7);
  const recentDates = dates.slice(7);
  const records = [
    ...dailyRecords('steady', previousDates, 100_000, () => 500),
    ...dailyRecords('steady', recentDates, 100_000, () => 500),
    ...dailyRecords('declining', previousDates, 100_000, () => 500),
    ...dailyRecords('declining', recentDates, 100_000, () => 400),
    ...dailyRecords('rising', previousDates, 100_000, () => 0),
    ...dailyRecords('rising', recentDates, 100_000, () => 499),
    ...dailyRecords('sharp-rise', previousDates, 100_000, () => 0),
    ...dailyRecords('sharp-rise', recentDates, 100_000, () => 500),
  ];

  const { services } = calculateDegradationInsights(records, dates);

  assert.equal(services.find(({ service }) => service === 'steady').classification, 'green');
  assert.equal(services.find(({ service }) => service === 'declining').classification, 'green');
  assert.ok(
    Math.abs(services.find(({ service }) => service === 'declining').changePercentagePoints + 0.1) < 1e-12,
  );
  assert.equal(services.find(({ service }) => service === 'rising').classification, 'orange');
  assert.ok(
    Math.abs(services.find(({ service }) => service === 'rising').changePercentagePoints - 0.499) < 1e-12,
  );
  assert.equal(services.find(({ service }) => service === 'sharp-rise').classification, 'red');
  assert.equal(services.find(({ service }) => service === 'sharp-rise').changePercentagePoints, 0.5);
});

test('returns no leading increase when every comparable service is unchanged or improving', () => {
  const dates = calendarDates('2026-10-01', 14);
  const records = dailyRecords('stable', dates, 1_000, () => 10);

  assert.equal(calculateDegradationInsights(records, dates).leadingIncrease, null);
});

test('derives the 30, 14, and 7 day ranges from the latest dataset date', () => {
  const dates = calendarDates('2026-10-01', 30);

  assert.deepEqual(getRollingDateRange(dates, 30).period, {
    from: '2026-10-01',
    to: '2026-10-30',
  });
  assert.deepEqual(getRollingDateRange(dates, 14).period, {
    from: '2026-10-17',
    to: '2026-10-30',
  });
  assert.deepEqual(getRollingDateRange(dates, 7).period, {
    from: '2026-10-24',
    to: '2026-10-30',
  });

  const laterDates = calendarDates('2050-01-01', 40);
  assert.deepEqual(getRollingDateRange(laterDates, 7).period, {
    from: '2050-02-03',
    to: '2050-02-09',
  });
});

test('clamps a preset to available dataset dates when fewer days are present', () => {
  const dates = calendarDates('2026-10-01', 4);

  assert.deepEqual(getRollingDateRange(dates, 30), {
    period: { from: '2026-10-01', to: '2026-10-04' },
    dates,
  });
});

test('filters records consistently by service and inclusive date period', () => {
  const records = [
    { date: '2026-10-16', service: 'search', requests: 1 },
    { date: '2026-10-17', service: 'search', requests: 2 },
    { date: '2026-10-30', service: 'search', requests: 3 },
    { date: '2026-10-17', service: 'reports', requests: 4 },
  ];
  const original = structuredClone(records);

  assert.deepEqual(
    filterRecords(records, {
      service: 'search',
      period: { from: '2026-10-17', to: '2026-10-30' },
    }),
    [records[1], records[2]],
  );
  assert.deepEqual(records, original);
});

test('marks a service with incomplete date coverage as insufficient', () => {
  const dates = calendarDates('2026-10-01', 14);
  const previousDates = dates.slice(0, 7).slice(1);
  const recentDates = dates.slice(7);
  const records = [
    ...dailyRecords('reports', previousDates, 1_000, () => 5),
    ...dailyRecords('reports', recentDates, 1_000, () => 10),
  ];

  const [comparison] = calculateDegradationInsights(records, dates).services;

  assert.deepEqual(comparison.previousCoverage, { observedDays: 6, expectedDays: 7 });
  assert.equal(comparison.previousErrorRatePercent, 0.5);
  assert.equal(comparison.recentErrorRatePercent, 1);
  assert.equal(comparison.changePercentagePoints, null);
  assert.equal(comparison.status, 'insufficient-data');
  assert.equal(comparison.classification, 'gray');
});

test('marks zero-request windows as insufficient with undefined rates', () => {
  const dates = calendarDates('2026-10-01', 14);
  const records = dailyRecords('auth-api', dates, 0, () => 0);

  const [comparison] = calculateDegradationInsights(records, dates).services;

  assert.equal(comparison.previousCoverage.observedDays, 7);
  assert.equal(comparison.recentCoverage.observedDays, 7);
  assert.equal(comparison.previousErrorRatePercent, null);
  assert.equal(comparison.recentErrorRatePercent, null);
  assert.equal(comparison.changePercentagePoints, null);
  assert.equal(comparison.status, 'insufficient-data');
  assert.equal(comparison.classification, 'gray');
});
