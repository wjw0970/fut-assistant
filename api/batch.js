import { parse } from "csv-parse/sync";
import { check } from "./core.js";
import { mergeRows } from "./catalog.js";

export const batchHeader =
  "id,name,position,league,rating,club,nation,rarity,quality,alternates,chemType,identity,version,copy,tradeable,locked";

// Reuse catalog validation. Multiple rows for one version must agree on every field.
export function prepareBatch(csv, current, owned, links) {
  check(typeof csv === "string", "Choose a reviewed inventory CSV");
  let rows;
  try {
    rows = parse(csv, {
      trim: true,
      bom: true,
      skip_empty_lines: true,
      max_record_size: 2048,
    });
  } catch {
    check(false, "Malformed inventory CSV");
  }
  check(
    JSON.stringify(rows.shift()) === JSON.stringify(batchHeader.split(",")) &&
      rows.length,
    "Expected " + batchHeader + " and rows",
  );
  const versions = new Map(),
    copies = new Map(links.map((l) => [l.copy, l])),
    seen = new Set();
  const prior = new Map(current.map((p) => [p.id, p]));
  const membership = { ...owned };
  let lockedCount = 0,
    tradeableCount = 0;
  for (const [i, row] of rows.entries()) {
    const [
      id,
      name,
      position,
      league,
      rating,
      club,
      nation,
      rarity,
      quality,
      alternates,
      chemType,
      identity,
      version,
      copy,
      tradeable,
      locked,
    ] = row;
    const where = " at row " + (i + 2);
    check(
      version &&
        version.length <= 100 &&
        /^[a-zA-Z0-9_-]{1,64}$/.test(copy) &&
        !seen.has(copy) &&
        [tradeable, locked].every((x) => ["true", "false"].includes(x)),
      "Missing version, duplicate/invalid copy or invalid flag" + where,
    );
    seen.add(copy);
    const localId = Number(id),
      old = copies.get(copy);
    check(
      !old ||
        (old.localId === localId && old.tradeable === (tradeable === "true")),
      "Copy ID or tradeability conflict" + where,
    );
    const record = [
      id,
      name,
      position,
      league,
      rating,
      "0",
      "",
      "Reviewed inventory",
      club,
      nation,
      rarity,
      quality,
      alternates,
      chemType,
      identity,
      version,
    ];
    check(
      !versions.has(id) ||
        JSON.stringify(versions.get(id)) === JSON.stringify(record),
      "Conflicting card version" + where,
    );
    versions.set(id, record);
    const item = {
      ...old,
      localId,
      copy,
      tradeable: tradeable === "true",
      locked: Boolean(old?.locked || locked === "true"),
    };
    copies.set(copy, item);
    membership[localId] ??= false;
    if (item.locked || membership[localId]) lockedCount++;
    if (item.tradeable) tradeableCount++;
  }
  check(copies.size <= 30000, "Maximum 30,000 copies");
  const catalog = mergeRows([...versions.values()], []);
  for (const card of catalog) {
    card.version = versions.get(String(card.id)).at(-1);
    const existing = prior.get(card.id);
    if (existing) {
      check(
        Object.entries(card).every(
          ([k, v]) =>
            ["source", "price", "itemScore"].includes(k) ||
            JSON.stringify(existing[k]) === JSON.stringify(v),
        ),
        "Existing card metadata conflict for ID " + card.id,
      );
    } else prior.set(card.id, card);
  }
  check(prior.size <= 30000, "Maximum 30,000 cards");
  return {
    cards: [...prior.values()],
    links: [...copies.values()],
    membership,
    summary: {
      versions: versions.size,
      rows: rows.length,
      added: copies.size - links.length,
      locked: lockedCount,
      tradeable: tradeableCount,
      total: copies.size,
    },
  };
}
