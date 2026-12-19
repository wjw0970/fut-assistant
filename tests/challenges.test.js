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
      assert.equal(res.status, status, data?.error);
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
  const item = {
    eligibility: "eligible",
    copy: "a",
    localId: 1,
    locked: false,
    tradeable: false,
  };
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
  d.querySelector(".groupPlanner button").click();
  await wait(() => d.querySelectorAll(".squad").length === 4);
  assert.equal(d.querySelectorAll(".squad .row").length, 44);
  assert.match(
    d.querySelector(".groupResult").textContent,
    /Optimal within the model/,
  );
  assert.match(
    d.querySelector(".groupResult").textContent,
    /Unverified in game/,
  );

  d.querySelector(".segment button").click();
  await wait(() =>
    d.querySelector(".segment").textContent.includes("0 additional coins"),
  );
  assert.match(d.body.textContent, /Chemistry and formation unchecked/);
});

test("one-file physical inventory merge and persisted solve-all respect both lock layers", async (t) => {
  const start = await setup(t);
  const { api } = await start();
  const csv =
    "id,name,position,league,rating,price,itemScore,source,club,nation,rarity,quality,alternates,chemType,identity\n1,Fictional,ST,Demo,80,500,,Practice,West,North,Hero,Gold,CM,hero,first";
  await api("catalog", { csv });
  const group = await api("challenges/manual", {
    id: "four",
    name: "Practice",
    challenges: Array.from({ length: 4 }, (_, i) => ({
      id: "c" + i,
      name: "Part " + i,
      size: 1,
      slots: ["CM"],
      rules: [{ field: "chemistry", op: "exact", value: 3 }],
    })),
  });
  const body = { groupId: group.id };
  const rows =
    "id,copy,tradeable,locked,eligibility\n1,a,false,false,eligible\n1,b,false,false,eligible\n1,c,false,false,eligible\n1,d,true,true,eligible";
  await api(
    "challenges/copies",
    { csv: rows + "\n2,bad,true,false,eligible" },
    400,
  );
  await api("challenges/copies", { csv: rows });
  await api("challenges/copies", {
    csv: rows.replace("true,true", "true,false"),
  });
  assert.equal((await api("challenges/solve-all", body)).status, "no-match");
  await api("challenges/copies", { csv: rows + "\n1,e,false,false,eligible" });
  const { api: next } = await start();
  const r = await next("challenges/solve-all", body);
  assert.equal(r.status, "optimal");
  assert.deepEqual(r.squads.map((s) => s.items[0].copy).sort(), [
    "a",
    "b",
    "c",
    "e",
  ]);
  await next("import?catalog=fc27", { csv: "id,locked\n1,true" });
  await next("challenges/copies", { csv: rows });
  assert.equal((await next("challenges/solve-all", body)).status, "no-match");
});

import { batchHeader } from "../api/batch.js";
const shape = "GK LB CB CB RB LM CM CM RM ST ST".split(" ");
const batch = [
  batchHeader,
  ...shape.map((pos, i) =>
    [
      i + 1,
      "Synthetic " + i,
      pos,
      "League",
      80,
      "Club",
      "Nation",
      "Rare",
      "Gold",
      "",
      "standard",
      "person" + i,
      "Original",
      "item" + i,
      false,
      i === 0,
      "eligible",
    ].join(","),
  ),
].join("\n");
const extra =
  "1,Synthetic 0,GK,League,80,Club,Nation,Rare,Gold,,standard,person0,Original,spare,true,false,eligible";
