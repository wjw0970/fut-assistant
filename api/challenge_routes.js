import { statuses } from "./batch.js";
import { parse } from "csv-parse/sync";
import { solveGroup, practice } from "./group.js";
import { execFile } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { manualGroup, liveGroup, inventory, plan } from "./challenges.js";
import { check } from "./core.js";

function parseCopies(csv) {
  check(typeof csv === "string", "Expected inventory CSV");
  let rows;
  try {
    rows = parse(csv, { bom: true, trim: true, skip_empty_lines: true });
  } catch {
    check(false, "Malformed inventory CSV");
  }
  check(
    [
      '["id","copy","tradeable","locked"]',
      '["id","copy","tradeable","locked","eligibility"]',
    ].includes(JSON.stringify(rows.shift())),
    "Expected id,copy,tradeable,locked",
  );
  return rows.map(([id, copy, tradeable, locked, eligibility]) => {
    check(
      !eligibility || statuses.includes(eligibility),
      "Invalid eligibility",
    );
    check(
      /^[1-9]\d*$/.test(id) &&
        ["true", "false"].includes(tradeable) &&
        ["true", "false"].includes(locked),
      "Invalid ID or boolean",
    );
    return {
      ...(eligibility && { eligibility }),
      localId: Number(id),
      copy,
      tradeable: tradeable === "true",
      locked: locked === "true",
    };
  });
}

