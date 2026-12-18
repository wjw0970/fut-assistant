import test from "node:test";
import assert from "node:assert/strict";
import { reference, searchCards, validate } from "../api/cards.js";
import { retrieve } from "../api/provider.js";
test("item IDs, names and GK stats survive import", () => {
  assert.deepEqual(
    searchCards(reference, "Kái Vale").map((c) => c.id),
    [1],
  );
  assert.equal(searchCards(reference, "VALE")[0].attributes.REF, 68);
  assert.equal(searchCards(reference, "Atlantic")[0].rating, 85);
  assert.deepEqual(searchCards(reference, "no match"), []);
  assert.throws(() => validate([...reference, reference[0]]));
});
test("offline provider mapping uses reviewed item facts only and stops on failure", async () => {
  let i = 0;
  const result = await retrieve("offline", async (url) => {
    const c = reference[i++];
    assert.equal(url.origin, "https://datafluxor.com");
    const stats = Object.fromEntries(
      Object.entries(c.attributes).map(([k, v]) => [k.toLowerCase(), v]),
    );
    return Response.json({
      success: true,
      data: { cards: [{ ...c, ea_id: c.id, rarity_name: c.version, stats }] },
    });
  });
  assert.equal(i, 3);
  assert.deepEqual(
    result.map(({ quotes, ...c }) => c),
    reference,
  );
  assert.ok(result.every((c) => !c.quotes.length));
  await assert.rejects(
    retrieve("", () => assert.fail()),
    /requires/,
  );
  await assert.rejects(
    retrieve("offline", async () => new Response(null, { status: 429 })),
    /429/,
  );
  await assert.rejects(
    retrieve("offline", async () =>
      Response.json({ success: true, data: { cards: [] } }),
    ),
    /ambiguous/,
  );
});

test("key validation makes exactly one search and returns only numeric fields", async () => {
  const { probe } = await import("../api/provider.js");
  let calls = 0;
  const base = reference[1];
  const summary = await probe("offline", async (url, opts) => {
    calls++;
    assert.equal(
      url.href,
      "https://datafluxor.com/api/v1/fut/cards/search?q=Leo+Vale",
    );
    assert.equal(opts.headers["X-API-Key"], "offline");
    assert.equal(opts.redirect, "error");
    const stats = Object.fromEntries(
      Object.entries(base.attributes).map(([k, v]) => [k.toLowerCase(), v]),
    );
    return Response.json({
      success: true,
      data: {
        cards: [{ ...base, ea_id: base.id, rarity_name: base.version, stats }],
      },
    });
  });
  assert.equal(calls, 1);
  assert.deepEqual(summary, { id: 2, rating: 85, datedQuotes: 0 });
  await assert.rejects(
    probe("", () => assert.fail()),
    /requires/,
  );
});
