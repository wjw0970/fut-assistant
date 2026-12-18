import { positions, specialTypes } from "./chemistry.js";
import { check, estimate } from "./core.js";
const dimensions = [
  "club",
  "nation",
  "league",
  "rarity",
  "quality",
  "position",
];
const operations = ["min", "max", "exact"];
const label = (s) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= 160;
const number = (v, n) => Number.isInteger(v) && v >= 0 && v <= n;
const list = (v) => Array.isArray(v) && v.every(label);
const validId = (v) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
const countFields = ["club", "nation", "league"];
const levels = ["Bronze", "Silver", "Gold"];
export function manualGroup(input) {
  check(
    input &&
      label(input.name) &&
      validId(input.id) &&
      Array.isArray(input.challenges) &&
      input.challenges.length > 0 &&
      input.challenges.length <= 32,
    "Expected a named group with id and challenges",
  );
  function info(x) {
    check(
      x &&
        validId(x.id) &&
        label(x.name) &&
        list(x.rewards ?? []) &&
        (!x.expiresAt ||
          (typeof x.expiresAt === "string" &&
            /T.*(Z|[+-]\d\d:\d\d)$/.test(x.expiresAt) &&
            Number.isFinite(Date.parse(x.expiresAt)))),
      "Check IDs, rewards and ISO expiration dates",
    );
    return {
      id: x.id,
      name: x.name,
      rewards: x.rewards ?? [],
      expiresAt: x.expiresAt || null,
    };
  }
  const ids = new Set();
  return {
    ...info(input),
    source: "Manual · unverified",
    id: "manual-" + input.id,
    challenges: input.challenges.map((c) => {
      const meta = info(c);
      check(
        !ids.has(c.id) &&
          number(c.size, 11) &&
          c.size > 0 &&
          (!c.formation || label(c.formation)) &&
          (c.slots === undefined ||
            (Array.isArray(c.slots) &&
              c.slots.length === c.size &&
              c.slots.every((x) => positions.includes(x)))) &&
          Array.isArray(c.rules) &&
          c.rules.length <= 32,
        "Check unique segment IDs, size 1–11, formation and rules",
      );
      ids.add(c.id);
      for (const r of c.rules) {
        check(
          r &&
            operations.includes(r.op) &&
            number(
              r.value,
              r.field === "rating" ? 99 : r.field === "chemistry" ? 33 : c.size,
            ),
          "Expected min, max or exact and an integer value",
        );
        if (["chemistry", "rating"].includes(r.field)) {
          check(!r.mode && !r.values);
          continue;
        }
        check(dimensions.includes(r.field), "Unsupported requirement field");
        if (["same", "distinct"].includes(r.mode))
          check(countFields.includes(r.field) && !r.values);
        else
          check(
            (!r.mode || r.mode === "count") &&
              list(r.values) &&
              r.values.length,
            "Provide allowed values for a player count",
          );
      }
      return {
        ...meta,
        size: c.size,
        slots: c.slots,
        formation: c.formation || null,
        rules: c.rules,
        unparsed: [],
      };
    }),
  };
}
const opOf = (x) => ({ "Min.": "min", "Max.": "max", Exactly: "exact" })[x];
export function parseRule(text) {
  let m = text.match(
    /^(Team rating|Chemistry|Nations|Clubs|Leagues|Same club|Same nation|Same league): (Min\.|Max\.|Exactly) (\d+)(?: players?)?$/,
  );
  if (m) {
    const [_, key, op, n] = m;
    const field =
      key === "Team rating"
        ? "rating"
        : key.toLowerCase().replace(/^same |s$/g, "");
    const mode = key.startsWith("Same")
      ? "same"
      : key.endsWith("s")
        ? "distinct"
        : undefined;
    return { field, mode, op: opOf(op), value: +n };
  }
  m = text.match(
    /^(Club|League|Nation): (Min\.|Max\.|Exactly) (\d+) players? from (.+)$/,
  );
  if (m)
    return {
      field: m[1].toLowerCase(),
      op: opOf(m[2]),
      value: +m[3],
      values: m[4].split(" or "),
    };
  m = text.match(
    /^Quality: (Min\.|Max\.|Exactly) (\d+) (Gold|Silver|Bronze) players?$/,
  );
  if (m)
    return { field: "quality", op: opOf(m[1]), value: +m[2], values: [m[3]] };
  m = text.match(
    /^Quality: (?:Min\. (Gold|Silver|Bronze)|(Gold|Silver|Bronze) only)$/,
  );
  if (m)
    return {
      field: "quality",
      op: "max",
      value: 0,
      values: m[1]
        ? levels.slice(0, levels.indexOf(m[1]))
        : levels.filter((x) => x !== m[2]),
    };
  return null;
}
function rewards(item) {
  return (item.rewards ?? []).map((r) =>
    typeof r === "string"
      ? r
      : [r.count, r.name || r.type, r.untradeable ? "(untradeable)" : ""]
          .filter(Boolean)
          .join(" "),
  );
}
export function liveGroup(g) {
  return {
    id: "live-" + g.id,
    source: "DataFluxor snapshot",
    name: g.name,
    expiresAt: g.expires_at,
    rewards: rewards(g),
    challenges: (g.challenges ?? []).map((c) => {
      const raw = c.requirements ?? [],
        rules = [],
        unparsed = [];
      let size = c.players || null;
      for (const s of raw) {
        if (/^Players: \d+$/.test(s)) {
          size = Number(s.slice(9));
          continue;
        }
        const r = parseRule(s);
        if (r) rules.push(r);
        else unparsed.push(s);
      }
      if (c.min_rating && !rules.some((r) => r.field === "rating"))
        rules.push({ field: "rating", op: "min", value: c.min_rating });
      if (!raw.length) unparsed.push("Missing requirements");
      if (c.type !== "OPEN_CHALLENGE" || c.score_required || g.score_required)
        unparsed.push(
          "Unsupported format or Item Score target " +
            (c.score_required || g.score_required || ""),
        );
      return {
        id: String(c.id),
        name: c.name,
        size,
        formation: c.formation || null,
        expiresAt: c.expires_at || null,
        rewards: rewards(c),
        rules,
        raw,
        unparsed,
      };
    }),
  };
}

