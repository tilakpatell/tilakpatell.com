/* global window */
// The light traced against the worlds (src/lib/three/light/traced.js, hung on
// the finish by src/components/universe/spaceLight.js), seen: each pose of
// the universe map shot twice in the same frame, the trace held off and then
// on, side by side, with what it traced (the casters, the key's fix at the
// ship), the frame's draw calls and the mean of each picture beside them.
// The trace is in the lit materials' own shader: it adds no pass and no draw.
//
//   node scripts/traced-light-shots.mjs [--quality high|ultra] [--poses falcon-sun,belt,station]
//     [--out lab/traced-light] [--url http://127.0.0.1:5173] [--level 0]
//   --pairs also writes <pose>-before.jpg and <pose>-after.jpg (<pose>-<tier>-… off High), each alone
//   a pose `umbra-<world>` parks the ship straight behind that world from its star, in its umbra
//
// It starts the dev server (the poses and `window.__universeDebug.light` are
// DEV hooks) unless --url names one, and opens /universe in headless Chromium
// at 1280 × 720. Headless Chromium draws in software: the pictures are right,
// the frame times mean nothing (time it on a real chip with
// scripts/perf-probe.mjs). Writes <out>/<tier>-<pose>.jpg (off | on) and
// <out>/<tier>.json; fails on a page error or a shader that does not compile.
import { spawn } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith("--")) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith("--") ? argv[++i] : true;
}
const tier = typeof args.quality === "string" ? args.quality : "high";
const poses = (
  typeof args.poses === "string" ? args.poses : "falcon-sun,belt,station"
).split(",");
const level =
  args.level === undefined ? 0 : Math.max(0, Math.floor(Number(args.level)));
const out = resolve(
  ROOT,
  typeof args.out === "string" ? args.out : "lab/traced-light",
);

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
    if (Date.now() - up > 60000)
      throw new Error("the dev server did not come up");
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe = (await readdir("/opt/pw-browsers").catch(() => []))
  .filter((n) => /^chromium-\d+$/.test(n))
  .flatMap((n) => [
    `/opt/pw-browsers/${n}/chrome-linux/chrome`,
    `/opt/pw-browsers/${n}/chrome-linux64/chrome`,
  ])
  .find((e) => existsSync(e));
