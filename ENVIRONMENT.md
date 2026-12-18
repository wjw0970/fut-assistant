# Local environment

## Phase 4

Python 3.12 with built-in SQLite 3.42.0 was verified locally. No Python packages, containers or external database service required. Use Python 3.11+ for ISO timestamp parsing. The live Node subprocess uses the existing Node 21.3.0 environment-file support. Only that process loads .env.local. Keep DATAFLUXOR_API_KEY there, permissions 0600, never in frontend code or Git. No credentials are needed for search, tests or startup.

The retired probe and refresh commands have been replaced by npm run sample:fc27 and npm run incremental:fc27. Both are metered and must stay within the authorized budget. Neither runs automatically. Back up data/club.json.sqlite alongside the existing club files while synchronization is stopped. See [SYNC.md](SYNC.md) before changing any budget.
