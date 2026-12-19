import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createApp } from "../api/app.js";
import { mkdirSync, mkdtempSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
test("built UI loads, filters and solves", async (t) => {
  mkdirSync(".local", { recursive: true });
  const server = createApp(mkdtempSync(".local/ui-") + "/club.json").listen(
    0,
    "127.0.0.1",
  );
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const dom = await JSDOM.fromURL(url, {
    resources: "usable",
    runScripts: "dangerously",
    beforeParse(w) {
      w.fetch = (path, opts) => fetch(new URL(path, url), opts);
    },
  });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  async function until(condition) {
    for (let i = 0; i < 150; i++) {
      if (condition()) return;
      await delay(30);
    }
    assert.fail(doc.body.textContent.slice(0, 100));
  }
  await until(() => doc.querySelectorAll(".cards article").length === 3);
  for (const [i, id] of [1, 2, 3].entries()) {
    doc.querySelectorAll(".samples button")[i].click();
    await until(
      () =>
        doc.querySelectorAll(".cards article").length === 1 &&
        doc.querySelector(".cards article").textContent.includes("#" + id),
    );
  }
  const catalog = doc.querySelector('select[aria-label="Catalog"]');
  catalog.value = "demo";
  catalog.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await until(() => doc.querySelectorAll("tbody tr").length === 96);
  doc.querySelector("nav button:last-child").click();
  await until(() => doc.querySelectorAll("tbody tr").length === 24);
  doc.querySelector("form button").click();
  await until(() => doc.querySelectorAll(".row").length === 11);

  const select = (label, value) => {
    const field = doc.querySelector('select[aria-label="' + label + '"]');
    field.value = value;
    field.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  };
  select("Catalog", "fc27");
  await until(
    () =>
      doc.querySelector("input[type=file]:enabled") &&
      doc.querySelector("a[download]"),
  );
  const upload = async (label, csv) => {
    const input = doc.querySelector('input[aria-label="' + label + '"]');
    Object.defineProperty(input, "files", {
      value: [{ text: async () => csv }],
    });
    input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  };
  await upload(
    "Import player catalog",
    "id,name,position,league,rating,price,itemScore,source\n1,Test Card,ST,Demo,80,500,5000,Synthetic",
  );
  await until(() =>
    doc.querySelector("tbody")?.textContent.includes("Test Card"),
  );
  await upload("Import club CSV", "id,locked\n1,false");
  await until(() => doc.querySelector("tbody")?.textContent.includes("Lock"));
  const reviewed = await fetch(url + "api/challenges/copies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      csv: "id,copy,tradeable,locked,eligibility\n1,test,false,false,eligible",
    }),
  });
  assert.equal(reviewed.status, 200);
  select("Calculation", "score");
  await until(() =>
    doc.querySelector("form button")?.textContent.includes("items"),
  );
  doc.querySelector("form button").click();
  await until(() =>
    doc.querySelector(".row")?.textContent.includes("Test Card"),
  );
  assert.match(doc.querySelector("article h3").textContent, /pts/);
});
