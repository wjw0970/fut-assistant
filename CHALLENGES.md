# Individual challenge planning

[Phase 7 · Reviewed club import and single-challenge validation](PHASE7.md) is in progress. Real game results are pending.


For four-squad planning, see [Phase 6](PHASE6.md). The standalone Solve Challenge action retains the following Phase 5 semantics.

## Data source and limits

On 18 December 2026, two authorized DataFluxor reads tested the [FUT Data guide](https://datafluxor.com/fut-data) and [OpenAPI schema](https://datafluxor.com/openapi.json).

| Capability | Observed |
| --- | --- |
| Active groups | GET /api/v1/fut/sbcs?state=live&limit=200&offset=0 returned 47 groups. The app reads only this first page. |
| Individual challenges | Both the list and GET /api/v1/fut/sbcs/{id} returned the four Marquee Matchups segments. The list suffices for regular snapshots. |
| Requirements | Text lines plus optional players and min_rating. All 23 sampled matchup lines matched supported patterns. Interpretation is provisional. Other formats can be unsupported. |
| Dates and rewards | Group expiration and group and segment rewards were present. The UI uses the browser time zone. Segment expiry is displayed if supplied. |
| Squad shape | No formation field and null player counts on all four sampled segments. Enter size from the game. Manual groups can specify formation. |
| Club inventory | No personal inventory read appears among the documented FUT endpoints. The project uses authorized local imports and has no EA session or submission integration. |

The list cache is private. Run `npm run sync:challenges` only with authorized access and request budget. It reuses data for 15 minutes, otherwise makes one request. Refresh the page after synchronization. No timer runs. Startup, searches and drafts never call DataFluxor. The SQLite ledger reserves each attempt before sending. SBC calls have their own ten-attempt ceiling and share the rate gate with card calls. The remaining free allowance is a local estimate across both ledgers. Do not reset the database to bypass limits.

Use your own in-game observations or an authorized JSON export when provider fields are missing. No scraping or other live feed is required.

## Manual groups

Open Challenges → Import JSON. [Download the fictional example](marquee-demo.json). Its built-in version uses the demo club. Uploaded groups always use the FC 27 imported club. Reusing a manual group ID replaces that manual group only. IDs accept letters, digits, hyphens and underscores. Use ISO timestamps with a zone for optional expiresAt and arrays of strings for rewards at either level.

Each segment has an id, name, size (1–11), optional formation and rules. A rule has a field, op (min, max or exact) and integer value. Choose one of these forms.

- For club, league, nation, position, rarity or quality, provide values as a list of alternatives. The value counts matching players across the alternatives.
- For club, nation or league, mode distinct counts unique values. Mode same measures the largest matching group. Omit values in these modes.
- Rating uses the 11-card community estimate. Chemistry is recorded and displayed only. Formation is descriptive. Neither is verified.

Labels are literal and case-sensitive. Review provider abbreviations against your catalog. Unparsed live conditions, missing rules, expired groups and unsupported formats block a draft. Create a reviewed manual group if necessary.

## Club and copies

Import the catalog and ownership CSVs in FC 27 · Imported first. An optional extended catalog header supplies challenge metadata. Example rows below are fictional.

```csv
id,name,position,league,rating,price,itemScore,source,club,nation,rarity,quality
1,Kai Vale,GK,Pacific,68,400,,Demo,East,North,Base,Silver
2,Leo Vale,CB,Atlantic,85,900,,Demo,West,South,Rare,Gold
```

Use Bronze, Silver or Gold for quality. The original eight-column header remains valid. A catalog refresh replaces those rows, so retain extra columns where needed. Import membership separately using id,locked. Owned SBC drafts require explicit physical links marked eligible. Use the Phase 7 reviewed file for new clubs or legacy JSON for earlier catalogs. The following represents two physical copies of owned local ID 1.

```json
{"items":[
  {"localId":1,"copy":"one","eligibility":"eligible","locked":true,"tradeable":true},
  {"localId":1,"copy":"two","eligibility":"eligible","locked":false,"tradeable":false}
]}
```

Optionally add providerId from the local SQLite DataFluxor card ID, not an EA ID. The planner checks accent-folded name, rating and position, then reads provider club, nation and league. This cannot prove version identity. Verify the version before linking. Optional club, nation, rarity, quality and identity can enrich copy records. Use a consistent identity across versions of the same player. No IDs are joined implicitly.

Copy IDs are unique across the file. Link import merges by copy, rejects reassignment and preserves existing locks. The local card lock overrides every copy. Removing ownership makes linked copies inactive. A linked card's records replace its implicit single copy. There is no copy deletion or unlock editor yet. Back up local data before changes. Maximum 30,000 linked copies and 128 KiB JSON per request.

## Draft semantics

The default pool is unlocked owned cards at zero additional spend. Optional purchases use positive imported catalog prices only. Missing required metadata excludes a card. Locked items are never offered for purchase. The planner prevents repeated local card IDs and repeated player identity within a segment, falling back to folded names. Tradeability is recorded and untradeables are preferred on otherwise equivalent ordering. The objective ignores opportunity cost.

A bounded search minimizes additional coins under the modeled conditions. The UI reports when the 50,000-step limit prevents proving optimality. An empty result does not establish in-game infeasibility. Price freshness, chemistry, positions within a formation and official compliance remain unchecked. Segments do not reserve copies across drafts. Nothing consumes cards or submits a squad.
