import { formatDegradationTooltip, formatPeriod } from '../formatters.js';

export default function ServiceSidebar({
  services,
  serviceTrends,
  previousPeriod,
  recentPeriod,
  selectedService,
  period,
  onSelectService,
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-main">
        <a className="brand" href="#main-content" aria-label="ServicePulse overview">
          <span className="brand-wordmark">ServicePulse</span>
          <span className="brand-attribution">SAFE AI hiring assignment</span>
        </a>

        <nav className="sidebar-nav" aria-label="Dashboard navigation">
          <div className="nav-group">
            <h2 className="sidebar-label">Workspace</h2>
            <button
              type="button"
              className={`nav-button${selectedService === null ? ' is-selected' : ''}`}
              aria-pressed={selectedService === null}
              onClick={() => onSelectService(null)}
            >
              <span className="nav-button-label">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 15.5V11m4 4.5V6m4 9.5V8m4 7.5V4" />
                </svg>
                Overview
              </span>
              <span className="sidebar-count">{services.length}</span>
            </button>
          </div>

          <div className="nav-group">
            <h2 className="sidebar-label">Services</h2>
            <ul className="service-nav-list">
              {services.map((service) => {
                const trend = serviceTrends.find((item) => item.service === service);
                const trendDescription = formatDegradationTooltip(
                  trend,
                  previousPeriod,
                  recentPeriod,
                );

                return (
                  <li key={service}>
                    <button
                      type="button"
                      className={`service-nav-button${selectedService === service ? ' is-selected' : ''}`}
                      aria-pressed={selectedService === service}
                      aria-label={`${service}. ${trendDescription}`}
                      title={`${service}. ${trendDescription}`}
                      onClick={() => onSelectService(service)}
                    >
                      <span
                        className="service-nav-dot"
                        data-status={trend?.classification ?? 'gray'}
                        aria-hidden="true"
                      />
                      <span className="service-name">{service}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      <div className="sidebar-footer">
        <span className="sidebar-label">Dataset Window</span>
        <span className="sidebar-period">{formatPeriod(period)}</span>
      </div>
    </aside>
  );
}
