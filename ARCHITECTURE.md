# Local architecture

## Phase 4 SQLite search

GET /api/cards?q=...&offset=0 returns 24 local results sorted by rating and provider ID, matching count, stored count, last import, default remote count and estimated budget. Express invokes a short-lived Python standard-library SQLite reader in read-only mode. Accent-folded search terms are precomputed. A substring scan is sufficient at sample size. Benchmark the full catalog before adding indexes or a persistent worker. Without a populated DB, the prior snapshot or synthetic samples are available.

api/store.py owns the separate data/club.json.sqlite file. Requests are reserved in an immediate transaction, including failed attempts. One fixed-host Node subprocess handles the outbound request with redirects disabled. HTTP 429 triggers a persistent cooldown with no automatic retry. Pages are cached before normalization so a failed import can replay locally. Cards and job offsets commit together. Newer provider card_id observations win, EA IDs remain optional. The synthetic fallback uses local IDs. Neither ID namespace implies membership of any club.

The web server cannot start a sync. No API keys are stored in SQLite. See [sync plan](SYNC.md) for limits and operating assumptions.

## Phase 5

api/challenge_source.py reads the private SQLite list snapshot and exact provider IDs. Express invokes it locally. GET /api/challenges combines provider groups, manual definitions and a fictional fixture. POST /api/challenges/manual and /links under the same prefix store separate .manual and .links files next to club.json. POST /api/challenges/solve resolves the current group and inventory server-side. The planner returns a provisional single-segment result with cost, exclusions and warnings. See [challenge semantics](CHALLENGES.md).

## Phase 6

The group route uses the same local imported club and copy links as the single planner. api/group.js runs synchronous bounded branch-and-bound over four squads. api/chemistry.js evaluates eligible assignments. POST /api/challenges/copies merges reviewed copy CSV metadata before adding ownership. No provider calls are made by either route. See [model and limits](PHASE6.md).

## Phase 7

GET /api/challenges/template.csv exposes the reviewed header. POST /api/challenges/batch validates CSV through api/batch.js and the shared catalog parser, previews counts and revalidates on commit=true. The three local files are written synchronously in catalog, link, ownership order. Use one writer at a time. POST /api/challenges/validate takes groupId, id, reviewed=true and slots keyed by segment ID. It selects one current segment for the bounded group engine, checks expiry and uses owned stock only. Basic drafts remain separate. Browser comparisons are transient. api/recognize.swift is an optional offline tool independent of Node startup. See [Phase 7](PHASE7.md).

### Local reconciliation boundary

The application accepts authorized inventory-only files on loopback. No browser bridge or EA session access exists. A future extension needs documented EA authorization and a supported credential-free source. The existing same-origin restriction remains in force. See [acquisition evidence](PHASE7.md).

Preview returns a revision derived from the exact input, catalog, ownership and links. Apply must echo it and pass validation again. A single server owns the files. The revision detects stale previews within this process and provides no cross-process locking or crash rollback.

Physical copy ID drives reconciliation. Version ID groups quantities. Omission reports a possible departure but never proves consumption. Only an explicit matching removed row retires a copy. The link remains reserved and the last retirement archives any version lock for reacquisition. Legacy link routes cannot modify reviewed versions. Only explicitly eligible copies can be used in owned drafts. Expansion precedes filtering so an excluded link cannot create an implicit replacement. Old unclassified links require review. New concept rows do not add stock. Eligibility is supplied by the file and must be checked independently of challenge-specific rules.
