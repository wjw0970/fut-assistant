import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { createApp } from "../api/app.js";
test("FC 27 import isolates demo IDs, validates atomically and retains locks on refresh", async (t) => {
  mkdirSync(".local", { recursive: true });
  const path = mkdtempSync(".local/catalog-") + "/club";
  async function launch() {
    const server = createApp(path).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    t.after(() => server.close());
    return async (route, body, status = 200) => {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/" + route,
        body
          ? {
              method: route.startsWith("club") ? "PUT" : "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      );
      assert.equal(res.status, status);
      return res.json();
    };
  }
  const api = await launch(),
    csv = readFileSync("demo-catalog.csv", "utf8");
  assert.equal((await api("catalog", { csv }))[0].owned, false);
  await api("club/1?catalog=fc27", { owned: true, locked: true });
  await api("catalog", { csv: csv.replaceAll("10000", "500") });
  await api("catalog", { csv: csv.replace("3,Ari", "1,Ari") }, 400);
  await api("catalog", { csv: csv.replace("85", "101") }, 400);
  const restart = await launch();
  const [first] = await restart("players?catalog=fc27");
  assert.equal(first.price, 500);
  assert.ok(first.locked);
  assert.equal((await restart("players"))[0].locked, false);
});
