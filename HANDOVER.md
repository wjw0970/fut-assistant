# Technical handover · Phase 6

**18 December 2026 · Four-squad solver implemented. Personal squad validation pending.**

The app now optimizes one four-part group over shared physical inventory. Owned items cost zero incremental coins. Optional imports supply estimated purchase prices. Locks, duplicate copies, tradeability, formation eligibility and requirement checks are modeled. The UI distinguishes optimal, feasible, incomplete and no-match outcomes. All are local model results.

## Evidence

- Production build and 27 local tests passed (6 Python and 21 Node). Coverage includes standard and special chemistry, alternate slots, locks, repeated purchases, copy persistence, bounded outcomes and a 44-item jsdom workflow.
- In a synthetic allocation test, assigning the flexible owned card to a later squad reduced estimated spending from 900 to 200 coins. The limited search returned feasible and the completed search proved 200 optimal in that model.
- A private offline replay used all 23 cached matchup requirements, fictional players and assumed 4-4-2 slots. It found a modeled zero-cost plan in 8 ms. Dedicated practice took 7 ms. A deliberately difficult 500-item synthetic case stopped at 1,201 ms without a draft. These are single local observations.
- No Phase 6 DataFluxor calls, live player downloads, EA account access, purchases or submissions. The previous balance estimate was about 991 requests, unconfirmed.

## What remains

There was no imported personal club available. The cached provider snapshot omitted formation slots. No real-world compliance or savings are established. EA confirms the FC 27 ICON and Hero changes. Standard thresholds are community corroborated. Rating rounding, special promotions, affiliations and in-game eligibility require further verification. The planner deliberately uses in-position players only. The bounded search can miss feasible or cheaper results.

Next, compare a reviewed local inventory and the four actual formations with in-game results. Prioritize copy reconciliation and difficult search cases before broader acquisition.

See [Phase 6 evidence, inventory format and limits](PHASE6.md), [architecture](ARCHITECTURE.md) and [test suite](tests/).
