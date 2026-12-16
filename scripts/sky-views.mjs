/* global window, document */
// The map's sky from several directions round the ship, at one level, each shot measured
// (docs/superpowers/evidence/sky/README.md: how dark the sky is, and how many stars stand out of it):
//
//   node scripts/sky-views.mjs [--quality ultra|high|mid|low] [--pose far-rim] [--size 1280x720] [--out <dir>]
//     [--seen dim,lit,band,sat:dim,lit,band,sat] (or ; between) (sky/seen.js's control, each setting shot in turn from the same
//       page: <out>/<pose>-<view>-<n>.png, n the setting's place in the list; none: as the tree has it)
//     [--url http://127.0.0.1:5173] [--chromium /path]
//
// The pose is held (poses.js), then its camera is turned round the ship: ahead, left, behind, right, up and down,
// the ship in every frame. Each view is written as <out>/<pose>-<view>.png with no HUD, and its numbers in
// <out>/sky.json: sky-exposure.mjs's measure of the whole frame (the ship and any body included) and
// the stars standing 32 of 255 over their floor (sky-measure.mjs's count). It serves the working tree through
// Vite: edit nothing under src/ while it runs. Headless Chromium draws in software, with its own limits (no
// real GPU's precision or speed): the pictures say what a frame holds, not how fast.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { measureExposure } from "./sky-exposure.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith("--")) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] =
    next === undefined || next.startsWith("--") ? true : argv[++i];
}
const TIER = args.quality ?? "high";
const POSE = args.pose ?? "far-rim";
const [W, H] = String(args.size ?? "1280x720")
  .split("x")
  .map(Number);
const OUT = resolve(ROOT, args.out ?? "lab/sky-views");
const SEENS =
  typeof args.seen === "string"
    ? args.seen.split(/[;:]/).map((s) => s.split(",").map(Number))
    : [null];
// (yaw and pitch of the camera round the ship, radians)
const VIEWS = {
  ahead: [0, 0],
  left: [Math.PI / 2, 0],
  behind: [Math.PI, 0],
  right: [-Math.PI / 2, 0],
  up: [0, 1.1],
  down: [0, -1.1],
};

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === "string" ? args.url.replace(/\/$/, "") : null;
if (!base) {
  const port = await freePort();
  const vite = join(
    dirname(createRequire(import.meta.url).resolve("vite/package.json")),
    "bin/vite.js",
  );
  server = spawn(
    process.execPath,
    [vite, "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
    { cwd: ROOT, stdio: "ignore" },
  );
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 60000) {
      server.kill();
      throw new Error("the dev server never answered");
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}
const exe =
  args.chromium ??
  process.env.CHROMIUM ??
  (await readdir("/opt/pw-browsers").catch(() => []))
    .filter((n) => /^chromium-\d+$/.test(n))
    .flatMap((n) => [
      `/opt/pw-browsers/${n}/chrome-linux/chrome`,
      `/opt/pw-browsers/${n}/chrome-linux64/chrome`,
    ])
    .find(existsSync);
const browser = await chromium.launch({
  executablePath: exe,
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--js-flags=--max-old-space-size=4096",
  ],
});
const report = { tier: TIER, pose: POSE, size: [W, H], settings: [] };
try {
  await mkdir(OUT, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
  });
  await ctx.addInitScript((q) => {
    window.localStorage.setItem("tp-intro", "1");
    window.localStorage.setItem("tp-start", '"universe"');
    window.localStorage.setItem("tp-quality", q);
    window.localStorage.setItem("tp-universe-ship", '"falcon"');
    window.__tpKeepFrames = true;
  }, TIER);
  const page = await ctx.newPage();
  await page.goto(`${base}/?quality=${TIER}#/universe`, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });
  await page.waitForFunction(
    () =>
      typeof window.__universe === "function" &&
      window.__universe().ship &&
      window.__universeDebug?.state?.model,
    null,
    { timeout: 300000, polling: 250 },
  );
  await page.waitForFunction(
    () =>
      window.__universeDebug?.renderer?.domElement?.parentElement?.dataset
        .gl === "on",
    null,
    { timeout: 600000, polling: 500 },
  );
  await page.waitForTimeout(2000);
  await page.evaluate((n) => window.__universe().pose(n), POSE);
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  await page.evaluate(() => window.__universe().frames(4));
  // the HUD and the page hidden, the map's canvas alone
  await page.evaluate(() => {
    const canvas = window.__universeDebug.renderer.domElement;
    canvas.setAttribute("data-measured", "");
    const style = document.createElement("style");
    style.textContent =
      "body * { visibility: hidden !important; } canvas[data-measured] { visibility: visible !important; }";
    document.head.append(style);
  });
  // the camera as the pose left it: turned round the ship from there
  const from = await page.evaluate(() => {
    const { camera, state, THREE } = window.__universeDebug;
    const s = state.ship;
    const ship = new THREE.Vector3(s.x, s.y, s.z);
    // (a held view is in the map's own axes, turned by state.yaw as scene.js's applyView turns it)
    const yawQ = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      state.yaw,
    );
    // (how far the camera is from the ship as drawn: the model's place in the world, whatever the draw's origin)
    const drawn = new THREE.Box3()
      .setFromObject(state.model.group)
      .getCenter(new THREE.Vector3());
    const eye = camera.getWorldPosition(new THREE.Vector3());
    return {
      quat: yawQ.invert().multiply(camera.quaternion.clone()).toArray(),
      dist: eye.distanceTo(drawn),
      ship: ship.toArray(),
    };
  });
  for (const [n, seen] of SEENS.entries()) {
    const views = {};
    report.settings.push({ seen, views });
    if (seen)
      await page.evaluate(
        ([dim, lit, band, sat]) => window.__skySeen?.({ dim, lit, band, sat }),
        seen,
      );
    for (const [name, [yaw, pitch]] of Object.entries(VIEWS)) {
      await page.evaluate(
        ([f, y, p]) => {
          const { state, THREE } = window.__universeDebug;
          const q = new THREE.Quaternion().fromArray(f.quat);
          const turn = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(p, y, 0, "YXZ"),
          );
          const quat = turn.multiply(q);
          state.held.view = {
            target: new THREE.Vector3(...f.ship),
            quat,
            dist: f.dist,
          };
        },
        [from, yaw, pitch],
      );
      await page.evaluate(() => window.__universe().frames(4));
      const file = join(OUT, `${POSE}-${name}${seen ? `-${n}` : ""}.png`);
      await page.screenshot({ path: file, type: "png", timeout: 180000 });
      views[name] = await measureExposure(file);
      console.log(
        `${TIER} ${POSE} ${name}${seen ? ` ${seen.join(",")}` : ""}`,
        JSON.stringify(views[name]),
      );
    }
  }
  await writeFile(join(OUT, "sky.json"), JSON.stringify(report, null, 1));
} finally {
  await browser.close();
  server?.kill();
}
