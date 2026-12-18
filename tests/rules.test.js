import { estimate, solve } from "../api/core.js";
import test from "node:test";
import assert from "node:assert/strict";
test("community examples and a rounding boundary", () => {
  assert.equal(estimate([...Array(10).fill(84), 90]), 85);
  assert.equal(estimate(Array(11).fill(82)), 82);
  assert.equal(estimate([91, 91, 90, 90, ...Array(7).fill(77)]), 85);
  // 9 x 84 plus 86 and 88 gives 930 + 54/11 = 934.909...
  assert.equal(estimate([...Array(9).fill(84), 86, 88]), 85);
});
test("traditional optimum matches exhaustive 11 of 14 enumeration", () => {
  const pool = Array.from({ length: 14 }, (_, i) => ({
    id: i,
    rating: 75 + i,
    price: i * i + 1,
    owned: true,
  }));
  for (let target = 80; target <= 86; target++) {
    let min = Infinity;
    for (let i = 0; i < 14; i++)
      for (let j = 0; j < i; j++)
        for (let k = 0; k < j; k++) {
          const squad = pool.filter((p) => ![i, j, k].includes(p.id));
          const sum = squad.reduce((s, p) => s + p.rating, 0);
          const adjusted =
            sum +
            squad.reduce((s, p) => s + Math.max(0, p.rating - sum / 11), 0);
          if (Math.round(adjusted) >= 11 * target)
            min = Math.min(
              min,
              squad.reduce((s, p) => s + p.price, 0),
            );
        }
    assert.equal(
      solve(pool, { mode: "traditional", size: 11, target })?.cost ?? Infinity,
      min,
    );
  }
});
test("score mode sums supplied scores once and skips locked or unknown scores", () => {
  const cards = [4100, 830, 90, 5000, null, 5100].map((itemScore, i) => ({
    itemScore,
    price: [100, 10, 1, 1, 1, 200][i],
    locked: i === 3,
    owned: true,
  }));
  const result = solve(cards, { mode: "score", target: 5000 });
  assert.equal(result.cost, 111);
  assert.equal(result.value, 5020);
  assert.equal(solve(cards, { mode: "score", target: 11000 }), null);
});
