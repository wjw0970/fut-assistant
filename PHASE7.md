# Phase 7 · First real club validation

## Acquisition decision · 19 December 2026

Automatic Web App import is blocked pending documented EA authorization. A logged-in tab, a user click, read-only operation and local storage do not grant permission. No Chrome integration, automatic Import My Club or Sync My Club controls, EA login, scraping or private network calls are implemented. Screenshots are a fallback only.

### FC Community API and owned players

[EA's Community API guide](https://help.ea.com/en/articles/ea-sports-fc/community-api/) confirms an official account connection for FUTBIN, FUT.GG and FUTWIZ. Only approved partners can use it. FUT Assistant has no such approval. [GG Club](https://www.fut.gg/gg-club/) and [FUTWIZ Sync](https://www.futwiz.com/futwiz-sync) describe importing into their own services. I could not verify a documented inventory export or developer interface from any of the three that permits this app to read the resulting copies. The review covered public documentation only. Signed-in features and actual response fields remain unverified.

Resume direct import when EA grants this project access or a partner documents an authorized handoff. Before writing any club data, verify the following against the source schema and an authorized sample.

- Establish current ownership per physical copy, including duplicate versions. Check location coverage and complete pagination against source counts. A catalog match or past collection entry cannot prove current possession.
- Confirm how the source distinguishes loans, concepts and temporary-use cards. Exclude all three before merging owned copies. Hold ambiguous records out, even if tradeable. Do not infer permanent ownership from a missing expiry or loan count.
- Confirm that repeat imports preserve copy and version IDs and existing locks. Verify that exclusions and partial results cannot retire omitted copies.

The existing reviewed CSV workflow trusts supplied labels. It discards new concepts and can retain loan and time-limited rows for reconciliation. Only explicitly eligible, unlocked copies can enter owned challenge drafts. This does not verify ownership or implement direct import.

### Evidence and limits

- [EA FC rules](https://help.ea.com/en/articles/ea-sports-fc/fc-rules/) limit game access to official clients and advise avoiding third-party apps and browser extensions. The [EA User Agreement](https://tos.ea.com/legalapp/WEBTERMS/US/en/PC) includes game information collection in its definition of unauthorized third-party programs. I found no published exemption for local read-only Web App extraction.
- [EA account data](https://help.ea.com/en/articles/ea-account/access-your-ea-account-data/) offers a download but does not document a complete per-copy FUT ledger or eligibility flags. Keep the archive private. A player catalog cannot establish ownership.
- [EasySBC](https://www.easysbc.io/club-import-tutorial) documents starting an import, opening the Web App and signing in there. It does not establish the internal transport or EA approval. [MyClub.gg](https://chromewebstore.google.com/detail/myclubgg-fut-club-import/digkkcgmdgclnmlaieeebimmmpbamgep) describes extension-driven enumeration across locations, repeat imports and upload to its account. That upload conflicts with local-only storage.
- The public [FUT Trade Enhancer club module](https://github.com/ckalgos/fut-trade-enhancer/blob/main/app/services/club.js) collects club results through Web App internals and offers CSV export. This historical implementation is evidence of a technique, with no guarantee of FC 27 compatibility or permission. No third-party code was installed or run.
- [Chrome content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) can read rendered content in an isolated environment. This cannot guarantee complete pagination, stable physical IDs, eligibility or snapshot consistency. If EA provides an authorized channel, prefer a narrow user-triggered local adapter with no cookie, token or credential access. Require documented field semantics and coverage across club and storage before supporting automatic reconciliation.

## Reconcile an authorized local file

Use an inventory-only table you have permission to use. No automatic export from EA has been verified. Keep all input under ignored data/ and back up the directory before applying changes. Open [the local app](http://127.0.0.1:3000/) → Challenges → Reconcile a local club file → Blank inventory CSV. Synthetic example follows.

```csv
id,name,position,league,rating,club,nation,rarity,quality,alternates,chemType,identity,version,copy,tradeable,locked,eligibility
1,Kai Vale,CM,Atlantic,80,West,North,Rare,Gold,CAM|CDM,standard,person-1,Gold Rare,item-a,false,false,eligible
1,Kai Vale,CM,Atlantic,80,West,North,Rare,Gold,CAM|CDM,standard,person-1,Gold Rare,item-b,true,true,unknown
```

Use one stable positive local id per version, identity across a person's versions, version for the source version identifier or reviewed label, and copy for the physical ID as text (1–64 letters, digits, underscores or hyphens). Preserve a private mapping if encoding is needed. Never guess IDs or merge by name. Use standard, icon, hero or hall and explicit true/false flags. Hold rows without reliable required metadata outside the file.

Only eligible allows an unlocked owned item into a draft. Use loan, concept, time-limited or ineligible for confirmed exclusions. If any disqualifier applies it takes precedence. Use unknown for missing or conflicting evidence. Blank and old batch headers also mean unknown. Never infer eligibility from appearance or rating. These are supplied classifications, with no automatic EA verification. New concepts are discarded. Physical quantities include held and locked items.

Select the CSV and review new IDs, quantities per repeated version, exclusions, unknowns, locks and omissions. Verify omissions against an independent complete source before solving. Omission alone never retires an item. For confirmed consumed or removed items include the original matching rows with eligibility set to removed. Review the retirement list before Apply. Retirement retains ID history and blocks reuse. A stale preview requires a new selection. Replaying a file adds no duplicates. Conflicts reject the batch. Keep legacy catalog and batch IDs separate. Maximum 30,000 links including retired IDs and 10 MiB per request. Check catalog, links and ownership after interrupted writes.

## Optional OCR fallback

1. Open Club → Players. Keep filters, sort and zoom fixed. Save two consecutive full player grids as data/players-001.png and data/players-002.png. Crop account headers, balances, notifications and chat. Include the visible result count separately. Include one item detail crop showing version, positions, affiliations and tradeability where available. Identify protected cards and exclude loans and unusable items. No need to transcribe the club.
2. Check recognition and coverage on those pages first. For the first draft prioritize a subset covering the required slots and conditions, with substitutes. For a complete pass capture every page once with unchanged ordering, and eligible SBC storage separately. Reconcile per-page and per-location counts, overlaps and duplicates before merging. An identical picture cannot prove two physical copies. Stop if the list changes mid-pass. Hold uncertain rows out pending review.
3. On macOS with Swift and Vision available, this optional local command emits one JSON object per text observation. It processes files sequentially. Use a fresh output filename under data/.

```sh
swift -module-cache-path .local/vision api/recognize.swift data/players-*.png > data/observations.jsonl
```

Coordinates are normalized centers from the upper left. Confidence is a recognition hint. Discard partial output on failure. OCR provides transcription only. Real grid segmentation, badge interpretation and conversion to reviewed rows still need sample pages. Never infer IDs, versions, quantities, tradeability or locks from text alone.

## One challenge only

In the official Web App select an active ordinary SBC. Record its title, deadline, every rule and the empty pitch with slot labels. Skip Item Score and unsupported placeholders. In Challenges search the exact group title. Compare each displayed source line and modeled rule with the Web App, including exact versus minimum quality, player count, expiry and any extra conditions. If different, pause and use a corrected [manual group](CHALLENGES.md) with the real deadline. The local snapshot stays unchanged. Do not approximate unsupported rules.

Enter each playable position once, including repeats, starting with GK then defense through attack left to right. Check the confirmation box and click **Solve with owned copies**. The number of slots supplies a missing size. Avoid the basic draft for validation. If no draft appears, check gaps, missing metadata, literal labels and the search limit.

Place the exact versions manually in the same slots. Do not buy or submit. Enter the displayed rating, chemistry and whether all conditions pass. Record individual chemistry and any red requirement with actual and target values before leaving the screen. Observations are transient. If there is a discrepancy, isolate it in a synthetic regression test, correct the model and repeat. Only proceed to all four matchups after a real comparison passes.