const browser = await chromium.launch({
  ...(process.env.CHROMIUM || exe
    ? { executablePath: process.env.CHROMIUM ?? exe }
    : {}),
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--js-flags=--max-old-space-size=4096",
  ],
});
await mkdir(out, { recursive: true });
const report = { tier, viewport: [1280, 720], level, poses: {} };
let failed = 0;
try {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await ctx.addInitScript((q) => {
    window.localStorage.setItem("tp-intro", "1");
    window.localStorage.setItem("tp-start", '"universe"');
    window.localStorage.setItem("tp-quality", q);
    window.localStorage.setItem("tp-universe-ship", '"falcon"');
    window.__tpKeepFrames = true;
  }, tier);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      /shader|WebGL|GLSL|program/i.test(m.text()) &&
      errors.push(m.text()),
  );
  await page.goto(`${base}/?quality=${tier}#/universe`, {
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
  // (the pace held at a step: a chip that draws in software calibrates to its last, where the trace is off)
  const hold = async () => {
    for (let i = 0; i < 2; i++) {
      await page.evaluate((l) => {
        window.__RUNTIME__?.quality?.setLevel?.(l);
        window.__RUNTIME__?.current?.world?.lowerQuality?.(l);
      }, level);
      await page.evaluate(() => window.__universe().frames(2));
    }
  };
  const shoot = async (trace) => {
    await page.evaluate(
      (t) => window.__universeDebug.light.parts({ trace: t }),
      trace,
    );
    await page.evaluate(() => window.__universe().frames(4));
    const calls = await page.evaluate(() => window.__universe().calls);
    const state = await page.evaluate(() =>
      window.__universeDebug.light.traced(),
    );
    return { png: await page.screenshot({ type: "png" }), calls, state };
  };
  for (const name of poses) {
    try {
      if (name.startsWith("umbra-")) {
        // (parked in a world's umbra: the world's pose, then the ship moved straight behind it from its star)
        const id = name.slice(6);
        await page.evaluate((n) => window.__universe().pose(n), id);
        await page.waitForTimeout(3000);
        await hold(); // (the trace is off at the pace's last step, where software GL calibrates: no casters to read)
        await page.evaluate((w) => {
          const d = window.__universeDebug;
          const t = d.light.traced();
          const p = t.at.find((o) => o.id === w);
          const s = t.star.at;
          const [x, y, z] = p.at;
          const u = [x - s[0], y - s[1], z - s[2]];
          const k = (p.r * 1.35) / Math.hypot(...u);
          d.teleport(x + u[0] * k, y + u[1] * k, z + u[2] * k);
        }, id);
      } else await page.evaluate((n) => window.__universe().pose(n), name);
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      await hold();
      await page.evaluate(() => window.__universe().frames(6));
      const off = await shoot(false);
      const on = await shoot(true);
      await sharp({
        create: { width: 2560, height: 720, channels: 3, background: "#000" },
      })
        .composite(
          [off.png, on.png].map((input, i) => ({
            input,
            left: 1280 * i,
            top: 0,
          })),
        )
        .jpeg({ quality: 82 })
        .toFile(join(out, `${tier}-${name}.jpg`));
      // (and each alone, the trace held off as before it and on as after: the pairs the owner is shown)
      if (args.pairs) {
        const view = tier === 'high' ? name : `${name}-${tier}`;
        await sharp(off.png).jpeg({ quality: 88 }).toFile(join(out, `${view}-before.jpg`));
        await sharp(on.png).jpeg({ quality: 88 }).toFile(join(out, `${view}-after.jpg`));
      }
      // (the mean of each picture, 0 … 255, and of how far each pixel moved between them)
      const mean = async (png) =>
        (await sharp(png).stats()).channels
          .slice(0, 3)
          .reduce((s, c) => s + c.mean, 0) / 3;
      const a = await sharp(off.png).removeAlpha().raw().toBuffer();
      const b = await sharp(on.png).removeAlpha().raw().toBuffer();
      let moved = 0;
      let changed = 0;
      for (let i = 0; i < a.length; i += 3) {
        const d =
          (Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2])) /
          3;
        moved += d;
        if (d > 2) changed++;
      }
      const px = a.length / 3;
      report.poses[name] = {
        on: on.state.on,
        casters: on.state.casters,
        star: on.state.star,
        fix: on.state.fix.map((c) => Number(c.toFixed(3))),
        calls: { off: off.calls, on: on.calls },
        passesAdded: 0,
        mean: {
          off: Number((await mean(off.png)).toFixed(2)),
          on: Number((await mean(on.png)).toFixed(2)),
        },
        moved: Number((moved / px).toFixed(3)),
        changedShare: Number((changed / px).toFixed(4)),
      };
      const r = report.poses[name];
      console.log(
        `ok   ${tier} ${name.padEnd(18)} on ${r.on}  casters ${r.casters.join(",") || "-"}  fix ${r.fix}  calls ${off.calls} → ${on.calls}  mean ${r.mean.off} → ${r.mean.on}  changed ${(100 * r.changedShare).toFixed(2)} %`,
      );
    } catch (e) {
      failed++;
      console.log(`FAIL ${tier} ${name}: ${e.message}`);
    }
  }
  if (errors.length) {
    failed++;
    console.log(
      `FAIL ${tier}: page errors\n  ${errors.slice(0, 5).join("\n  ")}`,
    );
  }
  report.errors = errors;
  await writeFile(
    join(out, `${tier}.json`),
    `${JSON.stringify(report, null, 2)}\n`,
  );
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
