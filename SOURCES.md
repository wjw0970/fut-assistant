# FC 27 Ultimate Team data comparison

> Historical pilot notes. A clean checkout uses synthetic examples. Local datasets and provider responses are excluded.

Reviewed 18 December 2026. Prices and limits are provider claims. Unknown means no applicable developer terms were established in the cited public material. A consumer subscription does not establish a data license.

| Source and evidence | Coverage and usage decision | Authentication and pricing | Quota and freshness |
| --- | --- | --- | --- |
| [EA ratings](https://www.ea.com/games/ea-sports-fc/ratings) and [content policy](https://help.ea.com/en/articles/security-and-rules/ea-content-policy/) | Primary reference for base ratings. Personal project guidelines have limits including third-party rights. No documented public FUT bulk feed or price license established. | Public manual lookup. No account integration. | No public API limit or guaranteed update schedule identified. |
| [DataFluxor FUT Data](https://datafluxor.com/fut-data) and [terms §§6–9](https://datafluxor.com/terms) | Preferred API pilot. Versioned cards, stats and platform quotes. Results allowed within products subject to terms. No raw service resale or API sharing without agreement. Independent of EA. Anonymous sandbox is illustrative only. | X-API-Key. One-time 1,000 live requests for eligible accounts, then from USD 29/month for 100,000. | Free 30/min. Provider reports new cards within minutes and typical list price reads every 8–25 minutes. Inspect quote age. |
| [FUT-DB](https://app.futdatabase.com/) and [terms](https://app.futdatabase.com/terms) | FC 27 JSON. Full stats and prices premium. Terms reserve reproduction, modification and distribution. Request explicit permission before storing transformed records. | API key, free registration, advertised premium €79/month. | Free quota unknown. Premium 20,000/day. Daily catalog, prices 30 min–24 h. |
| [FUTBIN §13](https://www.futbin.com/tos) | Written permission required for scraping or mining. No approved external read API established. | Public viewing, developer price and auth unknown. | Developer limits and cadence unknown. |
| [FUT.GG](https://www.fut.gg/news/what-is-gg-club-and-how-can-it-improve-my-ultimate-team/) | GG Club is a consumer integration. No outbound developer feed or grant verified. | No account used. Developer terms unknown. | Unknown. |
| [EasySBC](https://www.easysbc.io/legal/tos) | Consumer tools and credits. No documented grant for external catalog export verified. | Developer auth and prices unknown. | Unknown. |
| [FUTWIZ](https://www.futwiz.com/fc27/player/petr-cech/111852) | Public reference for individual item facts. No bulk rights assumed. No website automation, artwork or price copying. | Public lookup, API terms unknown. | No update guarantee. |
| [AntonioTechDev CSV](https://github.com/AntonioTechDev/futbin-database-fc27) | Repository describes FUTBIN scraping. Upstream permission unverified. Excluded. | Public GitHub. No authorized data tariff established. | Snapshot, no SLA. |
| [EA_FC_ANALYSIS](https://github.com/LakshmiKanth11/EA_FC_ANALYSIS) | FC 27 base dataset and JSON extraction scripts. No verified FUT version coverage or independent data grant. Excluded. | Public GitHub. | Snapshot, no SLA. |
| [futapi/fut JSON](https://github.com/futapi/fut/blob/master/tests/data/players.json) | Historical test fixture. No FC 27 provenance established. Excluded. | Public GitHub. | Static fixture. |
| Local authorized files | Existing CSV for owned data. Three original factual reference entries in JSON for local personal review only. No open license asserted for underlying card data. | Local only, no key or fee. | Dated manual snapshot. |

No open CSV or JSON distribution with both demonstrated FC 27 Ultimate Team provenance and clear upstream reuse rights was verified. GitHub visibility and software licenses alone do not resolve data rights. Before distribution, resolve third-party permissions separately. No account creation, payment or authenticated request was performed.

## Manual cross-checks

- Julián Álvarez — [EA](https://www.ea.com/games/ea-sports-fc/ratings/player-ratings/julian-alvarez/246191) and [Gold item](https://www.futwiz.com/fc27/player/julian-alvarez/204)
- Marcus Thuram — [EA](https://www.ea.com/es-mx/games/ea-sports-fc/ratings/player-ratings/marcus-thuram/228093) and [Gold item](https://www.futwiz.com/fc27/player/marcus-thuram/156)
- Petr Čech — [Icon item](https://www.futwiz.com/fc27/player/petr-cech/111852). Secondary evidence only.

IDs use the displayed card ID, not page numbers or leaderboard ranks. League codes follow the item references. Prices are intentionally absent without a permitted dated quote.

## Phase 4 update

The earlier no-live-access statement describes Phase 3 research. Authenticated browse and date filtering have now been tested. See [live observations and terms review](SYNC.md). PlayStyles can be requested in the same browse page.
