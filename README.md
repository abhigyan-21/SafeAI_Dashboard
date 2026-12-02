# ServicePulse

## Overview

ServicePulse is a lightweight operations dashboard for an operations lead reviewing service performance. It turns the supplied daily usage records into a small set of request, error-rate, and latency views so changes and missing coverage can be spotted quickly.

## Getting Started

Node.js 22 LTS is recommended. The project was verified with Node.js 22.15.0 and npm 10.9.2. The locked dependencies support Node.js 18, 20, and 22 or newer. From the project root:

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>. The single development command starts the Express API and Vite frontend; Vite forwards `/api` requests to the API.

### Production / Render

For one Render Node.js web service, use `npm ci && npm run build` as the build command and `npm start` as the start command. Express serves the compiled frontend and API from the same origin, listening on `process.env.PORT` (with local port `3001` as fallback).

Run the automated tests with:

```sh
npm test
```

Clean-copy verification completed successfully: `npm ci`, all 33 tests, and `npm run build` passed. The frontend, health and usage API endpoints, and combined service/date filtering were also verified.

## Features

- Three operational metrics: total requests, request-weighted error rate, and the worst observed daily p95 latency.
- Service selection from the sidebar or service table, with **Overview** returning to all services.
- 30-, 14-, and 7-day date presets ending on the dataset’s latest date. The service and date filters work together.
- Daily error-rate and maximum p95 charts with exact point values, keyboard focus, an accessible data table, and gaps for unavailable observations.
- A service performance table and a seven-day error-rate comparison insight. Trend indicators describe observed changes; they do not assert outages or SLA breaches.
- An expandable, dataset-wide data-quality panel, plus loading, error, and empty states.
- A responsive dark interface using locally hosted Geist Sans and Geist Mono font files. Their SIL Open Font License notice is in [`public/fonts/OFL.txt`](public/fonts/OFL.txt).

## Architecture

The app uses JavaScript, Node.js, Express, React, and Vite. Express loads `service-usage.json` once at startup. [`server/cleanData.js`](server/cleanData.js) applies the approved record handling and returns quality metadata. [`server/analytics.js`](server/analytics.js) contains the filtering and calculations, independently of the API and UI. [`server/index.js`](server/index.js) exposes `GET /api/usage` and `GET /api/health`.

The frontend fetches data in [`src/api.js`](src/api.js). [`src/App.jsx`](src/App.jsx) owns service and date selection, and focused components render metrics, charts, service summaries, insights, and quality details. Calculations stay on the backend; plain CSS and hand-built SVG charts avoid additional UI and charting dependencies. The dataset is static and small, so a database would add persistence and maintenance machinery the assignment does not need.

## Metric Definitions

- **Total requests:** sum of `requests` for usable records matching the current service and date filters.
- **Weighted error rate:** `100 × sum(errors) / sum(requests)`, shown as a percentage. If the selected records have zero requests, the rate is unavailable.
- **Worst observed daily p95:** the largest non-null `p95_ms` value among filtered records, reported with its service and date. This is an observed daily value, not a percentile recalculated across the whole period.
- **Seven-day error-rate comparison:** for each service, compare the request-weighted rate in the latest seven dataset calendar days with the preceding seven days. The windows are anchored to the latest dataset date and do not change with the selected date preset. The difference is in percentage points (`recent rate − previous rate`). Both windows need complete daily coverage and defined rates. Application-defined colors are green for no increase, orange for an increase below 0.5 percentage points, red for an increase of at least 0.5 percentage points, and gray when data is insufficient. These are trend labels, not SLA thresholds or service health guarantees.

## Data Quality

The source contains 241 records for eight canonical services across four regions, dated October 1–30, 2026. Operational calculations use 239 records after excluding one redundant exact duplicate and quarantining one ambiguous `Payments-API` row. That row remains in the source and is not merged or relabeled; its exclusion may understate aggregate traffic, errors, and cost.

Two null latency values are retained and omitted only from latency calculations. The missing web-gateway observation remains missing and is not imputed. A negative cost is retained and flagged as a possible billing adjustment with unconfirmed semantics. Search degradation and high reports latency remain operational observations, not data-quality defects. The source does not establish whether an absent service-day means zero activity or incomplete reporting. See the [data-quality audit](docs/data-quality.md) for evidence and details.

## Engineering Decisions

- Cleaning is separate from analytics so approved record exclusions do not become hidden inside metric formulas.
- The ambiguous row is quarantined because its service identity conflicts with a canonical Payments record for the same date and region. No evidence supports merging or relabeling it.
- Trend comparisons stay anchored to the dataset’s latest date while dashboard metrics follow the selected preset. This keeps the comparison consistent as users change the view; the insight shows its actual comparison dates and coverage.
- Service search is omitted: eight services are easy to choose from in the sidebar or table, so another search control would add little value.
- There is no database or authentication layer: this is a read-only dashboard over a static assignment dataset, with no user accounts or changing records to persist.

## Testing

Tests use Node’s built-in `node:test` runner. They cover duplicate removal, ambiguous-record quarantine, retained null and missing data, negative cost, input immutability, weighted calculations, unavailable metrics, date boundaries and combined filters, trend windows and coverage, API validation, and real-dataset record/service counts. API tests exercise the Express HTTP responses.

## Known Limitations

- A missing service-day may indicate zero activity or a reporting gap; the dataset does not say which.
- The retained negative cost may be a billing adjustment, but that interpretation is unconfirmed.
- Quarantining the ambiguous record may understate aggregate traffic, errors, and cost.
- Trend colors use an application-defined 0.5 percentage-point increase threshold. They do not confirm an incident or SLA breach, and comparisons are unavailable when either window lacks complete coverage or a defined rate.
- Search degradation and high reports latency have not been independently validated against telemetry or incident records.
- Data is loaded at API startup, so source updates require restarting the server.

## What I Would Change

For a future dataset version, I would add a small startup validation report for schema changes and per-service coverage. It would make new fields and missing service-days visible before they affect dashboard interpretation, without imputing values or adding a database.
