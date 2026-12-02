import { useEffect, useState } from 'react';
import { fetchUsage } from './api.js';
import DataIntegrityPanel from './components/DataIntegrityPanel.jsx';
import DegradationInsight from './components/DegradationInsight.jsx';
import LineChart from './components/LineChart.jsx';
import {
  ErrorRateMetric,
  RequestMetric,
  WorstLatencyMetric,
} from './components/MetricCard.jsx';
import ServicePerformanceTable from './components/ServicePerformanceTable.jsx';
import ServiceSidebar from './components/ServiceSidebar.jsx';
import { formatPeriod } from './formatters.js';

const EMPTY_SERVICES = [];
const DATE_PRESETS = [30, 14, 7];

function DashboardState({ title, message, action }) {
  return (
    <div className="page-state" role={action ? 'alert' : 'status'}>
      <h2>{title}</h2>
      <p>{message}</p>
      {action ? (
        <button className="primary-button" type="button" onClick={action.onClick}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

export default function App() {
  const [selectedService, setSelectedService] = useState(null);
  const [selectedDays, setSelectedDays] = useState(30);
  const [data, setData] = useState(null);
  const [viewState, setViewState] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setViewState('loading');
    setErrorMessage('');

    fetchUsage(selectedService, selectedDays, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response);
        setViewState(response.records.length === 0 ? 'empty' : 'ready');
      })
      .catch((error) => {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setErrorMessage(error.message);
        setViewState('error');
      });

    return () => controller.abort();
  }, [selectedService, selectedDays, retryCount]);

  const services = data?.services ?? EMPTY_SERVICES;
  const chartScope = selectedService
    ? `for ${selectedService}`
    : `across ${services.length} services`;
  const selectedTrend = selectedService
    ? data?.degradationInsights.services.find(({ service }) => service === selectedService)
    : null;
  const chartHighlightDescription = selectedService && data
    ? `The shaded band marks the latest seven calendar days (${formatPeriod(data.degradationInsights.recentPeriod)}) using this service's trend classification. This is a comparison, not a confirmed incident.`
    : null;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to dashboard content</a>
      <ServiceSidebar
        services={services}
        serviceTrends={data?.degradationInsights.services ?? []}
        previousPeriod={data?.degradationInsights.previousPeriod}
        recentPeriod={data?.degradationInsights.recentPeriod}
        selectedService={selectedService}
        period={data?.datasetPeriod ?? data?.period}
        onSelectService={setSelectedService}
      />

      <div className="workspace">
        <header className="page-header">
          <div className="page-header-inner">
            <div className="page-title-group">
              <div className="page-title-line">
                <h1>{selectedService ?? 'Operations Overview'}</h1>
                {data ? <span className="period-badge">{formatPeriod(data.period)}</span> : null}
              </div>
              <p>Service performance and ingestion coverage for the selected view.</p>
            </div>
            <div className="date-range-control" role="group" aria-label="Filter dashboard by date range">
              {DATE_PRESETS.map((days) => (
                <button
                  key={days}
                  className="date-range-button"
                  type="button"
                  aria-label={`Last ${days} days`}
                  aria-pressed={selectedDays === days}
                  onClick={() => setSelectedDays(days)}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>
        </header>

        <main id="main-content" className="dashboard-content" tabIndex={-1}>
          {viewState === 'loading' ? (
            <DashboardState title="Loading service data" message="Fetching the selected service view…" />
          ) : null}
          {viewState === 'error' ? (
            <DashboardState
              title="Service data could not be loaded"
              message={errorMessage}
              action={{ label: 'Retry', onClick: () => setRetryCount((count) => count + 1) }}
            />
          ) : null}
          {viewState === 'empty' ? (
            <DashboardState
              title="No records for this view"
              message="The API returned no usable records for the selected service."
            />
          ) : null}

          {viewState === 'ready' && data ? (
            <>
              <section className="metrics-grid" aria-label="Operational metrics">
                <RequestMetric
                  metrics={data.metrics}
                  recordCount={data.records.length}
                />
                <ErrorRateMetric metrics={data.metrics} recordCount={data.records.length} />
                <WorstLatencyMetric metrics={data.metrics} />
              </section>

              <DegradationInsight
                insights={data.degradationInsights}
                selectedService={selectedService}
                onSelectService={setSelectedService}
              />

              <section className="charts-grid" aria-label="Performance analytics">
                <LineChart
                  title="Daily Weighted Error Rate (%)"
                  description={`Request-weighted daily error rate ${chartScope}.`}
                  legend="Error %"
                  points={data.charts.errorRate}
                  valueKey="valuePercent"
                  valueKind="percent"
                  color="var(--color-primary)"
                  highlightPeriod={selectedService ? data.degradationInsights.recentPeriod : null}
                  highlightStatus={selectedTrend?.classification ?? 'gray'}
                  highlightDescription={chartHighlightDescription}
                />
                <LineChart
                  title="Daily Maximum Observed P95 Latency (ms)"
                  description={`Highest observed daily p95 ${chartScope}.`}
                  legend="Max P95 ms"
                  points={data.charts.maxP95}
                  valueKey="valueMs"
                  valueKind="milliseconds"
                  color="var(--color-secondary)"
                  highlightPoint={data.metrics.worstP95}
                />
              </section>

              <ServicePerformanceTable
                summaries={data.serviceSummaries}
                serviceTrends={data.degradationInsights.services}
                previousPeriod={data.degradationInsights.previousPeriod}
                recentPeriod={data.degradationInsights.recentPeriod}
                selectedService={selectedService}
                onSelectService={setSelectedService}
              />

              <DataIntegrityPanel quality={data.quality} />
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
