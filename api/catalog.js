import { positions, specialTypes } from "./chemistry.js";
import { parse } from "csv-parse/sync";
import { check } from "./core.js";
const header = "id,name,position,league,rating,price,itemScore,source";
export function mergeCatalog(csv, current) {
  check(typeof csv === "string", "Select a CSV file");
  let rows;
  try {
    rows = parse(csv, {
      trim: true,
      bom: true,
      skip_empty_lines: true,
      max_record_size: 2048,
    });
  } catch {
    check(false, "Malformed player CSV");
  }
  const fields = JSON.stringify(rows.shift());
  const extended = header + ",club,nation,rarity,quality";
  check(
    rows.length &&
      [header, extended, extended + ",alternates,chemType,identity"].some(
        (h) => fields === JSON.stringify(h.split(",")),
      ),
    "Expected " + header + " and player rows",
  );
  return mergeRows(rows, current);
}
export function mergeRows(rows, current) {
  const cards = new Map(current.map((p) => [p.id, p])),
    seen = new Set();
  for (const [
    i,
    [
      key,
      name,
      position,
      league,
      rating,
      price,
      itemScore,
      source,
      club,
      nation,
      rarity,
      quality,
      alternateText,
      chemType,
      identity,
    ],
  ] of rows.entries()) {
    const id = Number(key);
    const valid = (x, min, max) =>
      /^(0|[1-9]\d*)$/.test(x) && +x >= min && +x <= max;
    check(
      valid(key, 1, Number.MAX_SAFE_INTEGER) &&
        !seen.has(id) &&
        name &&
        name.length <= 100 &&
        league &&
        league.length <= 80 &&
        source &&
        source.length <= 250 &&
        /^(GK|CB|LB|RB|LWB|RWB|CDM|CM|CAM|LM|RM|RW|LW|CF|ST)$/.test(position) &&
        valid(rating, 1, 99) &&
        valid(price, 0, 100000000) &&
        (!itemScore || valid(itemScore, 1, 10000000)),
      "Invalid or duplicate card at record " + (i + 2),
    );
    check(
      !cards.has(id) || cards.get(id).name === name,
      "ID belongs to another player at record " + (i + 2),
    );
    if (club !== undefined)
      check(
        [club, nation, rarity].every((x) => x.length > 0 && x.length <= 100) &&
          ["Gold", "Silver", "Bronze"].includes(quality),
        "Invalid challenge metadata",
      );
    const alternates = alternateText?.split("|").filter(Boolean);
    if (alternates)
      check(
        alternates.every((x) => positions.includes(x)) &&
          specialTypes.includes(chemType) &&
          identity &&
          identity.length <= 100,
        "Invalid alternate positions, chemistry type or identity",
      );
    check(!cards.get(id)?.version, "Reviewed inventory ID already in use");
    seen.add(id);
    cards.set(id, {
      id,
      name,
      position,
      league,
      rating: +rating,
      price: +price,
      itemScore: itemScore ? +itemScore : null,
      source,
      ...(alternates ? { alternates, chemType, identity } : {}),
      ...(club === undefined ? {} : { club, nation, rarity, quality }),
    });
  }
  check(cards.size <= 30000, "Maximum 30,000 cards");
  return [...cards.values()];
}
