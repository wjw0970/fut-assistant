# FC 27 local database and synchronization plan

> Historical pilot notes. A clean checkout uses synthetic examples. Local datasets and provider responses are excluded.

## Evidence and scope

On 18 December 2026 the [DataFluxor FUT Data guide](https://datafluxor.com/fut-data) and [OpenAPI schema](https://datafluxor.com/openapi.json) documented GET /api/v1/fut/cards with limit (48 default, 100 maximum), offset (0–100000), details=1 for optional PlayStyles and detailed stats, and console as the default market. Filters include q, player_id, group, rarity_id, pos, league_id, nation_id, club_id, min_rating, max_rating, priced, price range and added_since (inclusive calendar date). Sort options include newest, price, rating and price change. The default omits unavailable and replaced cards. Price reads accept up to 500 EA IDs per call using /api/v1/fut/prices and platform=ps.

[Terms §§6–9](https://datafluxor.com/terms) allow use of results inside products subject to terms and preserve output rights to the extent they exist. They restrict resale and providing raw service access. No FUT-specific local cache expiration or explicit unlimited mirroring license was found. Use only a private working cache on loopback. Do not publish the database, expose a proxy or assume permission for redistribution. Confirm retention and upstream rights for any wider use. Provider history windows describe their service, not a client retention policy.

## Observations

Six successful requests comprised a default first page, three filtered name lookups, one date overlap and a one-record inclusive count. The added_since=2026-12-17 result revisited three cards. The inclusive page was used for metadata only. The local catalog has 110 distinct provider IDs. All 110 had summary stats, 108 had detailed attributes, 96 had nonempty PlayStyles and 101 had dated listed console quotes. No claims of complete coverage follow from this sample.

## Proposal pending approval

| Scope | Reported versions | Fresh pages at 100 | Estimated balance after fresh scan |
| --- | ---: | ---: | ---: |
| Default available catalog | 21,883 | 219 | 774 |
| Including unavailable and replaced | 23,498 | 235 | 758 |

These scopes are alternatives. Estimates start at approximately 993 requests, derived from 999 less six local attempts. No account balance request was made. External usage, errors and differences in billing can change the balance.

1. Prefer a fresh default scan capped at 219 additional requests. Reusing the first page would cost 218 more at an unchanged count. A fresh first page reduces drift. The count comes from that same page. Stop if the cap is reached, including on growth, without automatically extending the budget.
2. After approval only, enable a separate budget and sequential runner for the existing page step. Use a fresh job namespace and cache cutoff, details=1, stable parameters and newest sort. Pace at least 2.1 s between starts, about eight minutes plus network and processing. Record each attempt before sending. Resume from the committed offset after interruption.
3. Compare unique IDs for this scan with returned totals. Offset pagination is not a snapshot. New insertions can shift boundaries. Report gaps, duplicates and count changes. Seek additional approval before any reconciliation requests beyond the ceiling. Never delete club or card records on absence alone.
4. Run a separate incremental job for recent additions with a one-day overlap. It cannot capture every edit, removal or existing price change. Periodic reconciliation requires its own budget.
5. Prefer PS5 quotes from browse. Later refresh only favorites or owned tradeable items with known EA IDs in batches of up to 500. A price pass over 21,883 distinct usable IDs would cost 44 additional calls if every ID were available. Missing EA IDs are skipped. This price-only endpoint was researched, not executed or scheduled.

## Current controls

The phase cap is ten attempts, including failures. Only six have been used. No full runner is enabled. The database contains the ledger, so retain it across restarts. Removing it also removes budget history. Only run one sync process. The sample command fetches at most one general page and one page per target name, skipping completed samples. Incremental advances one page per invocation and resumes pending windows first. A completed UTC day is reused. Cached pages are keyed by sorted request parameters. A fresh daily window ignores earlier cached responses. Do not treat the cached prices as live.
