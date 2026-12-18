# FUT Assistant — Technical handover

> Historical pilot notes. A clean checkout uses synthetic examples. Local datasets and provider responses are excluded.

**18 December 2026 · Phase 4 pilot complete · Full catalog pending approval**

Local FC 27 card search works with a real sample. **The SQLite catalog and its console prices are separate from My Club and the SBC solver.** A user can search real cards, but solving still requires the demo inventory or a separately imported catalog and ownership list.

## Verified locally

| Area | Findings |
|---|---|
| Architecture | Single-user loopback app. React 18.3, TypeScript 5.7 and esbuild, served by Node 21.3 and Express 4.22. Python 3.12 reads SQLite and coordinates synchronization. A Node subprocess handles provider access. Club data persists in separate JSON files. |
| Card search | Accent-insensitive local search, 24 results per page, console quotes first, source and timestamps displayed. Startup and search require no provider requests. |
| Database | SQLite integrity check passed. 110 unique provider card versions, one missing EA item ID. All 110 have summary attributes, 108 have detailed stats, 96 have nonempty PlayStyles and 101 have dated console quotes. Prices are historical observations. |
| Inventory | Separate demo and CSV catalogs. Catalog imports support up to 30,000 IDs, user prices and optional final Item Scores. Ownership CSV uses `id,locked`. Merges preserve locks and reject duplicate or unknown IDs as a batch. One ownership flag per ID, no duplicate quantities or EA account sync. |
| Synchronization | Cached pages, ID-based updates, transactional checkpoints, a 2.1-second request interval and a ten-attempt phase cap. Date-based updates capture recent additions but can miss edits, removals and price changes. |
| Tests | Fresh offline build and **14/14 tests passed** across Python (4) and Node (10). Coverage includes rollback, resume, rate limits, CSV and HTTP persistence, solver checks and jsdom interaction. Hosted CI, visual browser checks and full-scale performance remain unverified. |

## Provider evidence and estimates

The local ledger records six successful Phase 4 requests. Earlier project logs document one successful validation. **Approximately 993 free requests remain** assuming 1,000 initial requests and no other usage. The provider balance was not queried. This review consumed zero live requests.

Cached responses reported 21,883 available versions and 23,498 including replaced or unavailable items. Local coverage is about 0.5% of the default count. At 100 per page, a fresh scan would cost an estimated 219 or 235 requests respectively. Counts may change during offset pagination. No full scan has started.

## Solver and game-rule accuracy

The JavaScript solver minimizes supplied prices over unlocked owned cards. It supports a simple mean for 1–11 cards, an 11-card traditional estimate and additive Streamlined Item Scores. It relies on supplied final scores and does not derive bonuses. Resource limits can stop large searches.

**Chemistry is unimplemented.** Formation, position, distinct-player and challenge eligibility constraints are unchecked. Traditional rating adds above-mean deviations, rounds the adjusted total, then divides by 11 and floors. Exhaustive small-fixture tests verify optimization under that model. EA rounding remains unverified. Nine 84s, an 86 and an 88 yield 85 under this model versus 84 without intermediate rounding. Recommendations require in-game checks.

## Release risks and recommended Phase 5

1. **Establish a reproducible baseline.** The initial review preceded the first commit. Review and commit source, tests and documentation while excluding secrets and local data. A clean checkout otherwise lacks the live sample. Verify hosted CI.
2. **Connect inventory to real cards.** Map provider, EA and CSV identifiers explicitly. Test ambiguous versions, missing IDs, duplicate ownership, locks and stale or missing console prices before using quotes in optimization.
3. **Gate expansion.** Confirm bulk retention rights and obtain approval for a capped 219-request default scan. Implement the full runner, reconcile unique IDs and benchmark the current per-search Python process and substring scan. Budget price refreshes separately.
4. **Validate game rules.** Collect edition-specific rounding and chemistry fixtures before claiming challenge compliance.

Evidence is available in [SYNC.md](SYNC.md), [RESEARCH.md](RESEARCH.md), [PROGRESS.md](PROGRESS.md), [storage code](api/store.py), [solver code](api/core.js) and [tests](tests/).
