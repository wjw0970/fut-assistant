import { mkdirSync } from "node:fs";
import { createApp } from "./app.js";
mkdirSync("data", { recursive: true });
const port = Number(process.env.PORT || 3000);
createApp("data/club.json").listen(port, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + port),
);
