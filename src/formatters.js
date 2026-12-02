const numberFormatter = new Intl.NumberFormat('en-US');
const compactNumberFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const percentagePointFormatter = new Intl.NumberFormat('en-US', {
  maximumSignificantDigits: 3,
  useGrouping: false,
});
const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
});
const yearFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  timeZone: 'UTC',
});

function parseIsoDate(value) {
  return new Date(`${value}T12:00:00Z`);
}

export function formatNumber(value) {
  return value == null ? 'Unavailable' : numberFormatter.format(value);
}

export function formatCompactNumber(value) {
  return value == null ? 'Unavailable' : compactNumberFormatter.format(value);
}

export function formatPercent(value, fractionDigits = 2) {
  return value == null ? 'Unavailable' : `${value.toFixed(fractionDigits)}%`;
}

export function formatPercentagePointChange(value) {
  if (value == null) return 'Unavailable';
  const sign = value > 0 ? '+' : '';
  return `${sign}${percentagePointFormatter.format(value)} pp`;
}

export function formatDate(value) {
  return value ? dateFormatter.format(parseIsoDate(value)) : 'Unavailable';
}

export function formatShortDate(value) {
  if (!value) return 'Unavailable';
  const date = parseIsoDate(value);
  return `${monthFormatter.format(date)} ${date.getUTCDate()}`;
}

export function formatPeriod(period) {
  if (!period?.from || !period?.to) return 'Dataset period unavailable';

  const from = parseIsoDate(period.from);
  const to = parseIsoDate(period.to);
  const sameMonth =
    from.getUTCMonth() === to.getUTCMonth() &&
    from.getUTCFullYear() === to.getUTCFullYear();

  if (sameMonth) {
    return `${monthFormatter.format(from)} ${from.getUTCDate()}–${to.getUTCDate()}, ${yearFormatter.format(to)}`;
  }

  return `${formatDate(period.from)} – ${formatDate(period.to)}`;
}

export function formatCurrency(value) {
  if (value == null) return 'Unavailable';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
}

export function formatDegradationTooltip(trend, previousPeriod, recentPeriod) {
  if (!trend) return 'Gray trend indicator. Comparison unavailable.';

  const previousRange = `${formatDate(previousPeriod.from)}–${formatDate(previousPeriod.to)}`;
  const recentRange = `${formatDate(recentPeriod.from)}–${formatDate(recentPeriod.to)}`;
  const coverage =
    `Previous coverage ${trend.previousCoverage.observedDays}/${trend.previousCoverage.expectedDays} days; ` +
    `recent coverage ${trend.recentCoverage.observedDays}/${trend.recentCoverage.expectedDays} days.`;

  if (trend.classification === 'gray') {
    return `Gray trend indicator. Insufficient data to compare error rates. ` +
      `Previous rate ${formatPercent(trend.previousErrorRatePercent, 3)} (${previousRange}); ` +
      `recent rate ${formatPercent(trend.recentErrorRatePercent, 3)} (${recentRange}). ${coverage}`;
  }

  const change = trend.changePercentagePoints;
  const direction = change > 0
    ? `increased by ${percentagePointFormatter.format(change)} percentage points`
    : change < 0
      ? `decreased by ${percentagePointFormatter.format(Math.abs(change))} percentage points`
      : 'did not change';
  const colorName = trend.classification[0].toUpperCase() + trend.classification.slice(1);

  return `${colorName} trend indicator. Error rate ${direction}, from ` +
    `${formatPercent(trend.previousErrorRatePercent, 3)} (${previousRange}) to ` +
    `${formatPercent(trend.recentErrorRatePercent, 3)} (${recentRange}). ${coverage} ` +
    'This application-defined trend classification is not an SLA status.';
}
