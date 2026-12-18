import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync } from "node:fs";
import { createApp } from "../api/app.js";
import { manualGroup, liveGroup, plan, inventory } from "../api/challenges.js";
import { JSDOM } from "jsdom";
import { setTimeout as delay } from "node:timers/promises";
const base = {
  id: "week",
  name: "Marquee Matchups (fictional)",
  rewards: ["Example pack"],
  challenges: [
    {
      id: "derby",
      name: "Derby",
      size: 2,
      formation: "Practice",
      rules: [
        { field: "club", op: "min", value: 1, values: ["East", "West"] },
        { field: "league", mode: "distinct", op: "exact", value: 2 },
        { field: "nation", mode: "same", op: "max", value: 1 },
        { field: "rarity", values: ["Rare"], op: "exact", value: 1 },
        { field: "quality", values: ["Gold"], op: "min", value: 2 },
        { field: "chemistry", op: "min", value: 1 },
      ],
    },
  ],
};
test("provider text stays visible, chemistry is unverified and unknown rules block drafts", () => {
  const raw = [
    "Club: Min. 1 player from East or West",
    "Quality: Min. Silver",
    "Quality: Min. 1 Gold player",
    "Leagues: Exactly 2",
    "Same nation: Max. 1 player",
    "Chemistry: Min. 3",
  ];
  const make = (requirements) =>
    liveGroup({
      id: 1,
      name: "Fictional",
      rewards: [{ name: "Demo", count: 1 }],
      challenges: [{ type: "OPEN_CHALLENGE", id: 4, requirements }],
    }).challenges[0];
  const c = make(raw);
  assert.equal(c.size, null);
  assert.equal(c.rules.length, 6);
  assert.deepEqual(c.raw, raw);
  assert.throws(() => plan(c, []), /size/);
  const players = ["Gold", "Silver"].map((quality, id) => ({
    quality,
    id,
    name: String(id),
    owned: true,
    league: String(id),
    club: "East",
    nation: String(id),
  }));
  assert.equal(plan(c, players, 2).candidate.coins, 0);
  assert.equal(plan(c, players, 2).verified, false);
  assert.equal(
    plan(c, [players[0], { ...players[1], quality: "Bronze" }], 2).candidate,
    null,
  );
  assert.throws(() => plan(make(["New rule"]), [], 11), /Unsupported/);
  assert.throws(() =>
    manualGroup({
      ...base,
      challenges: [...base.challenges, ...base.challenges],
    }),
  );
});
test("copies link by explicit card ID and retain locks, one selection per identity", () => {
  const card = { id: 5, name: "Ari", rating: 81, position: "ST", owned: true };
  const l = {
    copy: "one",
    localId: 5,
    tradeable: true,
    locked: false,
    providerId: 9,
  };
  const links = [l, { ...l, copy: "two", tradeable: false }];
  const provider = [{ ...card, id: 9, nation: "North" }];
  assert.throws(() => inventory([card], links, []));
  assert.throws(() =>
    inventory([card], links, [{ ...provider[0], name: "Other" }]),
  );
  assert.ok(
    inventory([{ ...card, locked: true }], links, provider).every(
      (p) => p.locked,
    ),
  );
  const pool = inventory([card], links, provider);
  assert.equal(pool[0].nation, "North");
  assert.equal(
    plan({ size: 2, rules: [], unparsed: [] }, pool).candidate,
    null,
  );
  assert.equal(
    plan({ size: 1, rules: [], unparsed: [] }, pool).candidate.items[0].copy,
    "two",
  );
});
async function setup(t) {
  mkdirSync(".local", { recursive: true });
  const file = mkdtempSync(".local/sbc-") + "/club";
  return async () => {
    const server = createApp(file).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    t.after(() => server.close());
    const url = "http://127.0.0.1:" + server.address().port + "/";
    async function api(route, body, status = 200) {
      const res = await fetch(
        url + "api/" + route,
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      );
      const data = await res.json();
      assert.equal(res.status, status, data.error);
      return data;
    }
    return { api, url };
  };
}
test("manual import, expiry, copy locks and minimum spend persist across restart", async (t) => {
  const start = await setup(t),
    { api } = await start();
  const csv =
    "id,name,position,league,rating,price,itemScore,source,club,nation,rarity,quality\n1,A,ST,L1,80,200,,Demo,East,N1,Rare,Gold\n2,B,GK,L2,80,500,,Demo,South,N2,Base,Gold\n3,C,GK,L3,80,300,,Demo,North,N3,Base,Gold";
  await api("catalog", { csv });
  await api("import?catalog=fc27", { csv: "id,locked\n1,false" });
  const item = { copy: "a", localId: 1, locked: false, tradeable: false };
  await api("challenges/links", { items: [item] });
  await api("challenges/links", { items: [item, item] }, 400);
  const group = await api("challenges/manual", base);
  const body = { groupId: group.id, id: "derby" };
  const { api: again } = await start();
  assert.equal((await again("challenges/solve", body)).candidate, null);
  const r = await again("challenges/solve", { ...body, buy: true });
  assert.equal(r.candidate.coins, 300);
  assert.equal(r.candidate.checks.length, 5);
  await again("challenges/links", { items: [{ ...item, locked: true }] });
  await again("challenges/links", { items: [item] });
  assert.equal(
    (await again("challenges/solve", { ...body, buy: true })).candidate,
    null,
  );
  await again("challenges/manual", {
    ...base,
    expiresAt: "2020-01-01T00:00:00Z",
  });
  await again("challenges/solve", body, 400);
});
test("Marquee Matchups UI exposes four fictional segments and a zero-spend draft", async (t) => {
  const start = await setup(t),
    { url, api } = await start();
  const fixture = (await api("challenges")).groups[0];
  for (const c of fixture.challenges) {
    const draft = await api("challenges/solve", {
      groupId: fixture.id,
      id: c.id,
    });
    assert.equal(draft.candidate.coins, 0);
    assert.equal(draft.verified, false);
  }
  const dom = await JSDOM.fromURL(url, {
    resources: "usable",
    runScripts: "dangerously",
    beforeParse(w) {
      w.fetch = (p, o) => fetch(new URL(p, url), o);
    },
  });
  t.after(() => dom.window.close());
  const d = dom.window.document;
  async function wait(fn) {
    for (let i = 0; i < 150; i++) {
      if (fn()) return;
      await delay(25);
    }
    assert.fail("UI timeout");
  }
  await wait(() => d.querySelector("header button"));
  d.querySelector("header button").click();
  await wait(() => d.querySelectorAll(".segment").length === 4);
  assert.match(d.body.textContent, /Fictional/);
  d.querySelector(".segment button").click();
  await wait(() => d.body.textContent.includes("0 additional coins"));
  assert.match(d.body.textContent, /Chemistry and formation unchecked/);
});
