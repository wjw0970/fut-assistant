import { createHash } from "node:crypto";
import { prepareBatch, batchHeader, usable } from "./batch.js";
import { challenges } from "./challenge_routes.js";
import { reference, searchCards, validate } from "./cards.js";
import { execFile } from "node:child_process";
import express from "express";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { check, importClub, solve } from "./core.js";
import { mergeCatalog } from "./catalog.js";
const demo = JSON.parse(
  readFileSync(new URL("./players.json", import.meta.url)),
);
export function createApp(file) {
  const catalogFile = file + ".players";
  const realFile = file + ".fc27";
  let imported = existsSync(catalogFile)
    ? JSON.parse(readFileSync(catalogFile))
    : [];
  let realClub = existsSync(realFile) ? JSON.parse(readFileSync(realFile)) : {};
  const players = demo;
  let club = existsSync(file)
    ? JSON.parse(readFileSync(file))
    : Object.fromEntries(players.slice(0, 24).map((p) => [p.id, false]));
  const list = (players, club) =>
    players.map((p) => ({
      ...p,
      owned: Object.hasOwn(club, p.id),
      locked: club[p.id] === true,
    }));
  function save(file, next) {
    writeFileSync(file + ".tmp", JSON.stringify(next));
    renameSync(file + ".tmp", file);
  }
  const app = express();
  app.use((req, res, next) => {
    if (
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host) ||
      (req.headers.origin &&
        req.headers.origin !== "http://" + req.headers.host)
    )
      return res.sendStatus(403);
    next();
  });

  app.get("/api/cards", (req, res, next) => {
    const q = req.query.q ?? "";
    check(typeof q === "string" && q.length <= 160);
    const offset = Number(req.query.offset ?? 0);
    check(
      Number.isSafeInteger(offset) &&
        offset >= 0 &&
        offset <= 100000 &&
        !q.includes("\0"),
    );
    if (existsSync(file + ".sqlite")) {
      return execFile(
        "python3",
        ["-B", "api/store.py", "search", file + ".sqlite", q, String(offset)],
        { timeout: 5000 },
        (err, stdout) => {
          if (err) return next(err);
          try {
            const result = JSON.parse(stdout);
            if (result.count) return res.json(result);
            fallback(result);
          } catch (e) {
            next(e);
          }
        },
      );
    }
    fallback({});
    function fallback(info) {
      const fileName = file + ".cards";
      const snapshot = existsSync(fileName)
        ? JSON.parse(readFileSync(fileName))
        : { cards: reference, updated: null };
      res.json({
        ...info,
        updated: snapshot.updated,
        cards: searchCards(validate(snapshot.cards), q),
      });
    }
  });
  app.post("/api/catalog", express.json({ limit: "10mb" }), (req, res) => {
    const next = mergeCatalog(req.body.csv, imported);
    save(catalogFile, next);
    imported = next;
    res.json(list(imported, realClub));
  });
  app.get("/api/challenges/template.csv", (req, res) =>
    res.type("text/csv").send(batchHeader + "\n"),
  );
  app.post(
    "/api/challenges/batch",
    express.json({ limit: "10mb" }),
    (req, res) => {
      const path = file + ".links";
      const links = existsSync(path) ? JSON.parse(readFileSync(path)) : [];
      const staged = prepareBatch(req.body.csv, imported, realClub, links);
      staged.summary.revision = createHash("sha256")
        .update(JSON.stringify([req.body.csv, imported, realClub, links]))
        .digest("hex");
      if (req.body.commit === true) {
        check(
          req.body.revision === staged.summary.revision,
          "Inventory or file changed. Preview again.",
        );
        save(catalogFile, staged.cards);
        imported = staged.cards;
        save(path, staged.links);
        save(realFile, staged.membership);
        realClub = staged.membership;
      }
      res.json(staged.summary);
    },
  );
  app.use(express.json({ limit: "128kb" }));
  challenges(
    app,
    file,
    save,
    () => list(imported, realClub),
    () => list(demo, club),
    (ids) => {
      const next = { ...realClub };
      for (const id of ids) next[id] ??= false;
      save(realFile, next);
      realClub = next;
    },
  );
  app.use("/api", (req, res, next) => {
    check([undefined, "demo", "fc27"].includes(req.query.catalog));
    const real = req.query.catalog === "fc27";
    res.locals.players = real ? imported : demo;
    res.locals.club = real ? realClub : club;
    res.locals.list = () => list(res.locals.players, res.locals.club);
    res.locals.commit = (updated) => {
      save(real ? realFile : file, updated);
      if (real) realClub = updated;
      else club = updated;
      res.json(list(res.locals.players, updated));
    };
    next();
  });
  app.get("/api/players", (req, res) => res.json(res.locals.list()));
  app.put("/api/club/:id", (req, res) => {
    const { players, club } = res.locals;
    const id = req.params.id,
      { owned, locked } = req.body;
    check(
      players.some((p) => String(p.id) === id) &&
        typeof owned === "boolean" &&
        typeof locked === "boolean",
    );
    check(owned || (!locked && !club[id]), "Unlock before removing");
    const next = { ...club };
    if (owned) next[id] = locked;
    else delete next[id];
    res.locals.commit(next);
  });
  app.post("/api/import", (req, res) =>
    res.locals.commit(
      importClub(req.body.csv, res.locals.club, res.locals.players),
    ),
  );
  app.post("/api/solve", (req, res) => {
    const players = res.locals.list();
    if (req.query.catalog === "fc27") {
      const path = file + ".links";
      const links = existsSync(path) ? JSON.parse(readFileSync(path)) : [];
      const available = new Set(links.filter(usable).map((l) => l.localId));
      for (const p of players) if (!available.has(p.id)) p.locked = true;
    }
    res.json(solve(players, req.body));
  });
  app.use(express.static("dist"));
  app.use((err, req, res, next) =>
    res.status(err.status || 500).json({
      error:
        err.status === 400
          ? err.message
          : err.status === 413
            ? "File too large"
            : "Storage error",
    }),
  );
  return app;
}
