import test from "node:test";
import assert from "node:assert/strict";
import { chemistry } from "../api/chemistry.js";
import { manualGroup } from "../api/challenges.js";
import { mergeCatalog } from "../api/catalog.js";
import { solveGroup, practice } from "../api/group.js";
import { readFileSync } from "node:fs";
const practiceGroup = manualGroup(
  JSON.parse(readFileSync("marquee-demo.json")),
);
const player = (id, position = "ST", extra = {}) => ({
  id,
  position,
  owned: true,
  name: "Item " + id,
  club: "C" + id,
  nation: "N" + id,
  league: "L" + id,
  tradeable: false,
  rating: 80,
  ...extra,
});
test("FC 27 standard thresholds include self and cap at three", () => {
  for (const [field, expected] of Object.entries({
    club: [0, 1, 1, 2, 2, 2, 3, 3],
    league: [0, 0, 1, 1, 2, 2, 2, 3],
    nation: [0, 1, 1, 1, 2, 2, 2, 3],
  }))
    for (const [i, value] of expected.entries()) {
      const team = Array.from({ length: i + 1 }, (_, j) =>
        player(j, "ST", { [field]: "shared" }),
      );
      assert.equal(
        chemistry(
          team,
          team.map((p) => p.position),
        ).total,
        value * team.length,
      );
    }
  const team = Array(11).fill(player(1));
  assert.equal(
    chemistry(
      team,
      team.map((p) => p.position),
    ).total,
    33,
  );
});
test("FC 27 ICON, Hero, Hall of FUT and position eligibility", () => {
  const a = player(1),
    b = player(2, "ST", { league: a.league });
  const slots = ["ST", "ST", "CM"];
  for (const chemType of ["icon", "hero", "hall"]) {
    const star = player(3, "CAM", {
      chemType,
      nation: a.nation,
      league: chemType === "icon" ? "icons" : a.league,
    });
    assert.deepEqual(chemistry([a, b, star], slots).individual, [0, 0, 0]);
    star.alternates = ["CM"];
    assert.deepEqual(chemistry([a, b, star], slots).individual, [2, 1, 3]);
    assert.deepEqual(chemistry([b, star], ["ST", "CM"]).individual, [0, 3]);
  }
  const icon = player(4, "ST", { rarity: "Icon" });
  assert.equal(chemistry([a, b, icon], ["ST", "ST", "ST"]).total, 5);
});
function group(...slots) {
  return manualGroup({
    id: "cup",
    name: "Cup",
    challenges: slots.map((position, i) => ({
      id: "c" + i,
      name: "Test " + i,
      size: 1,
      slots: [position],
      rules: [],
    })),
  });
}
const cup = group("ST", "CM", "GK", "CB");
const options = [
  player(1, "ST", { alternates: ["CM"] }),
  player(2, "ST", { owned: false, price: 200 }),
  player(3, "CM", { owned: false, price: 900 }),
  player(4, "GK"),
  player(5, "CB"),
];
test("joint plan saves the flexible owned player for the expensive segment", () => {
  assert.equal(solveGroup(cup, options).status, "no-match");
  const r = solveGroup(cup, options, { buy: true });
  assert.equal(r.status, "optimal");
  assert.equal(r.coins, 200);
  assert.deepEqual(
    r.squads.map((s) => s.items[0].id),
    [2, 1, 4, 5],
  );
  assert.equal(r.purchases.length, 1);
  assert.equal(r.verified, false);
  assert.equal(
    solveGroup(cup, options, { buy: true }, { steps: 1, ms: 1000 }).status,
    "incomplete",
  );
  const limited = solveGroup(
    cup,
    options,
    { buy: true },
    { steps: 5, ms: 1000 },
  );
  assert.equal(limited.status, "feasible");
  assert.equal(limited.coins, 900);
});
test("physical duplicates, lock protection and tradeability tie break", () => {
  const copies = ["first", "second", "third", "fourth", "fifth"].map(
    (copy, i) => player(1, "ST", { copy, locked: i === 4, tradeable: i === 0 }),
  );
  const four = group("ST", "ST", "ST", "ST");
  const r = solveGroup(four, copies);
  assert.equal(new Set(r.squads.map((s) => s.items[0].copy)).size, 4);
  assert.equal(solveGroup(four, copies.slice(1)).status, "no-match");
  const preferred = solveGroup(four, [...copies, player(8)]);
  assert.ok(preferred.squads.every((s) => !s.items[0].tradeable));
  assert.equal(
    solveGroup(four, [player(6, "ST", { owned: false, price: 250 })], {
      buy: true,
    }).coins,
    1000,
  );
});
test("FC 27 extended CSV supports precise identities and special types", () => {
  const header =
    "id,name,position,league,rating,price,itemScore,source,club,nation,rarity,quality,alternates,chemType,identity";
  const sample =
    header +
    "\n1,Example,ST,Demo,80,300,,Fixture,A,B,Hero,Gold,CM|CAM,hero,one";
  const [card] = mergeCatalog(sample, []);
  assert.deepEqual(card.alternates, ["CM", "CAM"]);
  assert.equal(card.identity, "one");
  assert.equal(card.chemType, "hero");
  assert.throws(() => mergeCatalog(sample.replace("CM|CAM", "Unknown"), []));
});
test("four full squads validate and missing slots or impossible chemistry fail closed", () => {
  const g = structuredClone(practiceGroup),
    cards = practice(g);
  const r = solveGroup(g, cards);
  assert.equal(r.status, "optimal");
  assert.equal(
    new Set(r.squads.flatMap((s) => s.items.map((p) => p.id))).size,
    44,
  );
  assert.ok(
    r.squads.every(
      (s) =>
        s.chemistry === 33 && s.rating === 80 && s.checks.every((c) => c.pass),
    ),
  );
  delete g.challenges[0].formation;
  assert.throws(() => solveGroup(g, cards), /formation/);
  const small = group("ST", "ST", "ST", "ST");
  small.challenges[0].rules = [{ field: "chemistry", op: "min", value: 1 }];
  assert.equal(
    solveGroup(
      small,
      [1, 2, 3, 4].map((n) => player(n)),
    ).status,
    "no-match",
  );
});
