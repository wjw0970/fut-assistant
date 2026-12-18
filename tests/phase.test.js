import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync } from "node:fs";
import { solve } from "../api/core.js";
import { createApp } from "../api/app.js";
test("minimum cost, eligibility and exact average threshold", () => {
  const cards = [80, 81, 79, 82, 99, 98].map((rating, i) => ({
    rating,
    price: [3, 5, 1, 6, 0, 0][i],
    owned: i !== 4,
    locked: i === 5,
  }));
  assert.equal(solve(cards, { size: 2, target: 80 }).cost, 6);
  assert.equal(solve(cards, { size: 2, target: 82 }), null);
  assert.equal(solve(cards, { size: 5, target: 1 }), null);
  assert.throws(() => solve(cards, { size: 0, target: 1 }));
});
test("club mutations, atomic import, persistence and solver through HTTP", async (t) => {
  mkdirSync(".local", { recursive: true });
  const file = mkdtempSync(".local/test-") + "/club.json";
  async function server() {
    const s = createApp(file).listen(0, "127.0.0.1");
    await new Promise((resolve) => s.once("listening", resolve));
    t.after(() => s.close());
    return async (path, body, status = 200) => {
      const res = await fetch(
        "http://127.0.0.1:" + s.address().port + "/api/" + path,
        body
          ? {
              method: path.startsWith("club") ? "PUT" : "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      );
      assert.equal(res.status, status);
      return res.json();
    };
  }
  const api = await server();
  const players = await api("players");
  assert.equal(players.length, 96);
  await api("club/1", { owned: true, locked: true });
  await api("club/1", { owned: false, locked: false }, 400);
  await api("import", { csv: "id,locked\n25,true\n999,false" }, 400);
  assert.equal((await api("players"))[24].owned, false);
  await api("import", { csv: "id,locked\n25,true\n1,false" });
  const second = await server();
  const saved = await second("players");
  assert.ok(saved[0].locked && saved[24].locked);
  const squad = await second("solve", { size: 11, target: 82 });
  assert.equal(squad.players.length, 11);
  assert.ok(squad.players.every((p) => p.owned && !p.locked));
  await second("club/1", { owned: true, locked: false });
  assert.equal(
    (await second("club/1", { owned: false, locked: false }))[0].owned,
    false,
  );
});
