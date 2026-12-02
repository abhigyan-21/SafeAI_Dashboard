import { formatDate, formatNumber, formatPercent, formatShortDate } from '../formatters.js';

const WIDTH = 540;
const HEIGHT = 226;
const PADDING = { top: 12, right: 12, bottom: 34, left: 56 };
const GRID_INTERVALS = 3;

function getNiceStep(maxValue) {
  const roughStep = maxValue / GRID_INTERVALS;
  if (roughStep <= 0) return 1;

  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalizedStep = roughStep / magnitude;
  const niceStep =
    normalizedStep <= 1
      ? 1
      : normalizedStep <= 1.5
        ? 1.5
        : normalizedStep <= 2
          ? 2
          : normalizedStep <= 2.5
            ? 2.5
            : normalizedStep <= 5
              ? 5
              : 10;

  return niceStep * magnitude;
}

function getPointCoordinates(points, valueKey, scaleMax) {
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;

  return points.map((point, index) => {
    const value = point[valueKey];
    if (value == null) return null;

    const x =
      PADDING.left +
      (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
    const y = PADDING.top + plotHeight * (1 - value / scaleMax);

    return { ...point, x, y, value };
  });
}

function splitLineSegments(points) {
  const segments = [];
  let currentSegment = [];

  for (const point of points) {
    if (point === null) {
      if (currentSegment.length > 0) segments.push(currentSegment);
      currentSegment = [];
    } else {
      currentSegment.push(point);
    }
  }

  if (currentSegment.length > 0) segments.push(currentSegment);
  return segments;
}

function getDateTicks(points) {
  if (points.length <= 1) return points.map((point, index) => ({ ...point, index }));

  const indices = [0, 1, 2, 3].map((step) =>
    Math.round((step * (points.length - 1)) / 3),
  );
  return [...new Set(indices)].map((index) => ({ ...points[index], index }));
}

export default function LineChart({
  title,
  description,
  legend,
  points,
  valueKey,
  valueKind,
  color,
  highlightPeriod = null,
  highlightStatus = 'gray',
  highlightDescription = null,
  highlightPoint = null,
}) {
  const values = points
    .map((point) => point[valueKey])
    .filter((value) => typeof value === 'number' && Number.isFinite(value));
  const maxObservedValue = values.length ? Math.max(...values) : 0;
  const step = getNiceStep(maxObservedValue);
  const scaleMax = step * GRID_INTERVALS;
  const coordinates = getPointCoordinates(points, valueKey, scaleMax);
  const segments = splitLineSegments(coordinates);
  const dateTicks = getDateTicks(points);
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const intervalWidth = points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;
  const highlightStartIndex = highlightPeriod
    ? points.findIndex(({ date }) => date >= highlightPeriod.from && date <= highlightPeriod.to)
    : -1;
  const highlightEndIndex = highlightPeriod
    ? points.findLastIndex(({ date }) => date >= highlightPeriod.from && date <= highlightPeriod.to)
    : -1;
  const highlightBounds = highlightStartIndex < 0 || highlightEndIndex < 0
    ? null
    : {
        x: Math.max(
          PADDING.left,
          PADDING.left + highlightStartIndex * intervalWidth - intervalWidth / 2,
        ),
        right: Math.min(
          WIDTH - PADDING.right,
          PADDING.left + highlightEndIndex * intervalWidth + intervalWidth / 2,
        ),
      };
  const highlightedPoint = highlightPoint
    ? coordinates.find((point) => point?.date === highlightPoint.date) ?? null
    : null;
  const formatValue =
    valueKind === 'percent'
      ? (value) => formatPercent(value, 1)
      : (value) => `${formatNumber(value)} ms`;

  return (
    <article className="chart-card">
      <header className="chart-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <span className="chart-legend">
          <span className="legend-line" style={{ '--legend-color': color }} aria-hidden="true" />
          {legend}
        </span>
      </header>

      <figure className="chart-figure">
        {values.length === 0 ? (
          <p className="chart-empty" role="status">No observations are available for this view.</p>
        ) : null}
        <svg
          className="line-chart"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          aria-label={`${title}. ${description}${highlightDescription ? ` ${highlightDescription}` : ''}`}
        >
          <title>{title}</title>
          <desc>
            {values.length} observed values across {points.length} dataset dates. Missing values are shown as gaps.
            {highlightDescription ? ` ${highlightDescription}` : ''}
          </desc>
          {highlightBounds ? (
            <rect
              className="chart-highlight"
              data-status={highlightStatus}
              x={highlightBounds.x}
              y={PADDING.top}
              width={highlightBounds.right - highlightBounds.x}
              height={plotHeight}
              aria-hidden="true"
            />
          ) : null}
          {Array.from({ length: GRID_INTERVALS + 1 }, (_, index) => {
            const value = step * index;
            const y = PADDING.top + plotHeight * (1 - value / scaleMax);

            return (
              <g key={index} className="chart-grid-row">
                <line x1={PADDING.left} x2={WIDTH - PADDING.right} y1={y} y2={y} />
                <text x={PADDING.left - 9} y={y + 3} textAnchor="end">
                  {valueKind === 'percent' ? formatPercent(value, 1) : formatNumber(value)}
                </text>
              </g>
            );
          })}
          <line
            className="chart-axis"
            x1={PADDING.left}
            x2={WIDTH - PADDING.right}
            y1={HEIGHT - PADDING.bottom}
            y2={HEIGHT - PADDING.bottom}
          />
          {dateTicks.map(({ date, index }) => {
            const x =
              PADDING.left +
              (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);

            return (
              <text
                key={date}
                className="chart-date-label"
                x={x}
                y={HEIGHT - 9}
                textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
              >
                {formatShortDate(date)}
              </text>
            );
          })}
          {segments.map((segment, index) => (
            <path
              key={index}
              className="chart-line"
              d={segment
                .map(({ x, y }, pointIndex) => `${pointIndex === 0 ? 'M' : 'L'}${x},${y}`)
                .join(' ')}
              style={{ '--chart-color': color }}
            />
          ))}
          {coordinates.map((point) =>
            point ? (
              <circle
                key={point.date}
                className="chart-point"
                tabIndex={0}
                role="img"
                aria-label={`${formatDate(point.date)}: ${formatValue(point.value)}`}
                focusable="true"
                cx={point.x}
                cy={point.y}
                r="2.2"
                style={{ '--chart-color': color }}
              >
                <title>{`${formatDate(point.date)}: ${formatValue(point.value)}`}</title>
              </circle>
            ) : null,
          )}
          {highlightedPoint ? (
            <g className="chart-maximum-annotation" aria-hidden="true">
              <circle cx={highlightedPoint.x} cy={highlightedPoint.y} r="4" />
              <text
                x={highlightedPoint.x > WIDTH / 2 ? highlightedPoint.x - 8 : highlightedPoint.x + 8}
                y={Math.max(PADDING.top + 10, highlightedPoint.y - 10)}
                textAnchor={highlightedPoint.x > WIDTH / 2 ? 'end' : 'start'}
              >
                {formatValue(highlightedPoint.value)}
              </text>
            </g>
          ) : null}
        </svg>
        <figcaption className="visually-hidden">
          Data table for {title}.
          <table>
            <thead><tr><th>Date</th><th>{legend}</th></tr></thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date}>
                  <th scope="row">{formatDate(point.date)}</th>
                  <td>{point[valueKey] == null ? 'Unavailable' : formatValue(point[valueKey])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </figcaption>
      </figure>
    </article>
  );
}
