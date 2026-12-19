import {
  chemistry,
  eligible,
  formations,
  positions,
  typeOf,
} from "./chemistry.js";
import { check, estimate } from "./core.js";
import { measure } from "./challenges.js";
const cost = (p) => (p.owned ? 0 : p.price);
const identity = (p) =>
  (p.identity || p.name)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
const key = (p) => (p.copy ? "copy:" + p.copy : "local:" + p.id);
const penalty = (p) => Number(p.owned && p.tradeable !== false);
function passes(r, actual) {
  return r.op === "exact"
    ? actual === r.value
    : r.op === "min"
      ? actual >= r.value
      : actual <= r.value;
}
function slotsFor(c, inputs) {
  const slots =
    c.slots ??
    (Object.hasOwn(inputs, c.id) ? inputs[c.id] : undefined) ??
    (Object.hasOwn(formations, c.formation)
      ? formations[c.formation].split(" ")
      : undefined);
  check(
    Array.isArray(slots) &&
      slots.length === (c.size || 11) &&
      slots.every((s) => positions.includes(s)),
    "Confirm the formation slots for " + c.name,
  );
  check(!c.unparsed.length, "Unsupported rules in " + c.name);
  check(
    slots.length === 11 || !c.rules.some((r) => r.field === "rating"),
    "Rating requires eleven slots",
  );
  return slots;
}
function evaluate(c, slots, lineup) {
  const chem = chemistry(lineup, slots);
  const rating =
    lineup.length === 11 ? estimate(lineup.map((p) => p.rating)) : null;
  const placed = lineup.map((p, i) => ({ ...p, position: slots[i] }));
  const checks = c.rules.map((r) => {
    const actual =
      r.field === "chemistry"
        ? chem.total
        : r.field === "rating"
          ? rating
          : measure(r, placed);
    return { ...r, actual, pass: passes(r, actual) };
  });
  if (checks.some((r) => !r.pass)) return null;
  return {
    name: c.name,
    formation:
      Object.keys(formations).find((k) => formations[k] === slots.join(" ")) ??
      "Custom slots",
    rating,
    chemistry: chem.total,
    checks,
    items: lineup.map((p, i) => ({
      slot: slots[i],
      id: p.id,
      name: p.name,
      rating: p.rating,
      version: p.version ?? p.rarity,
      copy: p.copy,
      owned: p.owned,
      tradeable: p.tradeable,
      coins: cost(p),
      chemistry: chem.individual[i],
    })),
  };
}
// Minimize total additional coins, then minimize owned items of tradeable/unknown status.
// A search state spans every segment. Only the per-squad identity sets reset.
export function solveGroup(
  group,
  players,
  { slots = {}, buy = false } = {},
  budget = { ms: 1200, steps: 180000 },
) {
  const start = performance.now();
  check(
    [1, 4].includes(group.challenges.length),
    "Select one or four segments",
  );
  check(slots && typeof slots === "object" && typeof buy === "boolean");
  const usable = players.filter(
    (p) =>
      !p.locked &&
      (p.owned || (buy && Number.isSafeInteger(p.price) && p.price > 0)),
  );
  const missing = new Set();
  const parts = group.challenges
    .map((c, index) => {
      const shape = slotsFor(c, slots);
      const chem = c.rules.some((r) => r.field === "chemistry");
      const fields = c.rules
        .filter((r) => !["chemistry", "position"].includes(r.field))
        .map((r) => r.field);
      const priorities = c.rules.filter(
        (r) => r.values && r.op !== "max" && r.value,
      );
      const pool = usable.filter((p) => {
        const complete =
          fields.every((f) => p[f] != null && p[f] !== "") &&
          (!chem ||
            (p.nation &&
              (typeOf(p) === "icon" ||
                (p.league && (typeOf(p) !== "standard" || p.club)))));
        if (!complete) missing.add(key(p));
        return complete;
      });
      const ranked = pool
        .map((p) => ({
          p,
          score: priorities.filter((r) => r.values.includes(p[r.field])).length,
        }))
        .sort(
          (a, b) =>
            cost(a.p) - cost(b.p) ||
            b.score - a.score ||
            penalty(a.p) - penalty(b.p),
        );
      const choices = new Map(
        [...new Set(shape)].map((s) => [
          s,
          ranked.filter((x) => eligible(x.p, s)).map((x) => x.p),
        ]),
      );
      const order = shape
        .map((slot, i) => ({ slot, i, options: choices.get(slot) }))
        .sort((a, b) => a.options.length - b.options.length);
      return {
        index,
        c,
        shape,
        order,
        pressure:
          order.reduce((n, x) => n + 1 / (1 + x.options.length), 0) +
          priorities.length,
      };
    })
    .sort((a, b) => b.pressure - a.pressure);
  const used = new Set(),
    squads = [];
  let best = null,
    steps = 0,
    cut = false;
  // A distinct untradeable can reduce the tie penalty at most once.
  const freeCopies = new Set(
    usable.filter((p) => p.owned && p.tradeable === false).map(key),
  ).size;
  function prune(coins, tie) {
    if (best?.coins === 0 && best.tie === Math.max(0, needed - freeCopies))
      return true;
    return (
      best && (coins > best.coins || (coins === best.coins && tie >= best.tie))
    );
  }
  function next(k, coins, tie) {
    if (k === parts.length) {
      best = { coins, tie, squads: squads.slice() };
      return;
    }
    const { index, c, shape, order } = parts[k];
    const counts = c.rules.filter(
      (r) => !["chemistry", "rating", "position"].includes(r.field),
    );
    const selected = [],
      names = new Set(),
      ids = new Set(),
      previous = new Map();
    function place(depth, spent, loss) {
      if (cut || prune(spent, loss)) return;
      if (depth && counts.length) {
        const partial = selected.filter(Boolean);
        for (const rule of counts) {
          const actual = measure(rule, partial);
          if (
            (rule.op !== "min" && actual > rule.value) ||
            (rule.op !== "max" && actual + order.length - depth < rule.value)
          )
            return;
        }
      }
      if (depth === order.length) {
        const result = evaluate(c, shape, selected);
        if (result) {
          squads[index] = result;
          next(k + 1, spent, loss);
        }
        return;
      }
      const { i, options, slot } = order[depth];
      // Repeated slots are interchangeable. Visit each combination once.
      const prev = previous.get(slot) ?? -1;
      for (let j = prev + 1; j < options.length; j++) {
        if (prune(spent, loss)) break;
        if (steps >= budget.steps || performance.now() - start >= budget.ms) {
          cut = true;
          return;
        }
        steps++;
        const p = options[j],
          newCost = spent + cost(p);
        if (best && newCost > best.coins) break;
        const item = key(p),
          person = identity(p);
        if ((p.owned && used.has(item)) || names.has(person) || ids.has(p.id))
          continue;
        selected[i] = p;
        names.add(person);
        ids.add(p.id);
        if (p.owned) used.add(item);
        previous.set(slot, j);
        place(depth + 1, newCost, loss + penalty(p));
        selected[i] = null;
        previous.set(slot, prev);
        if (p.owned) used.delete(item);
        names.delete(person);
        ids.delete(p.id);
        if (cut) return;
      }
    }
    place(0, coins, tie);
  }
  const gaps = parts.flatMap(({ c, order }) =>
    order.filter((x) => !x.options.length).map((x) => c.name + " · " + x.slot),
  );
  const needed = parts.reduce((n, p) => n + p.shape.length, 0);
  const supply = new Set(usable.filter((p) => p.owned).map(key)).size;
  if (supply < needed && !usable.some((p) => !p.owned))
    gaps.push(
      "Need " +
        (needed - supply) +
        " more unlocked physical items before checking positions",
    );
  if (!gaps.length) next(0, 0, 0);
  const status = best
    ? cut
      ? "feasible"
      : "optimal"
    : cut
      ? "incomplete"
      : "no-match";
  return {
    status,
    verified: false,
    elapsedMs: Math.ceil(performance.now() - start),
    steps,
    excluded: missing.size,
    gaps,
    coins: best?.coins ?? null,
    squads: best?.squads ?? [],
    purchases:
      best?.squads.flatMap((s) => s.items.filter((p) => !p.owned)) ?? [],
  };
}

// Separate 44-item fictional practice inventory. Never read or modify a personal club here.
export function practice(group) {
  return group.challenges.flatMap((c, k) =>
    slotsFor(c, {}).map((position, i) => {
      const id = 11 * k + i + 1;
      return {
        id,
        name: "Practice " + id,
        owned: true,
        tradeable: false,
        position,
        rating: 80,
        club: "Practice FC",
        nation: "Demo",
        league: ["Pacific", "Atlantic", "Northern", "Central", "Southern"][
          i % 5
        ],
      };
    }),
  );
}
