# Phase 6 · Four-squad planning

[Phase 7 · Reviewed club import and single-challenge validation](PHASE7.md) is in progress. Real game results are pending. Automatic EA sync is blocked pending authorization. Imported owned drafts now require an explicit physical copy marked eligible. Older files without eligibility need review.


Open **Challenges**, select a four-part group and use **Solve All Challenges**. The planner uses FC 27 imported inventory. The fictional practice group has a separate 44-item training pool for this action. Individual drafts still use the Phase 5 planner and do not reserve items.

## Inventory workflow

1. In **FC 27 · Imported**, load an authorized catalog with stable local IDs. The existing catalog formats remain supported. For chemistry and alternate positions, this full header and fictional example are supported.

```csv
id,name,position,league,rating,price,itemScore,source,club,nation,rarity,quality,alternates,chemType,identity
1,Kai Vale,CM,Atlantic,80,550,,Demo,West,North,Base,Gold,CAM|CDM,standard,person-1
2,Leo Hart,ST,Pacific,78,650,,Demo,East,South,Base,Gold,,standard,person-2
```

2. Under **Challenges → Import inventory or challenges**, upload a reviewed UTF-8 copy CSV. This merges ownership and physical copies in one action. Here the first card has two copies.

```csv
id,copy,tradeable,locked,eligibility
1,item-a,false,false,eligible
1,item-b,true,false,eligible
2,item-c,false,true,eligible
```

Stable copy IDs are unique across the club. Reusing an ID updates that copy. Missing rows never remove stock. The first explicit link replaces the implicit copy, so include every physical copy of each changed card. Card-level and copy-level locks take precedence. To retire spent copies, merge them as locked. Locks are sticky on import. Back up the local data directory before changes. CSV rows are validated before writes. Link metadata and ownership are separate atomic file writes, not a single crash-safe transaction. The current ceiling is 30,000 linked copies and 128 KiB per JSON request. Existing local catalogs, ownership CSV and [JSON links](CHALLENGES.md) still work. Links accept alternates as a position array and chemType as a string.

3. Use one identity per footballer across versions. Without it the planner compares accent-folded names. Use consistent club, league, nation and rarity labels. Catalog prices are user estimates in coins. The solver never substitutes an unknown price with zero. Leave purchases disabled for owned-only planning. Enabling purchases permits a new purchase of an unlocked, unowned listed card for each squad where selected. Each purchase is charged separately. The model does not assume additional copies of owned cards can be bought.
4. Confirm slots against the game. Choose a template or enter ordered position codes. If the feed omits size the group solver requires 11 explicit slots per segment. For exceptions upload a reviewed manual group with size and a slots array on each segment. Manual slots take precedence. Templates are examples, not verified provider formations.

## Chemistry evidence

[EA's FC 27 launch notes](https://www.ea.com/sports/news/pitch-notes-fc27-launch-update) confirm full chemistry for in-position ICONs and Heroes. ICONs add one nation increment and one to every league. Heroes and Hall of FUT items add one to their own league and nation. Use chemType values standard, icon, hero or hall. Exact rarity labels Icon, Hero and Hall of FUT are fallback hints. Other items default to standard. No campaign-specific boost is inferred.

[FIFAUTeam](https://fifauteam.com/fc-27-chemistry/) and [FIFPlay](https://www.fifplay.com/fc-27-chemistry) agree on these thresholds. They are corroborated community values, pending independent in-game verification.

| Shared attribute | 1 point | 2 points | 3 points |
| --- | ---: | ---: | ---: |
| Club | 2 | 4 | 7 |
| League | 3 | 5 | 8 |
| Nation | 2 | 5 | 8 |

Count eligible starters including the player. Add points, cap each player at three and sum them. Out-of-position cards earn and contribute zero in the calculator. The planner restricts assignments to primary or listed alternate positions, so some valid cheaper out-of-position solutions may be missed. It assumes no manager, no extra club increment for special types and no automatic affiliation mapping. Supply consistent club labels. Chemistry totals without complete metadata may be understated. Chemistry-constrained squads exclude cards missing required links. The [traditional rating estimate](RESEARCH.md) remains provisional.

## Search contract

POST `/api/challenges/solve-all` accepts groupId, optional buy and slots keyed by segment ID. It rejects expired groups and unsupported rules. Search visits constrained segments and scarce slots first. It carries used physical IDs across segments and prevents repeated local IDs or people within each squad. Symmetric slots use combination order. Monotone count checks, nonnegative costs and an untradeable supply bound prune branches. The tie-break minimizes owned items with tradeable or unknown status. A search stops after 180,000 candidate checks or approximately 1,200 ms. Preprocessing and HTTP time are not hard real-time bounded. The UI reports solver time.

| Status | Meaning |
| --- | --- |
| optimal | The best cost and tie-break are proven for the imported pool and implemented model. |
| feasible | A complete modeled draft was found before the limit. A cheaper draft might exist. |
| incomplete | The limit stopped the search without a complete draft. |
| no-match | No complete assignment in the eligible modeled pool. |

All responses carry verified=false. Review requirements, prices, slots and identities before any manual action. No automatic purchases, submissions or inventory consumption occur.

## Authorized inventory options

[EA's access rules](https://help.ea.com/en/articles/ea-sports-fc/fc-rules/) and [Web and Companion guidance](https://help.ea.com/en/articles/ea-sports-fc/early-web-and-companion-app-start/) describe official clients. No supported third-party personal inventory endpoint or direct inventory CSV export was verified. [EA's account data download](https://help.ea.com/en/articles/ea-account/access-your-ea-account-data/) provides HTML, with no verified guarantee of complete FUT copies, version IDs, locks or tradeability. Do not upload an entire account archive.

Prefer a user-authorized export transformed locally into the two CSV formats. After initial setup, merge only changed items. Cropped user-provided screenshots could assist transcription, but overlapping pages, card variants, hidden IDs and ambiguous tradeability require review. Phase 7 adds optional local text transcription. No extension, session access, packet inspection or OCR service is used.
