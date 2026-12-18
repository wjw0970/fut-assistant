# FC 27 evidence • 2026-12-18

> Historical pilot notes. A clean checkout uses synthetic examples. Local datasets and provider responses are excluded.

## Player data

[EA's ratings directory](https://www.ea.com/games/ea-sports-fc/ratings) and [EA's database announcement](https://forums.ea.com/blog/ea-sports-fc-game-info-hub-en/full-fc-27-player-database/13662296) support manual checks of base OVR and position. Rankings can change and are unsuitable as IDs. Base ratings do not establish promotional item values or market prices. No authorized bulk export or redistribution terms were verified. Use local files you have permission to use and record provider, edition and snapshot date in source. No scraper or account integration is included.

## Two distinct challenge formats

[EA Help](https://help.ea.com/en/articles/ea-sports-fc/sbcs/) confirms Streamlined challenges accumulate eligible items toward a points target. [EA's launch update](https://www.ea.com/sports/news/pitch-notes-fc27-launch-update) explains stacking rarity and holographic bonuses. The planner sums supplied final scores against remaining points. It does not derive bonuses, verify eligibility or submit items.

For an 11-card rating, [FUTWIZ](https://www.futwiz.com/sbcs/rating-combinations?target=85) describes adding positive differences from the mean and rounding the adjusted sum before division. [Squad Builder](https://squad-builder.com/en/sbc-rating-calculator) describes flooring after division without specifying that intermediate rounding. Both agree on ten 84s and a 90 giving 85. Nine 84s, one 86 and one 88 yield an adjusted sum of 934.909… so intermediate rounding gives 85 and direct flooring gives 84. The implementation selects 85. This is a useful boundary for future in-game evidence. EA documentation reviewed did not establish this detail. Do not extrapolate to substitutes or smaller squads.

Automated tests check the examples and compare the optimizer to exhaustive selection on a small fixture. These validate the implementation against the chosen model only.

## Phase 3 acquisition

See the [source comparison and individual evidence](SOURCES.md). The default card search now uses three manually checked FUT items. The earlier CSV example uses local IDs and mock prices and is independent of this research. No evidence of bulk rights or current actionable price quotes was obtained.

## Phase 4
[DataFluxor browse and storage evidence](SYNC.md) supersedes the initial manual-only assessment for local use. No new evidence changes SBC rules.
