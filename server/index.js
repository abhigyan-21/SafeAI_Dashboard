import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  calculateDailySeries,
  calculateDegradationInsights,
  calculateMetrics,
  calculateObservationCoverage,
  calculateSourceRecordUsability,
  calculateServiceSummaries,
  filterRecords,
  getRollingDateRange,
} from './analytics.js';
import { cleanData } from './cleanData.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);
const isProduction =
  process.env.NODE_ENV === 'production' || process.argv.includes('--production');
const frontendDirectory = fileURLToPath(new URL('../dist/', import.meta.url));
const frontendEntry = fileURLToPath(new URL('../dist/index.html', import.meta.url));

function loadDataset() {
  try {
    const sourceRecords = JSON.parse(
      readFileSync(new URL('../service-usage.json', import.meta.url), 'utf8'),
    );

    if (!Array.isArray(sourceRecords) || sourceRecords.length === 0) {
      throw new TypeError('Expected a non-empty JSON array of service records.');
    }

    const { records, quality } = cleanData(sourceRecords);
    if (records.length === 0) {
      throw new Error('No usable service records remain after cleaning.');
    }

    const dates = [...new Set(sourceRecords.map(({ date }) => date))].sort();
    const services = [...new Set(records.map(({ service }) => service))].sort();
    const datasetQuality = {
      scope: 'dataset-wide',
      ...quality,
      observationCoverage: calculateObservationCoverage(
        records.length,
        quality.flags.missingObservations.count,
      ),
      sourceRecordUsability: calculateSourceRecordUsability(
        quality.usableRecordCount,
        quality.sourceRecordCount,
      ),
    };

    return {
      records,
      services,
      dates,
      degradationInsights: calculateDegradationInsights(records, dates),
      period: { from: dates[0], to: dates.at(-1) },
      quality: datasetQuality,
    };
  } catch (cause) {
    throw new Error(
      `Unable to load and prepare service-usage.json: ${cause.message}`,
      { cause },
    );
  }
}

// Load once at startup so a missing or malformed source prevents the API from serving.
const dataset = loadDataset();

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.get('/api/usage', (request, response) => {
  const unsupportedParameters = Object.keys(request.query).filter(
    (name) => name !== 'service' && name !== 'days',
  );

  if (unsupportedParameters.length > 0) {
    return response.status(400).json({
      error: 'Only the service and days query parameters are supported.',
    });
  }

  const selectedService = request.query.service ?? null;
  if (
    selectedService !== null &&
    (typeof selectedService !== 'string' || !dataset.services.includes(selectedService))
  ) {
    return response.status(400).json({
      error: 'The service parameter must match an available service.',
    });
  }

  const rawDays = request.query.days;
  const selectedDays = rawDays === undefined ? 30 : Number(rawDays);
  if (
    (rawDays !== undefined && typeof rawDays !== 'string') ||
    ![30, 14, 7].includes(selectedDays) ||
    (rawDays !== undefined && rawDays !== String(selectedDays))
  ) {
    return response.status(400).json({
      error: 'The days parameter must be one of 30, 14, or 7.',
    });
  }

  const dateRange = getRollingDateRange(dataset.dates, selectedDays);
  const dateFilteredRecords = filterRecords(dataset.records, { period: dateRange.period });
  const records = filterRecords(dataset.records, {
    service: selectedService,
    period: dateRange.period,
  });

  return response.json({
    period: dateRange.period,
    datasetPeriod: dataset.period,
    selectedDays,
    services: dataset.services,
    selectedService,
    metrics: calculateMetrics(records),
    charts: calculateDailySeries(records, dateRange.dates),
    serviceSummaries: calculateServiceSummaries(
      dateFilteredRecords,
      dateRange.dates,
      dataset.services,
    ),
    degradationInsights: dataset.degradationInsights,
    records,
    quality: dataset.quality,
  });
});

if (isProduction) {
  if (!existsSync(frontendEntry)) {
    throw new Error('Production frontend build is missing. Run `npm run build` before starting.');
  }

  app.use(express.static(frontendDirectory));
  app.get(/^(?!\/api(?:\/|$)).*/, (_request, response) => {
    response.sendFile(frontendEntry);
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`ServicePulse API listening on http://127.0.0.1:${port}`);
});
