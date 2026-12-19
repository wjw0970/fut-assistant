# FUT Assistant

[Phase 7 · Reviewed club import and single-challenge validation](PHASE7.md) is in progress. Real game results are pending. Imported owned drafts require an explicit physical copy marked eligible. Older files without eligibility need review.

**Direct Club Import is blocked.** EA restricts its Community API to approved partners. We could not verify an authorized export that supplies current ownership and distinguishes loans, concepts and temporary-use cards. See the [acquisition review](PHASE7.md#fc-community-api-and-owned-players).


Local, single-user squad planner. This project is not endorsed by or affiliated with EA or its licensors.

## Phase 6 · Solve all four Marquee Matchups

Open **Challenges**, select a group, confirm the slots and choose **Solve All Challenges**. The bounded planner shares one inventory across the four squads, protects locked copies and minimizes modeled purchases. The UI reports cost, purchases, player chemistry, squad rating, requirement checks and proof status. Real-world compliance remains unverified. No transactions or submissions occur.

Start with the fictional practice group or use [the inventory and solver guide](PHASE6.md) for your local files. [Individual challenges](CHALLENGES.md) remain available. They run independently.

## Local setup

Run locally with Node.js 22, npm and Python 3.11 or newer. No account or API key is needed for the demo or automated tests. This repository ships source code and synthetic fixtures only. Private club files, provider responses and third-party player datasets are excluded. The app binds to loopback and is intended for one local user.

## Local FC 27 search

With an authorized import, the default screen reads the local SQLite catalog, with 24 results per page. Try Julian Alvarez, Marcus Thuram or Petr Cech. Search covers names, IDs, clubs, leagues, nations, positions and PlayStyles. The app shows console prices first, observation times, card cache times and a local budget estimate. Missing quotes stay unavailable. A clean checkout shows three synthetic examples until a local catalog is available.

Search and startup never contact the provider. SQLite and the credential file are intentionally excluded from Git. See [sync scope and costs](SYNC.md), [environment](ENVIRONMENT.md) and [source research](SOURCES.md). No full synchronization is enabled. This catalog does not overwrite imported clubs or supply solver prices.

## Other catalogs
 The demo contains 96 synthetic players with mock prices. FC 27 imports are isolated from the demo. No EA connection or live market data.

## Run from the repository root

```sh
npm ci
npm test
npm start
```

Tests first build the UI. Use `npm run build` to rebuild separately. Open http://127.0.0.1:3000 or use `PORT=3100 npm start` for another port. Stop with Ctrl+C.

1. Select Demo in the header. Search the database by name, ID, position or league. Add cards to My Club. The demo starts with IDs 1–24.
2. Lock a card to exclude it from solutions and prevent removal. Unlock it to make it available again.
3. Try [sample.csv](sample.csv) in Import club CSV. Use UTF-8, header `id,locked`, unique catalog IDs and lowercase true or false. Imports merge ownership and never unlock cards. Invalid rows reject the whole file. Keep the JSON request under 128 KiB.
4. Choose Traditional for an estimated 11-card rating or Simple average for 1–11 cards. Suggestions minimize price, exclude locked cards and never consume items. Chemistry, positions, player identity conflicts and challenge-specific restrictions are unchecked.

## FC 27 imports

Choose FC 27 in the header. Import an authorized UTF-8 file in Player catalog, then add cards individually or import ownership with the existing club CSV format. Switching catalogs resets filters and results. Reloading returns to card search.

[Example CSV](demo-catalog.csv) contains fictional players, illustrative prices and blank Item Scores. No live price feed. The example uses IDs 1–3 so use it in an empty imported catalog.

Use the exact header in the example. Assign one stable positive integer ID per card. Name, position, league, rating (1–99), integer price (0–100000000 coins) and source are required. Enter an optional final itemScore including applicable bonuses. Missing scores are excluded from Streamlined mode. Use the same price basis across cards. Only include eligible items or lock ineligible ones before solving.

The catalog merges by ID and preserves locks. A duplicate ID, name conflict or invalid row rejects the batch. A matching ID and name replaces all card attributes. Maximum 30,000 cards and 10 MiB JSON per catalog request. Imported catalog and membership live in data/club.json.players and data/club.json.fc27. Back up the whole data directory.

See [FC 27 evidence and limits](RESEARCH.md).

Club changes persist in ignored `data/club.json`. Back it up before editing. Run only one server per checkout. Regenerate the fixture with `npm run seed` and restart the server. Keep IDs stable for saved clubs.

See [environment](ENVIRONMENT.md), [design and API](ARCHITECTURE.md) and [roadmap](ROADMAP.md).
