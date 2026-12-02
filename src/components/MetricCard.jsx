import { formatCompactNumber, formatDate, formatNumber } from '../formatters.js';

function MetricIcon({ kind }) {
  if (kind === 'requests') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3 16.5h14M5 14V9m5 5V4m5 10v-7" />
      </svg>
    );
  }

  if (kind === 'errors') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7" />
        <path d="M10 6v5m0 3h.01" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 14.5a7 7 0 1 1 14 0M10 10l3.5-3M6 15h8" />
      <circle cx="10" cy="10" r="1" />
    </svg>
  );
}

export default function MetricCard({ kind, label, value, detail }) {
  return (
    <article className="metric-card">
      <div className="metric-card-heading">
        <div className="metric-label-wrap">
          <MetricIcon kind={kind} />
          <h2>{label}</h2>
        </div>
      </div>
      <div className="metric-value-row">
        <strong className="metric-value">{value}</strong>
      </div>
      <p className="metric-detail">{detail}</p>
    </article>
  );
}

export function RequestMetric({ metrics, recordCount }) {
  return (
    <MetricCard
      kind="requests"
      label="Total Requests"
      value={formatCompactNumber(metrics.requestCount)}
      detail={`${formatNumber(recordCount)} usable observations`}
    />
  );
}

export function ErrorRateMetric({ metrics, recordCount }) {
  const rate = metrics.errorRatePercent;

  return (
    <MetricCard
      kind="errors"
      label="Weighted Error Rate"
      value={rate == null ? 'Unavailable' : `${rate.toFixed(2)}%`}
      detail={
        rate == null
          ? 'No requests are available for this view'
          : `Request-weighted across ${formatNumber(recordCount)} observations`
      }
    />
  );
}

export function WorstLatencyMetric({ metrics }) {
  const worst = metrics.worstP95;

  return (
    <MetricCard
      kind="latency"
      label="Worst Daily P95"
      value={worst ? `${formatNumber(worst.valueMs)} ms` : 'Unavailable'}
      detail={
        worst
          ? `${worst.service} · ${formatDate(worst.date)}`
          : 'No non-null p95 observations'
      }
    />
  );
}
