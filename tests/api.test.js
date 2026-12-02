import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { calculateMetrics } from '../server/analytics.js';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const serverEntry = fileURLToPath(new URL('../server/index.js', import.meta.url));
let serverProcess;
let baseUrl;

async function findAvailablePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve, reject) => {
    probe.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

before(async () => {
  const port = await findAvailablePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: projectRoot,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error(`API server did not start. Output: ${output}`));
    }, 5_000);

    serverProcess.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('API listening')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProcess.stderr.on('data', (chunk) => {
      output += chunk;
    });
    serverProcess.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    serverProcess.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`API server exited with code ${code}. Output: ${output}`));
    });
  });
});

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    const exited = once(serverProcess, 'exit');
    serverProcess.kill();
    await exited;
  }
});

test('returns the full usable dataset, global services, period, and Phase 2 metrics', async () => {
  const response = await fetch(`${baseUrl}/api/usage`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.period, { from: '2026-10-01', to: '2026-10-30' });
  assert.deepEqual(body.datasetPeriod, body.period);
  assert.equal(body.selectedDays, 30);
  assert.equal(body.selectedService, null);
  assert.deepEqual(body.services, [
    'auth-api',
    'ledger',
    'media-resize',
    'notifications',
    'payments-api',
    'reports',
    'search',
    'web-gateway',
  ]);
  assert.equal(body.records.length, 239);
  assert.deepEqual(body.metrics, {
    requestCount: 44_229_319,
    errorRatePercent: 0.37874876617476294,
    worstP95: {
      valueMs: 1_389,
      service: 'search',
      date: '2026-10-30',
    },
  });
  assert.equal(body.quality.scope, 'dataset-wide');
  assert.equal(body.quality.sourceRecordCount, 241);
  assert.equal(body.quality.usableRecordCount, 239);
  assert.equal(body.quality.observationCoverage.observedCount, 239);
  assert.equal(body.quality.observationCoverage.expectedCount, 240);
  assert.equal(body.charts.errorRate.length, 30);
  assert.equal(body.charts.maxP95.at(-1).valueMs, 1_389);
  assert.equal(body.serviceSummaries.length, 8);
  assert.equal(body.degradationInsights.services.length, 8);
  assert.equal(body.degradationInsights.leadingIncrease.service, 'search');
  assert.ok(
    Math.abs(body.degradationInsights.leadingIncrease.changePercentagePoints - 1.8545702808276152) < 1e-12,
  );
  assert.ok(body.degradationInsights.services.every(({ status, classification }) =>
    (status === 'sufficient-data' && ['green', 'orange', 'red'].includes(classification)) ||
    (status === 'insufficient-data' && classification === 'gray'),
  ));
  const webGatewayTrend = body.degradationInsights.services.find(
    ({ service }) => service === 'web-gateway',
  );
  assert.equal(webGatewayTrend.status, 'insufficient-data');
  assert.equal(webGatewayTrend.previousCoverage.observedDays, 6);
  assert.equal(webGatewayTrend.previousCoverage.expectedDays, 7);
  assert.equal(webGatewayTrend.changePercentagePoints, null);
  assert.deepEqual(body.degradationInsights.previousPeriod, {
    from: '2026-10-17',
    to: '2026-10-23',
  });
  assert.deepEqual(body.degradationInsights.recentPeriod, {
    from: '2026-10-24',
    to: '2026-10-30',
  });
});

test('supports the 14 day range and recalculates metrics, charts, and service summaries', async () => {
  const response = await fetch(`${baseUrl}/api/usage?days=14`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.period, { from: '2026-10-17', to: '2026-10-30' });
  assert.deepEqual(body.datasetPeriod, { from: '2026-10-01', to: '2026-10-30' });
  assert.equal(body.selectedDays, 14);
  assert.ok(body.records.every(({ date }) => date >= '2026-10-17' && date <= '2026-10-30'));
  assert.deepEqual(body.metrics, calculateMetrics(body.records));
  assert.equal(body.charts.errorRate.length, 14);
  assert.equal(body.charts.maxP95.length, 14);
  assert.equal(body.serviceSummaries.length, 8);

  for (const summary of body.serviceSummaries) {
    const serviceRecords = body.records.filter(({ service }) => service === summary.service);
    assert.deepEqual(
      { requestCount: summary.requestCount, errorRatePercent: summary.errorRatePercent },
      {
        requestCount: serviceRecords.reduce((total, record) => total + record.requests, 0),
        errorRatePercent: calculateMetrics(serviceRecords).errorRatePercent,
      },
    );
  }
});

