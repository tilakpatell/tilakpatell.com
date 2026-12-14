/* global window */
// A 2017 crew figure in its repainted maps, level by level, each beside the
// maps its file came with: the pictures behind a cut of the paint
// (docs/assets/vader-paint.md; the page is scripts/preview/crew-paint.html).
// It starts its own dev server. The game's bodies are in the bucket: set
// VITE_ASSET_BASE to it.
//
//   VITE_ASSET_BASE=https://assets.tilakpatell.com node scripts/crew-paint-shots.mjs [--kind vader] [--tiers low,mid] [--out lab/crew-paint] [--views face,front] [--size 640x720] [--port 5296]
//
// Writes <kind>-<tier>-before.jpg and -after.jpg (the views side by side: the
// helmet and the whole figure, or `chest` for his lamps) and report.json: each level's plan, how many
// materials were swapped, and what every material wears (its type, its
// colour and normal maps' width, its clear coat and sheen).

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { parseArgs } from "./lib/args.mjs";
import {
  adapterFor,
  angleFor,
  findChromium,
  launchArgs,
} from "./lib/chromium.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = parseArgs(process.argv.slice(2));
const kind = String(args.kind ?? "vader");
const tiers = String(args.tiers ?? "low,mid").split(",");
const out = resolve(ROOT, String(args.out ?? "lab/crew-paint"));
const port = Number(args.port ?? 5296);
const [w, h] = String(args.size ?? "640x720")
  .split("x")
  .map(Number);
const views = String(args.views ?? "face,front").split(",");
await mkdir(out, { recursive: true });

const { createServer } = await import("vite");
process.chdir(ROOT);
const server = await createServer({
  root: ROOT,
  server: {
    host: "127.0.0.1",
    port,
    strictPort: true,
    hmr: false,
    watch: null,
  },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: launchArgs({
    angle: angleFor(),
    webgpu: false,
    adapter: adapterFor(),
    uncapped: false,
  }),
});
const rows = [];
const errors = [];
try {
  for (const tier of tiers)
    for (const paint of [0, 1]) {
      const ctx = await browser.newContext({
        viewport: { width: w * views.length, height: h },
        deviceScaleFactor: 1,
      });
      // (the level the site's own loaders read: a model's maps are kept to it)
      await ctx.addInitScript(
        (level) => window.localStorage.setItem("tp-quality", level),
        tier,
      );
      const page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(`${tier}: ${e}`));
      page.on(
        "console",
        (m) =>
          m.type() === "error" &&
          !/Failed to load resource/.test(m.text()) &&
          errors.push(`${tier}: ${m.text()}`),
      );
      // (a file that did not come, by its address; the page's own icon is not one of the site's)
      page.on(
        "response",
        (r) =>
          r.status() >= 400 &&
          !/favicon/.test(r.url()) &&
          errors.push(`${tier}: ${r.status()} ${r.url()}`),
      );
      await page.goto(
        `http://127.0.0.1:${port}/scripts/preview/crew-paint.html?kind=${kind}&tier=${tier}&paint=${paint}&views=${views.join(",")}&w=${w}&h=${h}`,
      );
      await page.waitForFunction(() => window.__done, null, {
        timeout: 600000,
      });
      const shot = `${kind}-${tier}-${paint ? "after" : "before"}.jpg`;
      await (
        await page.$("canvas")
      ).screenshot({ path: join(out, shot), type: "jpeg", quality: 88 });
      const report = await page.evaluate(() => window.__report);
      rows.push({ shot, ...report });
      if (report.error) errors.push(`${tier}: ${report.error}`);
      else
        console.log(
          shot,
          JSON.stringify({
            plan: report.plan.length,
            swapped: report.swapped,
            helmet: report.parts.mat_helmet,
          }),
        );
      await ctx.close();
    }
} finally {
  await browser.close();
  await server.close();
}
await writeFile(
  join(out, "report.json"),
  JSON.stringify({ kind, rows, errors }, null, 2),
);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