// A local CSV ID is never implicitly a provider ID. Each linked copy has its own lock.
export function inventory(players, links, catalog) {
  const fold = (x) =>
    x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

  const byId = new Map(players.map((c) => [c.id, c]));
  const byProvider = new Map(catalog.map((c) => [c.id, c]));
  const linked = new Set(),
    copies = new Set();
  const result = links.map((l) => {
    check(
      l &&
        validId(l.copy) &&
        !copies.has(l.copy) &&
        Number.isSafeInteger(l.localId) &&
        typeof l.locked === "boolean" &&
        typeof l.tradeable === "boolean",
      "Invalid copy metadata",
    );
    copies.add(l.copy);
    const base = byId.get(l.localId);
    check(base?.owned, "Link only owned imported IDs");
    const card = l.providerId == null ? null : byProvider.get(l.providerId);
    check(
      l.providerId == null ||
        (card &&
          fold(card.name) === fold(base.name) &&
          card.rating === base.rating &&
          card.position === base.position),
      "Unknown card or name, position or rating mismatch",
    );
    check(!l.quality || levels.includes(l.quality));
    for (const k of ["nation", "club", "rarity", "identity"])
      check(l[k] === undefined || label(l[k]));
    check(
      l.alternates === undefined ||
        (Array.isArray(l.alternates) &&
          l.alternates.every((x) => positions.includes(x))),
      "Invalid alternate positions",
    );
    check(
      l.chemType === undefined || specialTypes.includes(l.chemType),
      "Unsupported chemistry type",
    );
    linked.add(base.id);
    return {
      ...base,
      club: l.club || card?.club || base.club,
      nation: l.nation || card?.nation || base.nation,
      league: card?.league || base.league,
      quality: l.quality || base.quality,
      rarity: l.rarity || base.rarity,
      copy: l.copy,
      alternates: l.alternates ?? base.alternates,
      chemType: l.chemType ?? base.chemType,
      tradeable: l.tradeable,
      locked: base.locked || l.locked,
      identity: l.identity || base.identity,
      providerId: l.providerId,
    };
  });
  return [...players.filter((p) => !linked.has(p.id)), ...result];
}

