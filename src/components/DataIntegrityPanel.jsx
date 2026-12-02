import { formatCurrency, formatDate, formatNumber } from '../formatters.js';

function IntegrityIcon() {
  return (
    <svg className="integrity-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 2.5 16 5v4.6c0 3.7-2.5 6.4-6 7.9-3.5-1.5-6-4.2-6-7.9V5l6-2.5Z" />
      <path d="m7.3 9.9 1.8 1.8 3.7-4" />
    </svg>
  );
}

export default function DataIntegrityPanel({ quality }) {
  const { observationCoverage } = quality;
  const { sourceRecordUsability } = quality;
  const { flags, exclusions } = quality;

  return (
    <section className="quality-section" aria-label="Data quality">
      <details className="quality-disclosure">
        <summary>
          <div className="quality-summary-main">
            <IntegrityIcon />
            <span className="quality-title">Data Integrity &amp; Ingestion Coverage</span>
            <span className="quality-summary-stats">
              {formatNumber(observationCoverage.observedCount)} / {formatNumber(observationCoverage.expectedCount)} expected observations
              {' · '}
              {formatNumber(sourceRecordUsability.usableCount)} / {formatNumber(sourceRecordUsability.sourceRecordCount)} usable source records
            </span>
          </div>
          <span className="quality-summary-side">
            <span className="quality-badge">
              {exclusions.duplicateCopies.count} duplicate excluded
            </span>
            <span className="quality-badge quality-badge-warning">
              {exclusions.quarantinedAmbiguousRecords.count} ambiguous quarantined
            </span>
            <svg className="disclosure-chevron" viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 7.5 5 5 5-5" />
            </svg>
          </span>
        </summary>

        <div className="quality-details">
          <p className="quality-scope-note">Dataset-wide quality summary; counts do not change with the selected service.</p>

          <div className="coverage-grid">
            <article className="coverage-card">
              <h3>Expected observation coverage</h3>
              <strong>
                {formatNumber(observationCoverage.observedCount)} / {formatNumber(observationCoverage.expectedCount)}
              </strong>
              <p>
                {observationCoverage.coveragePercent == null
                  ? 'Coverage unavailable'
                  : `${observationCoverage.coveragePercent.toFixed(1)}% of expected service-day observations`}
              </p>
            </article>
            <article className="coverage-card">
              <h3>Usable source records</h3>
              <strong>
                {formatNumber(sourceRecordUsability.usableCount)} / {formatNumber(sourceRecordUsability.sourceRecordCount)}
              </strong>
              <p>
                {sourceRecordUsability.usabilityPercent == null
                  ? 'Usability ratio unavailable'
                  : `${sourceRecordUsability.usabilityPercent.toFixed(1)}% of source rows used operationally`}
              </p>
            </article>
          </div>

          <div className="quality-lists">
            <section aria-labelledby="quality-exclusions-heading">
              <h3 id="quality-exclusions-heading">Excluded from operational calculations</h3>
              <ul>
                <li>
                  <span>Exact duplicate copy</span>
                  <strong>{exclusions.duplicateCopies.count}</strong>
                </li>
                <li>
                  <span>Ambiguous Payments-API record quarantined</span>
                  <strong>{exclusions.quarantinedAmbiguousRecords.count}</strong>
                </li>
              </ul>
              {exclusions.quarantinedAmbiguousRecords.count > 0 ? (
                <p className="quality-caveat">
                  Quarantining the ambiguous record may understate aggregate traffic, errors, and cost.
                </p>
              ) : null}
            </section>

            <section aria-labelledby="quality-flags-heading">
              <h3 id="quality-flags-heading">Retained observations to review</h3>
              <ul>
                {flags.missingLatency.records.map((record) => (
                  <li key={`latency-${record.service}-${record.date}`}>
                    <span>Missing p95 · {record.service} · {formatDate(record.date)}</span>
                    <strong>—</strong>
                  </li>
                ))}
                {flags.missingObservations.records.map((record) => (
                  <li key={`observation-${record.service}-${record.date}`}>
                    <span>Missing observation · {record.service} · {formatDate(record.date)}</span>
                    <strong>—</strong>
                  </li>
                ))}
                {flags.possibleBillingAdjustments.records.map((record) => (
                  <li key={`cost-${record.service}-${record.date}`}>
                    <span>
                      Possible billing adjustment · {record.service} · {formatDate(record.date)} · {formatCurrency(record.cost_usd)}
                    </span>
                    <strong>Unconfirmed</strong>
                  </li>
                ))}
              </ul>
              <p className="quality-caveat">Negative cost is retained; its billing meaning is unconfirmed.</p>
            </section>
          </div>
        </div>
      </details>
    </section>
  );
}
