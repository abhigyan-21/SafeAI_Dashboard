import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cleanData } from '../server/cleanData.js';

const realRecords = JSON.parse(
  readFileSync(new URL('../service-usage.json', import.meta.url), 'utf8'),
);

test('excludes one copy of each exact duplicate and reports it', () => {
  const record = {
    date: '2026-10-12',
    service: 'payments-api',
    region: 'ap-south-1',
    requests: 10,
    errors: 1,
    p95_ms: 20,
    cost_usd: 2,
  };

  const result = cleanData([record, { ...record }]);

  assert.equal(result.records.length, 1);
  assert.equal(result.quality.exclusions.duplicateCopies.count, 1);
  assert.deepEqual(result.quality.exclusions.duplicateCopies.records, [record]);
});

test('quarantines the approved ambiguous Payments-API record without relabeling', () => {
  const canonicalRecord = {
    date: '2026-10-19',
    service: 'payments-api',
    region: 'ap-south-1',
    requests: 95_398,
    errors: 445,
    p95_ms: 183,
    cost_usd: 96.98,
  };
  const ambiguousRecord = {
    date: '2026-10-19',
    service: 'Payments-API',
    region: 'ap-south-1',
    requests: 588_035,
    errors: 737,
    p95_ms: 46,
    cost_usd: 147.03,
  };

  const result = cleanData([canonicalRecord, ambiguousRecord]);

  assert.deepEqual(result.records, [canonicalRecord]);
  assert.equal(result.quality.exclusions.quarantinedAmbiguousRecords.count, 1);
  assert.deepEqual(
    result.quality.exclusions.quarantinedAmbiguousRecords.records,
    [ambiguousRecord],
  );
  assert.equal(result.records.some(({ service }) => service === 'Payments-API'), false);
});

test('preserves null latency and reports its location', () => {
  const record = {
    date: '2026-10-05',
    service: 'media-resize',
    region: 'us-east-1',
    requests: 10,
    errors: 1,
    p95_ms: null,
    cost_usd: 2,
  };

  const result = cleanData([record]);

  assert.equal(result.records[0].p95_ms, null);
  assert.equal(result.quality.flags.missingLatency.count, 1);
  assert.deepEqual(result.quality.flags.missingLatency.records, [record]);
});

test('retains and flags negative cost without changing its value', () => {
  const record = {
    date: '2026-10-09',
    service: 'search',
    region: 'ap-southeast-1',
    requests: 10,
    errors: 1,
    p95_ms: 20,
    cost_usd: -130.28,
  };

  const result = cleanData([record]);

  assert.deepEqual(result.records, [record]);
  assert.equal(result.quality.flags.possibleBillingAdjustments.count, 1);
  assert.deepEqual(
    result.quality.flags.possibleBillingAdjustments.records,
    [record],
  );
});

test('does not mutate the input records', () => {
  const input = [
    {
      date: '2026-10-01',
      service: 'auth-api',
      region: 'ap-south-1',
      requests: 10,
      errors: 1,
      p95_ms: 20,
      cost_usd: 2,
    },
  ];
  const original = structuredClone(input);

  cleanData(input);

  assert.deepEqual(input, original);
  assert.notStrictEqual(cleanData(input).records[0], input[0]);
});

test('reports the approved missing observation without creating a row', () => {
  const result = cleanData(realRecords);

  assert.equal(
    result.records.some(
      ({ date, service, region }) =>
        date === '2026-10-19' &&
        service === 'web-gateway' &&
        region === 'ap-south-1',
    ),
    false,
  );
  assert.equal(result.quality.flags.missingObservations.count, 1);
  assert.deepEqual(result.quality.flags.missingObservations.records, [
    {
      date: '2026-10-19',
      service: 'web-gateway',
      region: 'ap-south-1',
    },
  ]);
});

test('cleans the real dataset to 239 records and eight canonical services', () => {
  const result = cleanData(realRecords);

  assert.equal(result.quality.sourceRecordCount, 241);
  assert.equal(result.quality.usableRecordCount, 239);
  assert.equal(result.records.length, 239);
  assert.deepEqual(
    [...new Set(result.records.map(({ service }) => service))].sort(),
    [
      'auth-api',
      'ledger',
      'media-resize',
      'notifications',
      'payments-api',
      'reports',
      'search',
      'web-gateway',
    ],
  );
  assert.equal(result.quality.exclusions.duplicateCopies.count, 1);
  assert.equal(result.quality.exclusions.quarantinedAmbiguousRecords.count, 1);
  assert.equal(result.quality.flags.missingLatency.count, 2);
  assert.equal(result.quality.flags.possibleBillingAdjustments.count, 1);
});
