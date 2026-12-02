import { isDeepStrictEqual } from 'node:util';

const AMBIGUOUS_RECORD = {
  date: '2026-10-19',
  service: 'Payments-API',
  region: 'ap-south-1',
};

const KNOWN_MISSING_OBSERVATION = {
  date: '2026-10-19',
  service: 'web-gateway',
  region: 'ap-south-1',
};

function copyRecord(record) {
  return { ...record };
}

function isAmbiguousRecord(record) {
  return (
    record.date === AMBIGUOUS_RECORD.date &&
    record.service === AMBIGUOUS_RECORD.service &&
    record.region === AMBIGUOUS_RECORD.region
  );
}

function findKnownMissingObservations(records) {
  const observation = KNOWN_MISSING_OBSERVATION;
  const observationIsInDateRange =
    records.some(({ date }) => date <= observation.date) &&
    records.some(({ date }) => date >= observation.date);
  const serviceRegionExists = records.some(
    ({ service, region }) =>
      service === observation.service && region === observation.region,
  );
  const observationExists = records.some(
    ({ date, service, region }) =>
      date === observation.date &&
      service === observation.service &&
      region === observation.region,
  );

  if (observationIsInDateRange && serviceRegionExists && !observationExists) {
    return [{ ...observation }];
  }

  return [];
}

function flaggedRecords(records, predicate) {
  return records.filter(predicate).map(copyRecord);
}

export function cleanData(inputRecords) {
  const uniqueRecords = [];
  const duplicateCopies = [];

  for (const record of inputRecords) {
    if (uniqueRecords.some((existing) => isDeepStrictEqual(existing, record))) {
      duplicateCopies.push(copyRecord(record));
    } else {
      uniqueRecords.push(record);
    }
  }

  // This known absence comes from the approved audit; it is reported, never imputed.
  const missingObservations = findKnownMissingObservations(uniqueRecords);
  const quarantinedAmbiguousRecords = uniqueRecords.filter(isAmbiguousRecord);
  const records = uniqueRecords
    .filter((record) => !isAmbiguousRecord(record))
    .map(copyRecord);

  const missingLatencyRecords = flaggedRecords(records, ({ p95_ms }) => p95_ms === null);
  const possibleBillingAdjustments = flaggedRecords(
    records,
    ({ cost_usd }) => cost_usd < 0,
  );

  return {
    records,
    quality: {
      sourceRecordCount: inputRecords.length,
      usableRecordCount: records.length,
      exclusions: {
        duplicateCopies: {
          count: duplicateCopies.length,
          records: duplicateCopies,
        },
        quarantinedAmbiguousRecords: {
          count: quarantinedAmbiguousRecords.length,
          records: quarantinedAmbiguousRecords.map(copyRecord),
        },
      },
      flags: {
        missingLatency: {
          count: missingLatencyRecords.length,
          records: missingLatencyRecords,
        },
        missingObservations: {
          count: missingObservations.length,
          records: missingObservations,
        },
        possibleBillingAdjustments: {
          count: possibleBillingAdjustments.length,
          records: possibleBillingAdjustments,
          semantics: 'Possible billing adjustment; semantics are unconfirmed.',
        },
      },
    },
  };
}
