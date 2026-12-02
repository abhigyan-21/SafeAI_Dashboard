# ServicePulse Implementation Plan

> **For agentic workers:** Use the approved project workflow and work on one phase at a time. Do not begin implementation until the user approves this plan. Use test-first development for data cleaning and analytics.

**Goal:** Build a lightweight operations dashboard that lets an operations lead inspect service performance and identify issues from the supplied usage data.

**Architecture:** Keep deterministic data cleaning in `cleanData.js` and calculations/filtering in `analytics.js`, both independent of Express and React. Express exposes one filtered JSON endpoint; React consumes it and renders the finalized Google Stitch design. Do not begin frontend implementation until that design is provided and finalized.

**Tech Stack:** JavaScript, Node.js, Express, React, Vite, and Node.js built-in `node:test`. Use `concurrently` only to make the single development command start Vite and Express together.

**Spec:** `AGENTS.md`, `docs/data-quality.md`, and the approved implementation requirements in the project conversation.

## Global Constraints

- Preserve the original `service-usage.json` unchanged.
- Exclude one exact duplicate copy; quarantine, do not merge or relabel, the ambiguous `Payments-API` record dated 2026-10-19.
- Retain null latency values and exclude them only from latency calculations; do not impute the missing web-gateway observation.
- Retain negative cost and flag its semantics as unconfirmed; preserve observed search degradation and reports latency as operational observations.
- Keep cleaning and analytics independent of API and UI modules.
- Use one API endpoint, no database, no authentication, and no unapproved UI design.
- Build core functionality before optional date filtering and degradation insights.
- All filters must apply consistently to records and relevant metrics.
- Return error rate as a percentage from 0 to 100 in a field named `errorRatePercent`; never return a decimal ratio under that name.
- Document and use one command, `npm run dev`, to run the app.

## Review Focus

- A duplicate record must not inflate sums: test that one exact duplicate copy is excluded.
- A case-different conflicting service record must not be accidentally normalized into the canonical service: test quarantine by its approved date and spelling.
- Null p95 and an absent service-day must not turn into numeric zero or synthetic records: test both behaviors.
- Error rate must be request-weighted and expressed in percent: test with unequal request counts and verify the exact unit.
- Degradation comparisons can have incomplete daily coverage or no usable requests: test explicit coverage and insufficient-data states.

## Minimal File Structure

```text
server/
  cleanData.js       Approved deterministic record exclusions and quality counts
  analytics.js       Filtering, metrics, and (stretch) seven-day comparisons
  index.js           Express endpoint and development static support
src/
  main.jsx           React entry point
  App.jsx            API-backed dashboard and filter state
  api.js             Fetch `/api/usage` and expose errors to the UI
  styles.css         Finalized Stitch styling only
tests/
  cleanData.test.js  Cleaning policy tests
  analytics.test.js  Metric, filtering, and (stretch) comparison tests
service-usage.json  Unmodified source dataset
README.md            Setup, command, decisions, data handling, limits, improvement
```

## API Contract

`GET /api/usage` accepts optional `service` and `days` query parameters. `days` supports `30`, `14`, or `7`, defaults to `30`, and selects an inclusive rolling calendar range ending on the latest date in the dataset. If the dataset contains fewer dates than the selected preset, the effective range is clamped to the available dataset dates. Return HTTP 400 for an unknown service, unsupported or malformed `days` value, or any unsupported query parameter. The endpoint returns the effective `period`, `datasetPeriod`, and `selectedDays`; data quality and degradation insights remain dataset-wide.

The JSON response contains:

- `period`: effective `from` and `to` dates.
- `filters`: selected service and date bounds.
- `services`: the eight canonical service names.
- `metrics`: `requestCount`, `errorRatePercent`, and `worstP95` (`valueMs`, `service`, `date`). `worstP95` is the maximum observed daily p95 among non-null values, not an aggregate percentile.
- `quality`: source count (241), usable count (239), one redundant duplicate copy excluded, one quarantined record, two missing latency values, one known missing observation, and the negative-cost flag.
- `records`: only usable records matching the active filters; null p95 remains null and negative cost remains present.
- `insights` (stretch): per-service seven-day comparison results, coverage, and explicit status.

Recompute metrics from the filtered records. Keep quality counts clearly labeled as dataset-wide unless a count is explicitly filter-scoped. A service filter recalculates all metrics and filters records consistently.

## Implementation Tasks

### Task 1: Minimal project setup

**Files:** `package.json`, `.gitignore`, `server/index.js` (minimal API bootstrap), Vite config and React entry files as needed.

- [ ] Add only Express, React, ReactDOM, Vite, and the small `concurrently` development dependency; configure `npm run dev` to launch Vite and Express with Vite proxying `/api` to Express.
- [ ] Add `npm test` using `node --test` and confirm the empty test command runs without another framework.
- [ ] Preserve `service-usage.json`; do not add UI scaffolding beyond the minimal entry required for Vite.

### Task 2: Cleaning and core analytics

**Files:** `server/cleanData.js`, `server/analytics.js`, `tests/cleanData.test.js`, `tests/analytics.test.js`.