const single = {
  id: "one",
  name: "Synthetic test",
  challenges: [
    {
      id: "a",
      name: "One",
      size: 11,
      rules: [
        { field: "chemistry", op: "exact", value: 33 },
        { field: "rating", op: "min", value: 80 },
      ],
    },
  ],
};
test("reviewed batch previews without writes, rejects conflicts and reserves exact versions after restart", async (t) => {
  const start = await setup(t),
    { api } = await start();
  const merge = async (csv, commit = true, status = 200) => {
    const report = await api("challenges/batch", { csv }, status);
    if (!commit || status !== 200) return report;
    return api("challenges/batch", { csv, commit, revision: report.revision });
  };
  assert.equal((await merge(batch, false)).locked, 1);
  assert.equal((await api("players?catalog=fc27")).length, 0);
  await merge(batch + "\n" + extra.replace("Original", "Promo"), true, 400);
  await merge(batch + "\n" + extra.replace("spare", "item0"), true, 400);
  await merge(batch);
  assert.equal(
    (await merge(batch.replace("false,true", "false,false"))).locked,
    1,
  );
  await merge(batch.replace("Original", "Promo"), true, 400);
  await merge(batch.replace("item0,false", "item0,true"), true, 400);
  const group = await api("challenges/manual", single);
  const body = {
    groupId: group.id,
    id: "a",
    slots: { a: shape },
    reviewed: true,
  };
  const path = "challenges/validate";
  for (const patch of [
    { reviewed: false },
    { buy: true },
    { slots: { a: ["GK"] } },
  ])
    await api(path, { ...body, ...patch }, 400);
  assert.equal((await api(path, body)).status, "no-match");
  assert.equal(await api("solve?catalog=fc27", { size: 11, target: 1 }), null);
  const many = Array.from({ length: 510 }, (_, i) =>
    extra.replace("spare", "other" + i).replace("true,false", "true,true"),
  );
  const csv = [batchHeader, extra, ...many].join("\n");
  assert.equal((await merge(csv)).added, 511);
  assert.equal((await merge(csv)).added, 0);
  const { api: again } = await start();
  const result = await again(path, body);
  assert.equal(result.verified, false);
  assert.equal(result.coins, 0);
  const squad = result.squads[0];
  assert.equal(squad.items[0].copy, "spare");
  assert.equal(squad.items[0].version, "Original");
  assert.equal(squad.rating, 80);
  assert.equal(squad.chemistry, 33);
  await again("import?catalog=fc27", { csv: "id,locked\n1,true" });
  assert.equal((await again(path, body)).status, "no-match");
});
test("built review UI imports copies and flags a game mismatch", async (t) => {
  const start = await setup(t),
    { url, api } = await start();
  await api("challenges/manual", single);
  const dom = await JSDOM.fromURL(url, {
    resources: "usable",
    runScripts: "dangerously",
    beforeParse(w) {
      w.fetch = (p, o) => fetch(new URL(p, url), o);
    },
  });
  t.after(() => dom.window.close());
  const w = dom.window,
    d = w.document,
    find = (s) => d.querySelector(s);
  async function until(fn) {
    for (let i = 0; i < 150; i++) {
      if (fn()) return;
      await delay(25);
    }
    assert.fail("UI timeout " + d.body.textContent.slice(-500));
  }
  await until(() => find("header button"));
  find("header button").click();
  await until(() => find(".segment"));
  const input = find('[aria-label="Preview inventory"]');
  Object.defineProperty(input, "files", {
    value: [{ text: async () => batch + "\n" + extra }],
  });
  input.dispatchEvent(new w.Event("change", { bubbles: true }));
  await until(() => find("section article button"));
  assert.match(d.body.textContent, /12 new · 0 retire/);
  assert.match(d.body.textContent, /ID 1 × 2/);
  find("section article button").click();
  await until(() => d.body.textContent.includes("Saved · 12"));
  const slots = find('[aria-label="Game slots"]');
  Object.getOwnPropertyDescriptor(
    w.HTMLInputElement.prototype,
    "value",
  ).set.call(slots, shape.join(" "));
  slots.dispatchEvent(new w.Event("input", { bubbles: true }));
  await delay(25);
  find(".segment input[type=checkbox]").click();
  await delay(25);
  find(".segment button").click();
  await until(() => find('[aria-label="Game eligibility"]'));
  const eligibility = find('[aria-label="Game eligibility"]');
  eligibility.value = "no";
  eligibility.dispatchEvent(new w.Event("change", { bubbles: true }));
  await until(() => d.body.textContent.includes("Mismatch · eligibility"));
});

test("local reconciliation holds unknowns, excludes unusable items and retires only explicit IDs", async (t) => {
  const start = await setup(t);
  const { api } = await start();
  const route = "challenges/batch";
  async function apply(csv) {
    const preview = await api(route, { csv });
    const saved = await api(route, {
      csv,
      commit: true,
      revision: preview.revision,
    });
    assert.deepEqual(saved, preview);
    return saved;
  }
  const row = (id, status) =>
    extra.replace("spare", id).replace("eligible", status);
  const csv = [
    batchHeader,
    ...["loan", "concept", "time-limited", "ineligible", "unknown", ""].map(
      (s, i) => row("copy" + i, s),
    ),
  ].join("\n");
  const initial = await apply(csv);
  assert.deepEqual(initial.review, ["copy4", "copy5"]);
  assert.equal(initial.excluded.length, 4);
  assert.equal(initial.total, 5);
  const group = await api("challenges/manual", {
    id: "test",
    name: "Synthetic",
    challenges: [
      {
        id: "one",
        name: "One",
        size: 1,
        rules: [{ field: "chemistry", op: "min", value: 0 }],
      },
    ],
  });
  const body = {
    groupId: group.id,
    id: "one",
    slots: { one: ["GK"] },
    reviewed: true,
  };
  const validate = "challenges/validate";
  assert.equal((await api(validate, body)).status, "no-match");
  assert.equal(await api("solve?catalog=fc27", { size: 1, target: 1 }), null);
  const partial = batchHeader + "\n" + extra;
  const before = await api(route, { csv: partial });
  assert.equal(before.missing.length, 5);
  assert.deepEqual(before.duplicates, [[1, 6]]);
  assert.deepEqual((await apply(partial)).addedIds, ["spare"]);
  await api(
    route,
    { csv: partial, commit: true, revision: before.revision },
    400,
  );
  assert.equal((await apply(partial)).added, 0);
  assert.equal((await api(validate, body)).squads[0].items[0].copy, "spare");
  const retired = partial.replace("false,eligible", "false,removed");
  assert.deepEqual((await apply(retired)).removed, ["spare"]);
  assert.equal((await apply(retired)).total, 5);
  await api(route, { csv: partial }, 400);
  await api(route, { csv: retired.replace("spare", "bad") }, 400);
  const { api: again } = await start();
  assert.equal((await again(validate, body)).status, "no-match");
  await again("import?catalog=fc27", { csv: "id,locked\n1,true" });
  const allGone = csv
    .split("\n")
    .filter((line) => !line.endsWith(",concept"))
    .map((line, i) =>
      i ? line.slice(0, line.lastIndexOf(",") + 1) + "removed" : line,
    )
    .join("\n");
  const report = await again(route, { csv: allGone });
  assert.equal(report.removed.length, 5);
  await again(route, { csv: allGone, commit: true, revision: report.revision });
  assert.equal((await again("players?catalog=fc27"))[0].owned, false);
  const replacement = partial.replace("spare", "replacement");
  const latest = await again(route, { csv: replacement });
  assert.equal(latest.locked, 1);
  await again(route, {
    csv: replacement,
    commit: true,
    revision: latest.revision,
  });
  assert.equal((await again("players?catalog=fc27"))[0].locked, true);
  assert.equal((await again(validate, body)).status, "no-match");
});
