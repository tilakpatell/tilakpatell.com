/* global window */
// The Houdini bricks in the game: the Cradle on the universe map from fixed
// poses, each shot twice, as it is today and with a baked member as its form
// (`?houdini=<member>@cradle`, src/components/universe/nebula/houdiniShape.js), so a
// bake is judged where a visitor sees it, in the game's own light, and never
// from an offline preview (the owner's rule, #3001 comment 7785849611).
//
//   node scripts/houdini-space-shots.mjs [--member pillars-1] [--cloud cradle] [--size 3840x2160]
//     [--quality ultra] [--shots front,near,side] [--only on|off] [--tune 26,150,1,1.5]
//     [--from <url of the bricks' folder>] [--out lab/houdini-space] [--url http://127.0.0.1:5173]
//
// The bricks are read from public/houdini-space/ (never committed); a member
// that isn't there is fetched from --from first. Writes <out>/<member>-<shot>-
// <on|off>.png and shots.json: each frame's real size, its time, and its fine
// detail (the mean of |picture - picture blurred by 2 px| over its lit pixels).
// On the desktop it draws on the graphics chip (scripts/desktop/proof-gpu.mjs's
// flags); elsewhere pass --chromium, and the frames are software's.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { gpuArgs, isSoftware } from "./desktop/proof-gpu.mjs";
import { parseArgs } from "./lib/args.mjs";
import { hideAround } from "./lib/nebula-shots.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = parseArgs(process.argv.slice(2));
const text = (name, or) => (typeof args[name] === "string" ? args[name] : or);
const member = text("member", "pillars-1");
// (the cloud the brick stands in, by its id: the Cradle, whose poses these are)
const cloud = text("cloud", "cradle");
const tier = text("quality", "ultra");
const [W, H] = text("size", "3840x2160").split("x").map(Number);
const out = resolve(ROOT, text("out", process.env.OUT || "lab/houdini-space"));
const from = text("from", "https://assets.tilakpatell.com/astra/houdini/space");
const tune = text("tune", "").split(",").filter(Boolean).map(Number);
const sides = args.only === "on" ? [1] : args.only === "off" ? [0] : [0, 1];
// how far off the Cradle's middle (its gas's radii), and how far round it
// (degrees); and two at the columns' true size (the bake's extent, in map
// units from what they look at): Hubble's framing, the tallest column 80% of
// the frame's height (4 ly / .8 / 2 tan 17°), and a close pass at its tip, one
// light-year the frame's height
const POSES = {
  front: [1.6, 0],
  near: [1.15, 0],
  side: [1.6, 55],
  hubble: [17850, 0, "middle"],
  close: [3569, 0, "tip"],
};
const shots = text("shots", "front,near,side,hubble,close")
  .split(",")
  .filter((s) => POSES[s]);

async function fetchMember() {
  const dir = join(ROOT, "public/houdini-space", member);
  if (existsSync(join(dir, "meta.json"))) return;
  await mkdir(dir, { recursive: true });
  const get = async (name) => {
    const res = await fetch(`${from}/${member}/${name}`);
    if (!res.ok)
      throw new Error(`${member}/${name}: HTTP ${res.status} from ${from}`);
    return Buffer.from(await res.arrayBuffer());
  };
  const meta = await get("meta.json");
  for (const t of JSON.parse(meta).tiers)
    await writeFile(
      join(dir, `atlas-${t.size}.webp`),
      await get(`atlas-${t.size}.webp`),
    );
  await writeFile(join(dir, "meta.json"), meta);
}