- [ ] First write tests that expect 241 source records to yield 239 usable records, eight canonical services, one exact duplicate copy excluded, one ambiguous record quarantined, two retained null p95 values, and no imputed web-gateway record.
- [ ] Implement `cleanData(records) -> { records, quality }`; retain the original in-memory input, remove one identical duplicate, and quarantine only the approved `Payments-API` 2026-10-19 row.
- [ ] First write analytics tests for summed requests, request-weighted error rate as percent, worst observed p95 with service/date, null p95 handling, empty results, and consistent service filtering.
- [ ] Implement pure `filterRecords(records, filters)` and `calculateMetrics(records)` functions in `analytics.js`; in the core phase, filter by service. Use `errorRatePercent = 100 * sum(errors) / sum(requests)` and return an explicit unavailable/null metric when the denominator or candidate observations are absent.
- [ ] Run `npm test`; all cleaning and core analytics tests must pass before API work.

### Task 3: Single API endpoint and core UI

**Files:** `server/index.js`, `src/main.jsx`, `src/App.jsx`, `src/api.js`, `src/styles.css`.

- [ ] Implement `GET /api/usage` with the contract above for the core service filter; add date query handling in Task 4. Return records, metrics, services, period, and quality metadata.
- [ ] Verify API response status and JSON for default and service-filtered requests, invalid query values, and empty filter matches.
- [ ] Obtain and finalize the Google Stitch design before implementing the dashboard composition or styling. Until then, do not create a substitute dashboard UI.
- [ ] After design finalization, implement the Stitch layout using API data, a service dropdown, and loading, error, and empty states. Keep filter state in one React state object; date range state and query parameters are added in Task 4.
- [ ] Verify changing service updates displayed records and all three metrics together.

### Task 4: Date range filter (stretch; only after core works)

**Files:** `server/analytics.js`, `server/index.js`, `src/App.jsx`, `src/api.js`, `tests/analytics.test.js`.

- [ ] Add the `days=30|14|7` presets, defaulting to 30 days and anchoring each inclusive range to the latest dataset date; clamp the effective range to available dates when needed.
- [ ] Add date-filter tests for preset boundaries, the default, dataset-date anchoring, and invalid or unsupported values.
- [ ] Test that date and service filters combine and that every returned record and core metric uses the same intersection.
- [ ] Add date controls to the finalized Stitch UI only if the design can accommodate them without disrupting its approved layout; otherwise report the stretch item as deferred.

### Task 5: Degradation comparisons (stretch; after date range)

**Files:** `server/analytics.js`, `server/index.js`, `tests/analytics.test.js`, `src/App.jsx`.

- [ ] Anchor comparison windows to the latest date present in the dataset, never the system clock: latest seven calendar days inclusive, and the immediately preceding seven calendar days.
- [ ] For each in-scope service and window, calculate weighted error rate as `100 * sum(errors) / sum(requests)`; report both rates, percentage-point change, and observed-day coverage out of seven.
- [ ] Apply the selected service filter. Keep the comparison anchored to the dataset latest date; if an active date range does not include the complete 14-day comparison span, return an explicit unavailable status explaining why rather than silently ignoring the date filter.
- [ ] Mark any service comparison with fewer than seven observations in either window as incomplete coverage while still showing its observed counts and calculated rates when denominators are valid. If either window has no usable requests, return an insufficient-data status and no numeric change.
- [ ] Describe increases, decreases, or no change neutrally, ordered by percentage-point change. Do not introduce alert thresholds, SLAs, or claims that a statistical change is an incident.
- [ ] Test dataset-date anchoring, weighted calculation, service filtering, incomplete coverage (including quarantined/missing days), insufficient data, and date-range unavailability.
- [ ] Add the insight panel only if it fits the finalized Stitch design and core work is complete.

### Task 6: README and final verification

**Files:** `README.md`, and any small fixes to the above files.

- [ ] Document setup and the single `npm run dev` command, the metric formulas and percentage unit, approved cleaning decisions, the quarantined-record aggregate undercount risk, limitations, and one future improvement.
- [ ] Run `npm test`, start the app with the documented command, and verify the API plus actual dashboard filtering and states before claiming completion.

## Sequence and Effort

| Phase | Deliverable | Estimate |
|---|---|---:|
| 1 | Minimal package/Vite/Express setup and one run command | 8 min |
| 2 | Pure cleaning and core analytics with built-in tests | 15 min |
| 3 | Single API endpoint and response verification | 10 min |
| 4 | Finalize Stitch design, then implement API-backed dashboard and states | 12–15 min, dependent on design availability |
| 5 | Date range stretch | 10–15 min |
| 6 | Degradation comparison stretch | 15–20 min |
| 7 | README and end-to-end verification | 6–8 min |

Core work is approximately 51–56 minutes before any Stitch-design wait. Both stretch features add approximately 25–35 minutes and are explicitly deferred if the core or design integration risks the assignment's one-hour target.

## Trade-offs and Plan Risks

- React/Vite plus Express meets the requested stack and lets the API serve real data, but adds setup and a concurrent development process; a plain Node page would be smaller but is less aligned with the planned Stitch/React frontend.
- The maximum daily p95 is useful for locating a bad service-day but is not a period-wide percentile; label it precisely.
- Excluding the ambiguous payment row can understate traffic, errors, and cost; surface that caveat in quality metadata and README.
- A partial seven-day window can make rates less comparable. Show coverage and avoid threshold-based incident claims; no SLA thresholds are supplied.
- The Stitch design has not yet been provided. Frontend implementation is gated on receiving and finalizing it; no temporary UI is in scope.
