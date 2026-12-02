# Project: ServicePulse

## Objective

Build a lightweight operations dashboard for the SAFE AI hiring assignment. Help an operations lead understand service performance and identify issues within ten minutes.

## Engineering Standards

- Use the clean-code-engineering and data-quality-engineering skills where relevant.
- Follow KISS, YAGNI, DRY, and separation of concerns.
- Prioritize correctness, readability, and maintainability.
- Avoid unnecessary abstractions, dependencies, and architectural layers.
- Every significant technical decision must have a practical justification.
- Prefer simple, explicit logic over clever implementations.

## Data Handling

- Preserve the original service-usage.json dataset.
- Inspect actual data before defining processing rules.
- Never fabricate missing values or silently resolve ambiguous records.
- Document data quality issues, cleaning decisions, and their impact.
- Use mathematically correct metric calculations.
- Keep data processing independent of API and UI code.

## Frontend

- The UI design will be provided separately through Google Stitch.
- Do not generate or redesign the UI without approval.
- Use real API data instead of hardcoded demonstration values.
- Maintain consistent filtering across relevant dashboard elements.
- Include appropriate loading, error, and empty states.

## Development Workflow

- Work on one approved phase at a time.
- Present a concise plan before implementation.
- Explain significant decisions and trade-offs.
- Ask before resolving ambiguous requirements or data semantics.
- Do not introduce unrelated changes.
- Use relevant Superpowers skills for planning, testing, debugging, and verification.
- Use senior-code-review for independent implementation reviews.

## Verification

- Test critical data handling and business logic.
- Verify actual application behaviour before claiming completion.
- Report changes, reasons, verification results, and remaining limitations.

## Submission Requirements

- Small API and functional dashboard.
- Two or three actionable metrics.
- Service filter.
- One documented command to run the application.
- Meaningful automated tests.
- Clear README covering setup, decisions, data handling, limitations, and one future improvement.
- Public Git repository without secrets or employer code.
- Core requirements take priority over optional features.

## Scope Control

The assignment targets approximately one hour of implementation. Avoid overengineering. Do not introduce databases, authentication, or unnecessary infrastructure.
