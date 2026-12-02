# Service usage data quality

## Audit summary

`service-usage.json` contains 241 records covering 2026-10-01 through 2026-10-30. Each record has `date`, `service`, `region`, `requests`, `errors`, `p95_ms`, and `cost_usd`. The dataset has eight canonical services and four regions. The expected daily service-region coverage is 240 records (eight service-region pairs over 30 days).

The data includes one exact duplicate, one ambiguous differently-cased Payments-API record, two null latency values, one missing web-gateway observation, and one negative cost. No invalid dates, negative request/error counts, or records with errors greater than requests were found.

## Approved handling

| Finding | Evidence | Handling and reason |
|---|---|---|
| Exact duplicate | The `payments-api` record for `ap-south-1` on 2026-10-12 occurs twice with identical values. | Exclude one redundant copy from operational calculations to avoid double-counting. Keep the original dataset unchanged. |
| Ambiguous service record | On 2026-10-19, `Payments-API` reports 588,035 requests, 737 errors, 46 ms p95, and $147.03; the same date and region also have a `payments-api` record with different values. | Quarantine the `Payments-API` row from operational calculations. Preserve it in the source and do not merge or relabel it because its identity and relationship to the other row are unresolved. **This exclusion may understate aggregate traffic, errors, and cost.** |
| Missing latency | `p95_ms` is null for `media-resize` on 2026-10-05 and `auth-api` on 2026-10-15. | Retain both nulls and exclude those values only from latency calculations. Do not treat null as zero. |
| Missing observation | No `web-gateway` / `ap-south-1` row exists for 2026-10-19. | Preserve as missing; do not impute zero or another value. Metrics for that service/date have incomplete coverage. |
| Negative cost | `search` / `ap-southeast-1` on 2026-10-09 has `cost_usd: -130.28`. | Retain and flag as a possible billing adjustment. Its semantics are unconfirmed, so do not change its sign or exclude it by assumption. |
| Search degradation | From 2026-10-23 through 2026-10-30, search errors rise from 2,994 to 9,911 and p95 latency rises from 598 to 1,389 ms. | Preserve as operational observations, not data quality defects. |
| High reports latency | `reports` / `eu-west-1` has p95 latency around 900–1,032 ms on many dates, including 1,020 ms on 2026-10-01 and 1,022 ms on 2026-10-30. | Preserve as an operational observation; no supplied threshold establishes these values as invalid. |

## Expected operational input

- 241 original records remain in `service-usage.json`.
- 239 records are usable for operational calculations after excluding one redundant duplicate and quarantining one ambiguous record.
- Eight canonical services remain represented.
- Two null latency values remain present and are omitted only from latency calculations.
- The missing web-gateway date remains missing.
- The negative cost remains included and flagged; whether it represents a billing adjustment is unconfirmed.

## Limitations

The source does not define whether a missing service-day record means zero activity or a reporting gap, nor does it explain negative cost semantics. The quarantined Payments-API record's true identity is unknown; excluding it may understate aggregate traffic, errors, and cost. Search degradation and reports latency are observations from this dataset and have not been independently validated against service telemetry or incident records.
