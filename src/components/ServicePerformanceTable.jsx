import {
  formatDate,
  formatDegradationTooltip,
  formatNumber,
  formatPercent,
  formatPercentagePointChange,
} from '../formatters.js';

function Sparkline({ points, service, classification }) {
  const observed = points.filter(({ valuePercent }) => valuePercent != null);
  if (observed.length === 0) {
    return <span className="trend-unavailable">Unavailable</span>;
  }

  const maximum = Math.max(...observed.map(({ valuePercent }) => valuePercent), 0.01);
  const width = 68;
  const height = 20;
  const pad = 2;
  const coordinates = points.map((point, index) => {
    if (point.valuePercent == null) return null;

    return {
      date: point.date,
      x: pad + (index / Math.max(1, points.length - 1)) * (width - pad * 2),
      y: height - pad - (point.valuePercent / maximum) * (height - pad * 2),
    };
  });

  const segments = [];
  let currentSegment = [];
  for (const point of coordinates) {
    if (!point) {
      if (currentSegment.length) segments.push(currentSegment);
      currentSegment = [];
    } else {
      currentSegment.push(point);
    }
  }
  if (currentSegment.length) segments.push(currentSegment);

  return (
    <svg
      className="service-sparkline"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      data-status={classification ?? 'gray'}
      aria-label={`${service} daily error-rate trend for the selected date range`}
    >
      <title>{`${service} daily error-rate trend for the selected date range`}</title>
      {segments.map((segment, index) => (
        <path
          key={index}
          d={segment.map(({ x, y }, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'}${x},${y}`).join(' ')}
        />
      ))}
    </svg>
  );
}

export default function ServicePerformanceTable({
  summaries,
  serviceTrends,
  previousPeriod,
  recentPeriod,
  selectedService,
  onSelectService,
}) {
  return (
    <section className="service-section" aria-labelledby="service-table-heading">
      <div className="section-heading-row">
        <div>
          <h2 id="service-table-heading">Service Performance</h2>
          <p>
            Service metrics and sparklines use the selected date range. Trend changes compare
            the latest seven dataset calendar days with the preceding seven, independent of
            the selected date preset.
          </p>
        </div>
        <span className="section-count">{summaries.length} services</span>
      </div>

      <div className="table-scroll" tabIndex={0} aria-label="Scrollable service performance table">
        <table className="service-table">
          <caption className="visually-hidden">
            Service metrics for the selected date range. Select a service name to filter the dashboard.
          </caption>
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col" className="numeric-cell">Requests</th>
              <th scope="col" className="numeric-cell">Error rate</th>
              <th scope="col" className="numeric-cell">Worst P95</th>
              <th scope="col" className="trend-heading">7d Error-Rate Change</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((summary) => {
              const selected = selectedService === summary.service;
              const trend = serviceTrends.find((item) => item.service === summary.service);
              const trendDescription = formatDegradationTooltip(
                trend,
                previousPeriod,
                recentPeriod,
              );

              return (
                <tr key={summary.service} className={selected ? 'is-selected' : undefined}>
                  <th scope="row">
                    <button
                      type="button"
                      className="table-service-button"
                      aria-pressed={selected}
                      aria-label={`${summary.service}. ${trendDescription}`}
                      title={`${summary.service}. ${trendDescription}`}
                      onClick={() => onSelectService(summary.service)}
                    >
                      <span
                        className="service-nav-dot"
                        data-status={trend?.classification ?? 'gray'}
                        aria-hidden="true"
                      />
                      {summary.service}
                    </button>
                  </th>
                  <td className="numeric-cell">{formatNumber(summary.requestCount)}</td>
                  <td className="numeric-cell">{formatPercent(summary.errorRatePercent)}</td>
                  <td className="numeric-cell">
                    {summary.worstP95 ? (
                      <>
                        <span>{formatNumber(summary.worstP95.valueMs)} ms</span>
                        <span className="table-date">{formatDate(summary.worstP95.date)}</span>
                      </>
                    ) : 'Unavailable'}
                  </td>
                  <td className="trend-cell">
                    <Sparkline
                      points={summary.dailyErrorRate}
                      service={summary.service}
                      classification={trend?.classification}
                    />
                    <span
                      className="trend-change"
                      data-status={trend?.classification ?? 'gray'}
                      aria-label={trendDescription}
                      title={trendDescription}
                    >
                      {trend?.changePercentagePoints == null
                        ? 'Unavailable'
                        : formatPercentagePointChange(trend.changePercentagePoints)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
