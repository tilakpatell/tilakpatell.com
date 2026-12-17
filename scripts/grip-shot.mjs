/* global window */
// A saber hero's hands on its hilt at chosen moments: a row a moment, the
// figure whole, then each hand close from its front and from behind,
// through the dev server (npx vite --port 5188) and
// scripts/preview/grip-shot.html. The moments come from
// skin-grip-check.mjs (its --json: each finger's worst gap and depth, with
// the clip and the time), or are named by hand.
//
//   node scripts/grip-shot.mjs <hero> <out.png> --poses clip@s,… [--cell 320x320]
//   node scripts/grip-shot.mjs <hero> <out.png> --from <grip.json> [--worst 6]
//     hero: a cast body on the game's rig (lib/cast/bodies.js); its files as skin-grip-check reads them
//   node scripts/grip-shot.mjs <hero> <out.png> --gun <id> [--packs han,stance-p] [--extra a.glb] --poses …   a game gun at Wep_Root, true size
//   node scripts/grip-shot.mjs <figure.glb> <out.png> --anim <figure.anim> --tall <m> [--hiltlen 0.28] --poses clip@s,…
//     a Seven Forms figure on its own clips, a hilt of known size on its `grip` node (rig-hilt-grip.mjs)
//
// The browser as clip-shot.mjs finds it, on SwiftShader.

import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { parseArgs } from "./lib/args.mjs";
import { findChromium } from "./lib/chromium.mjs";
import { filesOf } from "./skin-grip-check.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:5188";
const CHROME =
  findChromium() ?? "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";

// From skin-grip-check's report of one hero: its worst moments, each clip once, worst first
export function posesFrom(result, n = 6) {
  const rows = Object.entries(result.worst)
    .map(([k, w]) => ({ k, ...w }))
    .sort((a, b) => b.v - a.v);
  const seen = new Set(),
    out = [];
  for (const r of rows) {
    const key = `${r.clip}@${r.t.toFixed(2)}`;
    if (seen.has(r.clip)) continue;
    seen.add(r.clip);
    out.push(key);
    if (out.length >= n) break;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [hero, out] = args._;
  const site = (f) => {
    const rel = relative(process.cwd(), f).split("\\").join("/");
    return `/${rel.startsWith("public/") ? rel.slice("public/".length) : rel}`;
  };
  const seven = typeof args.anim === "string";
  const gun = typeof args.gun === "string" ? args.gun : null;
  const f = seven
    ? null
    : await filesOf(
        hero,
        gun
          ? {
              gun,
              packs:
                typeof args.packs === "string"
                  ? args.packs.split(",")
                  : undefined,
            }
          : {},
      );
  const poses =
    typeof args.from === "string"
      ? posesFrom(
          JSON.parse(readFileSync(args.from, "utf8"))[0],
          Number(args.worst ?? 6),
        )
      : String(args.poses).split(",");
  const [cw, ch] =
    typeof args.cell === "string"
      ? args.cell.split("x").map(Number)
      : [320, 320];
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: cw * 5, height: Math.min(ch * poses.length, 8000) },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const q = seven
      ? new URLSearchParams({
          figure: site(hero),
          anim: site(args.anim),
          tall: String(args.tall),
          hiltlen: String(args.hiltlen ?? 0.28),
          poses: poses.join(","),
          w: String(cw),
          h: String(ch),
        })
      : new URLSearchParams({
          figure: site(f.figure),
          // (--extra: more packs, a carried one from rig-carry.mjs; a gun is drawn at its own size)
          packs: [
            f.humanoid,
            f.pack,
            ...(f.more ?? []),
            ...(typeof args.extra === "string" ? args.extra.split(",") : []),
          ]
            .map(site)
            .join(","),
          hilt: site(f.gun ?? f.hilt),
          len: f.gun ? "own" : String(f.length),
          tall: String(f.tall),
          poses: poses.join(","),
          w: String(cw),
          h: String(ch),
        });
    await page.goto(`${BASE}/scripts/preview/grip-shot.html?${q}`);
    await page
      .waitForFunction(() => window.__done, null, { timeout: 600000 })
      .catch((e) => {
        throw new Error(errors[0] ?? e.message);
      });
    await (await page.$("canvas")).screenshot({ path: out });
    console.log(out, await page.title());
  } finally {
    await browser.close();
  }
}

if (process.argv[1]?.endsWith("grip-shot.mjs")) await main();