async function serve() {
  const given = text("url", null);
  if (given) return { base: given.replace(/\/$/, ""), stop: () => {} };
  const port = await new Promise((res) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const vite = join(
    dirname(createRequire(import.meta.url).resolve("vite/package.json")),
    "bin/vite.js",
  );
  const child = spawn(
    process.execPath,
    [vite, "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
    { cwd: ROOT, stdio: "ignore" },
  );
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 240; i++) {
    if (
      await fetch(base)
        .then((r) => r.ok)
        .catch(() => false)
    )
      return { base, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error("the dev server did not come up");
}

async function browserPath() {
  if (args.chromium || process.env.PROOF_CHROME || process.env.CHROMIUM)
    return args.chromium || process.env.PROOF_CHROME || process.env.CHROMIUM;
  const roots = [
    join(homedir(), "AppData/Local/ms-playwright"),
    "/opt/pw-browsers",
  ];
  for (const root of roots) {
    for (const n of (await readdir(root).catch(() => []))
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort()
      .reverse()) {
      const exe = [
        "chrome-win64/chrome.exe",
        "chrome-win/chrome.exe",
        "chrome-linux64/chrome",
        "chrome-linux/chrome",
      ]
        .map((p) => join(root, n, p))
        .find(existsSync);
      if (exe) return exe;
    }
  }
  throw new Error("no Chromium (pass --chromium)");
}

async function detail(png) {
  const grey = sharp(png).removeAlpha().greyscale();
  const [a, b] = await Promise.all([
    grey.clone().raw().toBuffer(),
    grey.clone().blur(2).raw().toBuffer(),
  ]);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (b[i] < 12) continue;
    sum += Math.abs(a[i] - b[i]);
    n++;
  }
  return n ? Math.round((sum / n) * 1000) / 1000 : 0;
}

await fetchMember();
// (the bake's true size: the two poses at the columns' size need it)
const { extent } = JSON.parse(await readFile(join(ROOT, "public/houdini-space", member, "meta.json"), "utf8"));
if (!extent) for (const s of ["hubble", "close"]) if (shots.includes(s)) shots.splice(shots.indexOf(s), 1);
const { base, stop } = await serve();
const browser = await chromium.launch({
  executablePath: await browserPath(),
  args: gpuArgs([], { uncapped: true }),
});
const errors = [];
const report = { member, tier, size: [W, H], tune, shots: {} };
try {
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  await ctx.addInitScript((q) => {
    window.localStorage.setItem("tp-intro", "1");
    window.localStorage.setItem("tp-start", '"universe"');
    window.localStorage.setItem("tp-quality", q);
    window.localStorage.setItem("tp-universe-ship", '"falcon"');
    window.__tpKeepFrames = true;
  }, tier);
  // Each side is a page of its own: off is today's site, loaded without the
  // switch (a uniform flipped on one page left the brick's march in the frame).
  for (const on of sides) {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
    page.on(
      "console",
      (m) =>
        m.type() === "error" &&
        /shader|program|GLSL|WebGL/i.test(m.text()) &&
        errors.push(m.text().slice(0, 1500)),
    );
    await page.goto(
      `${base}/?quality=${tier}&calibrate=off${on ? `&houdini=${member}@${cloud}` : ""}#/universe`,
      { waitUntil: "domcontentloaded", timeout: 180000 },
    );
    await page.waitForFunction(
      () =>
        typeof window.__universe === "function" &&
        window.__universe().ship &&
        window.__universeDebug?.state?.model,
      null,
      { timeout: 600000, polling: 250 },
    );
    await page.waitForFunction(
      () =>
        window.__universeDebug.renderer.domElement.parentElement?.dataset.gl ===
        "on",
      null,
      { timeout: 600000, polling: 500 },
    );
    report.renderer = await page.evaluate(() => {
      const gl = window.__universeDebug.renderer.getContext();
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    });
    if (isSoftware(report.renderer))
      console.log(`(drawn in software: ${report.renderer})`);
    await page.waitForTimeout(2000);
    await hideAround(page);
    await page.evaluate(() => window.__universe().pose("veil-side"));
    await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
    const uniforms = () =>
      window.__universeDebug.scene.getObjectByName("nebula-clouds").material
        .uniforms;
    await page.evaluate(`window.__shapeUniforms = ${uniforms}`);
    let warm = false;
    for (const name of shots) {
      const [k, turn, aim] = POSES[name];
      await page.evaluate(
        async ([r, deg, aim, extent]) => {
          const { state, scene, THREE } = window.__universeDebug;
          const { WONDERS } = await import("/src/components/universe/deep.js");
          const cloud = WONDERS.find((w) => w.id === "cradle").cloud;
          const at = scene.getObjectByName("deep-cradle").position.clone();
          if (aim) {
            // (the brick's box is the world's axes, centred on the cloud, a
            // half width of half its extent on the map's ruler)
            const { betweenSystems } = await import("/src/components/universe/sizes.js");
            const half = betweenSystems(extent.box / 2);
            const p = aim === "tip" ? extent.tip : [0, extent.middle, 0];
            at.add(new THREE.Vector3(...p).multiplyScalar(half));
          }
          const v = state.held.view;
          const up = new THREE.Vector3(0, 1, 0);
          const eye = v.target
            .clone()
            .addScaledVector(
              new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat),
              -v.dist,
            );
          window.__shotFrom ??= eye.sub(at).setY(0).normalize();
          const from = at
            .clone()
            .addScaledVector(
              window.__shotFrom
                .clone()
                .applyAxisAngle(up, (deg * Math.PI) / 180),
              aim ? r : cloud * r,
            );
          v.quat.setFromRotationMatrix(
            new THREE.Matrix4().lookAt(from, at, up),
          );
          v.target
            .copy(from)
            .addScaledVector(
              new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat),
              v.dist,
            );
        },
        [k, turn, aim, extent],
      );
      if (!warm) {
        warm = true;
        await page.waitForFunction(
          (brick) =>
            window
              .__universe()
              .frames(2)
              .then(
                () =>
                  window.__shapeUniforms().uNurseryReady?.value !== 0 &&
                  (!brick ||
                    window.__shapeUniforms().uShapeReady0?.value === 1),
              ),
          on,
          { timeout: 300000, polling: 1000 },
        );
        // (a few frames more: the slots are drawn again only after the brick is ready)
      await page.evaluate(() => window.__universe().frames(30));
      if (on && tune.length === 4)
          await page.evaluate(
            (t) => window.__shapeUniforms().uShapeTune0.value.set(...t),
            tune,
          );
      }
      {
        const real = await page.evaluate(async () => {
          const { renderer, post, THREE } = window.__universeDebug;
          if (post) post.sharpness = 1; // (the pace softens a slow frame: a picture is drawn at the screen's own pixels)
          await window.__universe().frames(6);
          const t0 = performance.now();
          await window.__universe().frames(20);
          const ms = (performance.now() - t0) / 20;
          const b = renderer.getDrawingBufferSize(new THREE.Vector2());
          const u = window.__shapeUniforms();
          return {
            ms: Math.round(ms * 10) / 10,
            buffer: [b.x, b.y],
            scene: post?.target
              ? [post.target.width, post.target.height]
              : [b.x, b.y],
            sharpness: post?.sharpness ?? 1,
            slots: ["uMarch0", "uMarch1"]
              .map((n) => u[n]?.value?.image)
              .filter((i) => i?.width)
              .map((i) => [i.width, i.height]),
          };
        });
        const png = await page.screenshot({ type: "png", timeout: 600000 });
        const meta = await sharp(png).metadata();
        if (
          meta.width < W ||
          meta.height < H ||
          real.buffer[0] < W ||
          real.buffer[1] < H ||
          real.scene[0] < W
        )
          throw new Error(
            `${name}: the frame is ${real.buffer}, its scene ${real.scene} and the picture ${meta.width} × ${meta.height}, under ${W} × ${H}`,
          );
        const file = `${member}-${name}-${on ? "on" : "off"}`;
        await mkdir(out, { recursive: true });
        await writeFile(join(out, `${file}.png`), png);
        report.shots[file] = { ...real, detail: await detail(png) };
        console.log(file, JSON.stringify(report.shots[file]));
      }
    }
    await page.close();
  }
} catch (e) {
  errors.push(String(e?.message ?? e));
}
report.errors = errors;
await mkdir(out, { recursive: true });
await writeFile(
  join(out, "shots.json"),
  `${JSON.stringify(report, null, 2)}\n`,
);
await browser.close();
stop();
if (errors.length) console.log(`FAIL ${errors.join(" | ").slice(0, 3000)}`);
process.exit(errors.length ? 1 : 0);