export function measure(rule, squad) {
  if (rule.field === "rating") return estimate(squad.map((p) => p.rating));
  const values = squad.map((p) => p[rule.field]);
  if (rule.mode === "distinct") return new Set(values).size;
  if (rule.mode === "same")
    return Math.max(
      0,
      ...values.map((v) => values.filter((x) => x === v).length),
    );
  return values.filter((v) => rule.values.includes(v)).length;
}
export function plan(c, players, size = c.size, buy = false) {
  check(
    number(size, 11) && size > 0 && (!c.size || size === c.size),
    "Confirm a squad size from 1 to 11",
  );
  check(
    !c.unparsed.length,
    "Unsupported or missing rules. Supply a reviewed manual challenge.",
  );
  const rules = c.rules.filter((r) => r.field !== "chemistry");
  check(
    size === 11 || !rules.some((r) => r.field === "rating"),
    "Rating estimate supports 11 cards only",
  );
  const available = players.filter(
    (p) =>
      !p.locked &&
      (p.owned || (buy && Number.isSafeInteger(p.price) && p.price > 0)),
  );
  const cost = (p) => (p.owned ? 0 : p.price);
  // Bring required named players forward so scarce matches are tried early.
  const preferred = rules.filter(
    (r) => r.values && r.op !== "max" && r.value > 0,
  );
  const priority = (p) =>
    preferred.filter((r) => r.values.includes(p[r.field])).length;
  const pool = available
    .filter((p) =>
      rules.every((r) =>
        r.field === "rating" ? Number.isInteger(p.rating) : !!p[r.field],
      ),
    )
    .sort(
      (a, b) =>
        cost(a) - cost(b) ||
        priority(b) - priority(a) ||
        Number(a.tradeable === true) - Number(b.tradeable === true) ||
        a.price - b.price,
    );
  const impossible = preferred.some(
    (r) => pool.filter((p) => r.values.includes(p[r.field])).length < r.value,
  );
  const selected = [],
    ids = new Set(),
    people = new Set();
  let best = null,
    work = 0;
  const limit = 50000;
  function visit(start, spent) {
    if (++work > limit || spent >= (best?.coins ?? Infinity)) return;
    const left = size - selected.length;
    for (const r of rules) {
      if (r.field === "rating" && left) continue;
      const value = measure(r, selected);
      if (
        (r.op !== "min" && value > r.value) ||
        (r.op !== "max" && value + left < r.value)
      )
        return;
    }
    if (!left) {
      best = {
        coins: spent,
        items: selected.map((p) => ({
          name: p.name,
          id: p.id,
          copy: p.copy,
          tradeable: p.tradeable,
          owned: p.owned,
          coins: cost(p),
        })),
        checks: rules.map((r) => ({ ...r, actual: measure(r, selected) })),
      };
      return;
    }
    for (let i = start; i <= pool.length - left && work < limit; i++) {
      const p = pool[i],
        identity = (p.identity || p.name)
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .toLowerCase()
          .trim();
      if (spent + cost(p) >= (best?.coins ?? Infinity)) break;
      if (ids.has(p.id) || people.has(identity)) {
        work++;
        continue;
      }
      ids.add(p.id);
      people.add(identity);
      selected.push(p);
      visit(i + 1, spent + cost(p));
      selected.pop();
      people.delete(identity);
      ids.delete(p.id);
    }
  }
  if (!impossible) visit(0, 0);
  return {
    candidate: best,
    incomplete: work >= limit,
    excluded: available.length - pool.length,
    verified: false,
    warnings: [
      "Chemistry and formation unchecked. Rating is an estimate. Verify eligibility in game.",
      "Single challenge only. Copies are not reserved across challenges.",
    ],
  };
}
