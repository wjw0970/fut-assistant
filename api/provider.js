import { reference, validate } from "./cards.js";
const endpoint = "https://datafluxor.com/api/v1/fut/cards/search";
// Restrict this pilot to reviewed item IDs. Do not infer versions from player IDs.
export function retrieve(key, request) {
  return fetchCards(key, request, reference);
}
// Exercise the same adapter without changing the saved snapshot.
export async function probe(key, request) {
  const [card] = await fetchCards(key, request, [reference[1]]);
  return { id: card.id, rating: card.rating, datedQuotes: card.quotes.length };
}
async function fetchCards(key, request, items) {
  if (!key)
    throw Error(
      "Live access requires a separately authorized DataFluxor API key",
    );
  const cards = [];
  for (const base of items) {
    const url = new URL(endpoint);
    url.searchParams.set(
      "q",
      base.name.normalize("NFD").replace(/\p{M}/gu, ""),
    );
    const res = await request(url, {
      headers: { "X-API-Key": key },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok)
      throw Error("Provider HTTP " + res.status + " — refresh stopped");
    const payload = await res.json();
    const matches =
      payload.success &&
      payload.data?.cards?.filter((c) => c.ea_id === base.id && !c.holo);
    if (matches?.length !== 1)
      throw Error("Missing or ambiguous item " + base.id);
    const c = matches[0];
    if (
      c.position !== base.position ||
      c.rating !== base.rating ||
      c.rarity_name?.toLowerCase() !== base.version.toLowerCase()
    )
      throw Error("Review version for " + base.id);
    const quotes = [];
    for (const market of ["console", "pc"]) {
      const q = c.prices?.[market];
      if (
        Number.isSafeInteger(q?.lowest) &&
        q.lowest > 0 &&
        typeof q.observed_at === "string" &&
        Number.isFinite(Date.parse(q.observed_at))
      )
        quotes.push({ market, coins: q.lowest, at: q.observed_at });
    }
    const attributes =
      base.position === "GK"
        ? base.attributes
        : Object.fromEntries(
            ["PAC", "SHO", "PAS", "DRI", "DEF", "PHY"].map((k) => [
              k,
              c.stats?.[k.toLowerCase()],
            ]),
          );
    cards.push({
      ...base,
      name: c.name,
      id: c.ea_id,
      version: c.rarity_name,
      rating: c.rating,
      position: c.position,
      club: c.club,
      league: c.league,
      nation: c.nation,
      attributes,
      quotes,
    });
  }
  return validate(cards);
}
