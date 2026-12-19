# Phase 7 · First real club validation

## Acquisition decision

On 19 December 2026 I could not verify a supported complete FC 27 club export. [EA's rules](https://help.ea.com/en/articles/ea-sports-fc/fc-rules/) restrict access to official clients and advise against extensions. [EasySBC](https://www.easysbc.io/club-import-tutorial) uses an extension and [MyClub.gg](https://chromewebstore.google.com/detail/myclubgg-fut-club-import/digkkcgmdgclnmlaieeebimmmpbamgep) advertises automated import through the Web App. Neither establishes EA authorization. [EA's account download](https://help.ea.com/en/articles/ea-account/access-your-ea-account-data/) does not guarantee a usable item ledger. Keep the account archive private. DataFluxor has supplied challenge definitions and a small catalog sample. These cannot establish ownership.

Prefer an existing authorized inventory-only table with stable version and item IDs. Put just that table under ignored data/ for local conversion. If unavailable, pilot the following screenshot workflow before capturing the whole club. No extension, network inspection or EA sign-in by the assistant.

1. In the official Web App open SBCs and one active ordinary Challenge. Capture the title, deadline, all conditions and empty pitch with visible position labels. Use separate crops if necessary. Skip Item Score, special placeholder or other unsupported challenges.
2. Open Club → Players. Keep filters, sort and zoom fixed. Save two consecutive full player grids as data/players-001.png and data/players-002.png. Crop account headers, balances, notifications and chat. Include the visible result count separately. Include one item detail crop showing version, positions, affiliations and tradeability where available. Identify protected cards and exclude loans and unusable items. No need to transcribe the club.
3. Check recognition and coverage on those pages first. For the first draft prioritize a subset covering the required slots and conditions, with substitutes. For a complete pass capture every page once with unchanged ordering, and eligible SBC storage separately. Reconcile per-page and per-location counts, overlaps and duplicates before merging. An identical picture cannot prove two physical copies. Stop if the list changes mid-pass. Hold uncertain rows out pending review.
4. On macOS with Swift and Vision available, this optional local command emits one JSON object per text observation. It processes files sequentially. Use a fresh output filename under data/.

```sh
swift -module-cache-path .local/vision api/recognize.swift data/players-*.png > data/observations.jsonl
```

Coordinates are normalized centers from the upper left. Confidence is a recognition hint. Discard partial output on failure. OCR provides transcription only. Real grid segmentation, badge interpretation and conversion to reviewed rows still need sample pages. Never infer IDs, versions, quantities, tradeability or locks from text alone.

## One-file merge

Back up local data before a write. Open [the local app](http://127.0.0.1:3000/) → Challenges → Import club in one file. Download the blank CSV. This example is synthetic.

```csv
id,name,position,league,rating,club,nation,rarity,quality,alternates,chemType,identity,version,copy,tradeable,locked
1,Kai Vale,CM,Atlantic,80,West,North,Rare,Gold,CAM|CDM,standard,person-1,Gold Rare,item-a,false,false
1,Kai Vale,CM,Atlantic,80,West,North,Rare,Gold,CAM|CDM,standard,person-1,Gold Rare,item-b,true,true
```

Use one stable positive local id per version, one identity across a person's versions, one globally unique copy per physical item (1–64 letters, digits, underscores or hyphens). Keep the local mapping for future batches. Use standard, icon, hero or hall and explicit true/false flags. Match spellings exactly. No prices are needed. Keep the original reviewed file private.

Check preview totals against source counts, then merge. Replaying identical IDs adds no copies. Old locks persist. Missing rows stay active, so explicitly lock spent items before another solve. Conflicting versions, tradeability changes or reassigned copies block a batch. Pre-existing legacy catalog IDs without version metadata require reconciliation before migrating. Avoid mixing legacy copy updates with reviewed imports. Up to 30,000 links and 10 MiB per batch request. Writes to catalog, links and ownership are individually atomic. After an interrupted write verify all three before solving.

## One challenge only

In Challenges search the exact group title. Compare each displayed source line and modeled rule with the Web App, including exact versus minimum quality, player count, expiry and any extra conditions. If different, pause and use a corrected [manual group](CHALLENGES.md) with the real deadline. The local snapshot stays unchanged. Do not approximate unsupported rules.

Enter each playable position once, including repeats, starting with GK then defense through attack left to right. Check the confirmation box and click **Solve with owned copies**. The number of slots supplies a missing size. Avoid the basic draft for validation. If no draft appears, check gaps, missing metadata, literal labels and the search limit.

Place the exact versions manually in the same slots. Do not buy or submit. Enter the displayed rating, chemistry and whether all conditions pass. Record individual chemistry and any red requirement with actual and target values before leaving the screen. Observations are transient. If there is a discrepancy, isolate it in a synthetic regression test, correct the model and repeat. Only proceed to all four matchups after a real comparison passes.