test('combines service and date filters while keeping trends and quality dataset-wide', async () => {
  const fullResponse = await fetch(`${baseUrl}/api/usage`);
  const fullData = await fullResponse.json();
  const rangeResponse = await fetch(`${baseUrl}/api/usage?days=7`);
  const rangeData = await rangeResponse.json();
  const response = await fetch(`${baseUrl}/api/usage?service=search&days=7`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(rangeData.period, { from: '2026-10-24', to: '2026-10-30' });
  assert.equal(rangeData.selectedDays, 7);
  assert.ok(rangeData.records.every(({ date }) => date >= '2026-10-24' && date <= '2026-10-30'));

  assert.equal(body.selectedService, 'search');
  assert.equal(body.selectedDays, 7);
  assert.deepEqual(body.period, rangeData.period);
  assert.equal(body.records.length, 7);
  assert.ok(body.records.every(({ service, date }) =>
    service === 'search' && date >= '2026-10-24' && date <= '2026-10-30',
  ));
  assert.deepEqual(body.metrics, calculateMetrics(body.records));
  assert.equal(body.charts.errorRate.length, 7);
  assert.equal(body.serviceSummaries.length, 8);
  assert.deepEqual(body.degradationInsights, fullData.degradationInsights);
  assert.deepEqual(body.quality, fullData.quality);

  const searchSummary = body.serviceSummaries.find(({ service }) => service === 'search');
  assert.equal(
    searchSummary.requestCount,
    rangeData.records
      .filter(({ service }) => service === 'search')
      .reduce((total, record) => total + record.requests, 0),
  );
});

test('rejects unsupported and malformed days query values', async () => {
  for (const query of [
    '?days=15',
    '?days=',
    '?days=foo',
    '?days=07',
    '?days=7&days=14',
    '?startDate=2026-10-17',
  ]) {
    const response = await fetch(`${baseUrl}/api/usage${query}`);
    assert.equal(response.status, 400, `${query} should be rejected`);
  }
});

test('service filtering affects records and metrics but not available services or global quality', async () => {
  const allResponse = await fetch(`${baseUrl}/api/usage`);
  const allData = await allResponse.json();
  const response = await fetch(`${baseUrl}/api/usage?service=search`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.selectedService, 'search');
  assert.equal(body.records.length, 30);
  assert.ok(body.records.every(({ service }) => service === 'search'));
  assert.deepEqual(body.services, allData.services);
  assert.deepEqual(body.serviceSummaries, allData.serviceSummaries);
  assert.deepEqual(body.degradationInsights, allData.degradationInsights);
  assert.deepEqual(body.quality, allData.quality);
  assert.equal(body.charts.errorRate.length, 30);
  assert.equal(body.charts.errorRate.at(-1).valuePercent, (9_911 / 276_439) * 100);
  assert.deepEqual(body.metrics, {
    requestCount: 6_930_654,
    errorRatePercent: (79_002 / 6_930_654) * 100,
    worstP95: {
      valueMs: 1_389,
      service: 'search',
      date: '2026-10-30',
    },
  });
});

test('returns HTTP 400 for an unsupported service', async () => {
  const response = await fetch(`${baseUrl}/api/usage?service=unknown`);

  assert.equal(response.status, 400);
  assert.equal(typeof (await response.json()).error, 'string');
});

test('returns HTTP 400 for malformed service and unsupported query parameters', async () => {
  const malformedQueries = [
    '?service=',
    '?service=search&service=auth-api',
    '?service%5B%5D=search',
    '?startDate=2026-10-01',
  ];

  for (const query of malformedQueries) {
    const response = await fetch(`${baseUrl}/api/usage${query}`);
    assert.equal(response.status, 400, `${query} should be rejected`);
  }
});

test('preserves the health endpoint', async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});