export function challenges(app, file, save, club, demo, addOwned) {
  const read = (suffix, otherwise) =>
    existsSync(file + suffix)
      ? JSON.parse(readFileSync(file + suffix))
      : otherwise;
  const fixture = {
    ...manualGroup(
      JSON.parse(
        readFileSync(new URL("../marquee-demo.json", import.meta.url)),
      ),
    ),
    source: "Fictional · demo club",
    id: "fixture",
  };
  async function local(action, ids = []) {
    if (!existsSync(file + ".sqlite"))
      return action === "snapshot" ? { groups: [] } : [];
    return new Promise((resolve, reject) => {
      const child = execFile(
        "python3",
        ["-B", "api/challenge_source.py", action, file + ".sqlite"],
        { timeout: 8000, maxBuffer: 8 * 1024 * 1024 },
        (err, out) => {
          if (err) return reject(err);
          try {
            resolve(JSON.parse(out));
          } catch (e) {
            reject(e);
          }
        },
      );
      child.stdin.on("error", reject);
      child.stdin.end(JSON.stringify(ids));
    });
  }
  const wrap = (fn) => (req, res, next) =>
    Promise.resolve()
      .then(() => fn(req, res))
      .catch(next);
  async function groups() {
    const data = await local("snapshot");
    const live = data.groups
      .map(liveGroup)
      .sort(
        (a, b) =>
          Number(/marquee matchups/i.test(b.name)) -
          Number(/marquee matchups/i.test(a.name)),
      );
    const active = read(".links", []).filter(
      (l) => !["removed", "concept"].includes(l.eligibility),
    );
    return {
      ...data,
      groups: [...live, ...read(".manual", []), fixture],
      copies: active.length,
      review: active
        .filter((l) => !l.eligibility || l.eligibility === "unknown")
        .map((l) => l.copy),
    };
  }
  async function pool(links) {
    const players = club();
    const owned = new Set(players.filter((p) => p.owned).map((p) => p.id));
    links = links.filter((l) => owned.has(l.localId));

    const ids = [
      ...new Set(links.map((l) => l?.providerId).filter((v) => v != null)),
    ];
    check(ids.every(Number.isSafeInteger));
    const pool = inventory(
      players,
      links,
      ids.length ? await local("linked", ids) : [],
    );
    // Keep blocked links through expansion so an implicit copy cannot replace them.
    const allowed = new Set(
      links.filter((l) => l.eligibility === "eligible").map((l) => l.copy),
    );
    return pool.map((p) =>
      (p.owned && !allowed.has(p.copy)) || (!p.owned && p.version)
        ? { ...p, locked: true }
        : p,
    );
  }
  app.get(
    "/api/challenges",
    wrap(async (req, res) => res.json(await groups())),
  );
  app.post(
    "/api/challenges/manual",
    wrap(async (req, res) => {
      const group = manualGroup(req.body);
      const next = [
        group,
        ...read(".manual", []).filter((g) => g.id !== group.id),
      ];
      save(file + ".manual", next);
      res.json(group);
    }),
  );
  app.post(
    "/api/challenges/copies",
    wrap(async (req, res) => {
      const rows = parseCopies(req.body.csv);
      const existing = new Map(read(".links", []).map((x) => [x.copy, x]));
      const catalog = new Map(club().map((x) => [x.id, x]));
      check(
        rows.length && new Set(rows.map((x) => x.copy)).size === rows.length,
        "Empty or duplicate copy IDs",
      );
      for (const row of rows) {
        const old = existing.get(row.copy);
        check(
          !catalog.get(row.localId)?.version,
          "Use reviewed batch for versioned copies",
        );
        check(!old || old.localId === row.localId, "Copy already linked");
        check(
          catalog.has(row.localId) && /^[a-zA-Z0-9_-]{1,64}$/.test(row.copy),
          "Unknown catalog ID or invalid copy",
        );
        existing.set(row.copy, {
          ...old,
          ...row,
          locked: Boolean(old?.locked || row.locked),
        });
      }
      check(existing.size <= 30000, "Maximum 30,000 linked copies");
      // Stage metadata first. A new copy remains inactive until its card is owned.
      save(file + ".links", [...existing.values()]);
      addOwned(rows.map((x) => x.localId));
      res.json({ copies: existing.size });
    }),
  );
  app.post(
    "/api/challenges/links",
    wrap(async (req, res) => {
      const { items } = req.body;
      check(
        Array.isArray(items) && items.length > 0 && items.length <= 500,
        "Expected items array",
      );
      const owned = new Set(
        club()
          .filter((p) => p.owned)
          .map((p) => p.id),
      );
      check(
        items.every((l) => owned.has(l?.localId)),
        "Link only owned imported IDs",
      );
      const existing = new Map(read(".links", []).map((l) => [l.copy, l]));
      check(
        new Set(items.map((l) => l?.copy)).size === items.length,
        "Duplicate copy",
      );
      const clubById = new Map(club().map((p) => [p.id, p]));
      for (const l of items) {
        check(l && typeof l === "object");
        const old = existing.get(l.copy);
        check(
          !old ||
            (old.localId === l.localId && old.providerId === l.providerId),
          "Copy already linked",
        );
        check(
          !clubById.get(l.localId)?.version,
          "Use reviewed batch for versioned copies",
        );
        check(
          l.eligibility === undefined || statuses.includes(l.eligibility),
          "Invalid eligibility",
        );
        existing.set(l.copy, { ...old, ...l, locked: old?.locked || l.locked });
      }
      const links = [...existing.values()];
      check(links.length <= 30000);
      await pool(links);
      save(file + ".links", links);
      res.json({ copies: links.length });
    }),
  );
  app.post(
    ["/api/challenges/solve-all", "/api/challenges/validate"],
    wrap(async (req, res) => {
      const { groupId, slots, buy } = req.body;
      const group = (await groups()).groups.find((g) => g.id === groupId);
      check(group, "Unknown group");
      if (req.path.endsWith("/validate")) {
        const c = group.challenges.find((x) => x.id === req.body.id);
        check(
          c &&
            group.id !== "fixture" &&
            !buy &&
            req.body.reviewed === true &&
            c.rules.length,
          "Confirm the challenge rules and use owned inventory",
        );
        const shape = slots?.[c.id];
        check(
          Array.isArray(shape) &&
            shape.length > 0 &&
            shape.length <= 11 &&
            (!c.slots || JSON.stringify(c.slots) === JSON.stringify(shape)),
          "Confirm the actual slots",
        );
        group.challenges = [{ ...c, size: c.size ?? shape.length }];
      } else
        check(group.challenges.length === 4, "Select a four-segment group");
      check(
        ![group, ...group.challenges].some(
          (x) => x.expiresAt && Date.parse(x.expiresAt) <= Date.now(),
        ),
        "Challenge expired",
      );
      const players =
        group.id === "fixture"
          ? practice(group)
          : await pool(read(".links", []));
      check(
        players.length,
        "No FC 27 inventory. Import a reviewed inventory CSV first.",
      );
      res.json(solveGroup(group, players, { slots, buy }));
    }),
  );
  app.post(
    "/api/challenges/solve",
    wrap(async (req, res) => {
      const { groupId, id, size, buy = false } = req.body;
      const group = (await groups()).groups.find((g) => g.id === groupId);
      const c = group?.challenges.find((x) => x.id === id);
      check(
        c && typeof buy === "boolean",
        "Unknown challenge or invalid options",
      );
      check(
        ![group.expiresAt, c.expiresAt].some(
          (t) => t && Date.parse(t) <= Date.now(),
        ),
        "Challenge expired",
      );
      const players =
        group.id === "fixture" ? demo() : await pool(read(".links", []));
      res.json(plan(c, players, size, buy));
    }),
  );
}
