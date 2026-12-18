import { readFileSync } from "node:fs";
export function validate(cards) {
  const ids = new Set();
  const label = (x) => typeof x === "string" && x.trim() && x.length <= 160;
  const stat = (x) => Number.isInteger(x) && x >= 1 && x <= 99;
  if (!Array.isArray(cards) || !cards.length || cards.length > 500)
    throw Error("Expected 1–500 cards");
  for (const c of cards) {
    if (
      !Number.isSafeInteger(c.id) ||
      c.id <= 0 ||
      ids.has(c.id) ||
      !stat(c.rating) ||
      ![
        c.name,
        c.version,
        c.position,
        c.nation,
        c.league,
        c.club,
        c.source,
      ].every(label) ||
      !c.source.startsWith("https://") ||
      !c.attributes ||
      Object.keys(c.attributes).length !== 6 ||
      !Object.values(c.attributes).every(stat) ||
      !(
        c.playStyles === null ||
        (Array.isArray(c.playStyles) && c.playStyles.every(label))
      )
    )
      throw Error("Invalid or duplicate card " + c.id);
    ids.add(c.id);
  }
  return cards;
}
export const reference = validate(
  JSON.parse(readFileSync(new URL("./demo-cards.json", import.meta.url))),
);
export function searchCards(cards, q) {
  const fold = (s) =>
    s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const query = fold(q);
  return cards.filter((c) =>
    fold(
      [
        c.name,
        c.id,
        c.version,
        c.nation,
        c.league,
        c.club,
        c.position,
        ...(c.playStyles ?? []),
      ].join(" "),
    ).includes(query),
  );
}
