import {
  formatDate,
  formatDegradationTooltip,
  formatPercent,
  formatPercentagePointChange,
} from '../formatters.js';

function formatPeriod(period) {
  return `${formatDate(period.from)}–${formatDate(period.to)}`;
}

function formatChange(change) {
  return formatPercentagePointChange(change);
}

function TrendIcon({ classification, isImproving }) {
  const isIncreasing = classification === 'red' || classification === 'orange';
  const isInsufficient = classification === 'gray';

  return (
    <svg className="degradation-icon" data-status={classification} viewBox="0 0 24 24" aria-hidden="true">
      {isInsufficient ? (
        <>
          <path d="M12 3 22 21H2L12 3Z" />
          <path d="M12 9v5m0 3h.01" />
        </>
      ) : isIncreasing ? (
        <>
          <path d="m4 17 6-6 4 4 6-8" />
          <path d="M14 7h6v6" />
        </>
      ) : isImproving ? (
        <>
          <path d="m4 7 6 6 4-4 6 7" />
          <path d="M14 16h6v-6" />
        </>
      ) : (
        <path d="M4 12h16m-5-5 5 5-5 5" />
      )}
    </svg>
  );
}

function getClassificationLabel(classification) {
  if (classification === 'red') return 'Significant increase';
  if (classification === 'orange') return 'Increasing';
  if (classification === 'green') return 'Stable or improving';
  return 'Insufficient data';
}

export default function DegradationInsight({
  insights,
  selectedService,
  onSelectService,
}) {
  const isServiceView = selectedService !== null;
  const trend = isServiceView
    ? insights.services.find(({ service }) => service === selectedService)
    : insights.leadingIncrease;
  const comparableCount = insights.services.filter(
    ({ classification }) => classification !== 'gray',
  ).length;
  const isNoIncrease = !isServiceView && !trend && comparableCount > 0;
  const classification = trend?.classification ?? (isNoIncrease ? 'green' : 'gray');
  const classificationLabel = getClassificationLabel(classification);
  const tooltip = trend
    ? formatDegradationTooltip(trend, insights.previousPeriod, insights.recentPeriod)
    : isNoIncrease
      ? `Green trend summary. No positive error-rate change among ${comparableCount} comparable services.`
      : 'Gray trend summary. No services had sufficient data for both comparison windows.';
  const title = isServiceView
    ? trend?.classification === 'red'
      ? `${selectedService} has a significant error-rate increase`
      : trend?.classification === 'orange'
        ? `${selectedService} error rate is increasing`
        : trend?.classification === 'green'
          ? `${selectedService} is stable or improving`
          : `${selectedService} trend has insufficient data`
    : trend?.classification === 'red'
      ? `${trend.service} has a significant error-rate increase`
      : trend
        ? `${trend.service} error rate is increasing`
        : isNoIncrease
          ? 'No increase observed'
          : 'Insufficient data to compare';

  return (
    <section className="degradation-section" aria-labelledby="degradation-heading">
      <article className="degradation-card" data-status={classification}>
        <div className="degradation-copy">
          <div className="degradation-title-row">
            <TrendIcon
              classification={classification}
              isImproving={trend?.changePercentagePoints < 0}
            />
            <div>
              <p className="degradation-eyebrow">
                {isServiceView ? 'Selected service trend' : 'Operational insight'}
              </p>
              <h2 id="degradation-heading">{title}</h2>
            </div>
            <span
              className="degradation-classification"
              role="img"
              aria-label={tooltip}
              title={tooltip}
            >
              {classificationLabel}
            </span>
          </div>

          {trend ? (
            <>
              <div className="degradation-metrics">
                <div>
                  <span>Previous error rate</span>
                  <strong>{formatPercent(trend.previousErrorRatePercent, 3)}</strong>
                  <small>{formatPeriod(insights.previousPeriod)}</small>
                </div>
                <div>
                  <span>Recent error rate</span>
                  <strong>{formatPercent(trend.recentErrorRatePercent, 3)}</strong>
                  <small>{formatPeriod(insights.recentPeriod)}</small>
                </div>
                <div>
                  <span>Change</span>
                  <strong>{formatChange(trend.changePercentagePoints)}</strong>
                  <small>
                    {trend.previousCoverage.observedDays}/{trend.previousCoverage.expectedDays} and{' '}
                    {trend.recentCoverage.observedDays}/{trend.recentCoverage.expectedDays} days observed
                  </small>
                </div>
              </div>
              {trend.classification === 'gray' ? (
                <p className="degradation-note">
                  Insufficient data: each window needs complete daily coverage and a defined weighted error rate.
                </p>
              ) : (
                <p className="degradation-note">
                  Application-defined trend comparison; it does not indicate an SLA breach or confirmed outage.
                </p>
              )}
            </>
          ) : isNoIncrease ? (
            <p className="degradation-note">
              No positive error-rate change was observed among {comparableCount} comparable services.{' '}
              {insights.services.length - comparableCount} services had insufficient data.
              <span className="degradation-date-range">
                {' '}Comparing {formatPeriod(insights.previousPeriod)} with {formatPeriod(insights.recentPeriod)}.
              </span>
            </p>
          ) : (
            <p className="degradation-note">
              No service has complete coverage and defined weighted error rates for both comparison windows.
            </p>
          )}
        </div>

        {!isServiceView && trend ? (
          <button
            className="degradation-action"
            type="button"
            onClick={() => onSelectService(trend.service)}
          >
            View Service
            <span aria-hidden="true">→</span>
          </button>
        ) : null}

      </article>
    </section>
  );
}
