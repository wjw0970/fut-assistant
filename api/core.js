import { parse } from "csv-parse/sync";
export function check(ok, message = "Invalid request") {
  if (!ok) throw Object.assign(new Error(message), { status: 400 });
}
export function importClub(csv, club, players) {
  check(typeof csv === "string", "Expected CSV text");
  let rows;
  try {
    rows = parse(csv, { bom: true, trim: true, skip_empty_lines: true });
  } catch {
    check(false, "Malformed CSV");
  }
  check(
    rows.length > 1 && JSON.stringify(rows.shift()) === '["id","locked"]',
    "Expected id,locked header and data",
  );
  const next = { ...club },
    seen = new Set();
  const ids = new Set(players.map((p) => String(p.id)));
  for (const [id, value] of rows) {
    check(ids.has(id) && !seen.has(id), "Unknown or duplicate ID");
    check(["true", "false"].includes(value), "Use true or false for locked");
    seen.add(id);
    next[id] = club[id] === true || value === "true";
  }
  return next;
}
export function estimate(ratings) {
  const sum = ratings.reduce((a, b) => a + b, 0);
  const correction = ratings.reduce((a, r) => a + Math.max(0, 11 * r - sum), 0);
  return Math.floor((11 * sum + correction + 5) / 121);
}
export function solve(players, { size, target, mode = "average" }) {
  const points = mode === "score",
    adjusted = mode === "traditional";
  check(
    ["score", "traditional", "average"].includes(mode) &&
      Number.isInteger(target) &&
      target >= 1 &&
      target <= (points ? 10000000 : 99),
    "Invalid mode or target",
  );
  check(
    points ||
      (Number.isInteger(size) &&
        size >= 1 &&
        size <= 11 &&
        (!adjusted || size === 11)),
    "Select 11 for traditional or 1–11 for average",
  );
  let pool = players.filter(
    (p) => p.owned && !p.locked && (!points || p.itemScore),
  );
  if (points) {
    check(pool.length > 0, "No unlocked cards with Item Scores");
    check(pool.length <= 200, "Select at most 200 unlocked scored cards");
  } else {
    // Equal-rated cards are interchangeable. Only the cheapest size can matter.
    const counts = new Map();
    pool.sort((a, b) => b.rating - a.rating || a.price - b.price);
    pool = pool.filter((p) => {
      const n = counts.get(p.rating) || 0;
      counts.set(p.rating, n + 1);
      return n < size;
    });
  }
  let work = 0,
    best = null;
  // Positive excess equals the maximum prefix excess in descending OVR order.
  // Try every prefix length. For each length the objective is additive.
  for (let prefix = 0; prefix < (adjusted ? 11 : 1); prefix++) {
    const goal = points ? target : adjusted ? 121 * target - 5 : size * target;
    const rows = points ? 0 : size;
    const dp = Array.from({ length: rows + 1 }, () => new Map());
    dp[0].set(0, { cost: 0, players: [] });
    for (const p of pool) {
      for (let k = rows; k >= (points ? 0 : 1); k--) {
        const from = points ? [...dp[0]] : dp[k - 1];
        const gain = points
          ? p.itemScore
          : adjusted
            ? p.rating * (11 - prefix + (k <= prefix ? 11 : 0))
            : p.rating;
        for (const [sum, s] of from) {
          check(
            ++work < 15000000,
            "Search limit reached. Reduce the unlocked card pool.",
          );
          const key = Math.min(goal, sum + gain),
            cost = s.cost + p.price;
          if (
            cost >= (best?.cost ?? Infinity) ||
            cost >= (dp[k].get(key)?.cost ?? Infinity)
          )
            continue;
          const entry = { cost, players: [...s.players, p] };
          dp[k].set(key, entry);
          if (key === goal && k === rows) best = entry;
        }
        check(
          dp[k].size <= 50000,
          "Too many distinct scores. Reduce the unlocked card pool.",
        );
      }
    }
  }
  if (!best) return null;
  const ratings = best.players.map((p) => p.rating);
  const value = points
    ? best.players.reduce((s, p) => s + p.itemScore, 0)
    : adjusted
      ? estimate(ratings)
      : ratings.reduce((a, b) => a + b, 0) / size;
  return { ...best, value, mode };
}
