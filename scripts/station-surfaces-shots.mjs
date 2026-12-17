// The stations' scanned surfaces, before and after, from the same cameras:
// each station's rooms that wear them shot by scripts/home-inside-check.mjs at
// each level, once with the scans off (the page's `tp-scans` "off": his painted
// surfaces alone, as on main) and once with them, and beside the pictures what
// the sets cost: their texels a metre and their bytes on the wire and on the
// card at each level (src/lib/three/built/scanned.js, scannedBytes.json).
//
// A script proof for the owner's desktop (scripts/desktop/README.md): pictures
// under OUT, the browser from CHROME (home-inside-check's findChromium), its
// own dev server, so `--serve none`. Here, headless Chromium draws in
// software: it shows the sets are there, tiled at their size, at every level.
//
//   node scripts/station-surfaces-shots.mjs [--levels ultra,low] [--size 3840x2160] [--stations projects,home]
//     [--modes before,after] [--out lab/station-surfaces-shots]
//
// The sets are asked of the bucket: VITE_ASSET_BASE, else the public bucket's own address.

import { spawnSync } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const { SCAN_SIZE, cardBytes, costOf, pxPerMetre, SIDE } = await import(
  pathToFileURL(join(ROOT, "src/lib/three/built/scanned.js")).href
);
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith("--"))
    args[argv[i].slice(2)] =
      argv[i + 1] === undefined || argv[i + 1].startsWith("--")
        ? true
        : argv[++i];
const levels = String(args.levels ?? "ultra,low").split(",");
const size = String(args.size ?? "3840x2160");
const modes = String(args.modes ?? "before,after").split(",");
const out = resolve(
  process.env.OUT ??
    resolve(ROOT, String(args.out ?? "lab/station-surfaces-shots")),
);
const BASE = process.env.VITE_ASSET_BASE || "https://assets.tilakpatell.com";

// what each station wears of the sets, and the rooms that wear them (home-inside-check's --rooms, its --at views:
// metres in the station's own frame, yaw 0 north)
export const SHOTS = {
  projects: {
    scans: ["sDeck", "sWall"],
    rooms: "hangar",
    at: "-14,-8,3.1416;-40,-20,-1.5708",
  },
  home: { scans: ["sWalnut"], rooms: "atrium", at: "" },
};
const stations = String(args.stations ?? Object.keys(SHOTS).join(",")).split(
  ",",
);
for (const s of stations)
  if (!SHOTS[s])
    throw new Error(
      `--stations is among ${Object.keys(SHOTS).join(", ")}, not ${s}`,
    );

await mkdir(out, { recursive: true });
const bytes = JSON.parse(
  await readFile(
    join(ROOT, "src/lib/three/built/scannedBytes.json"),
    "utf8",
  ).catch(() => "{}"),
);
const report = { size, base: BASE, stations: {} };
let failed = false;
for (const station of stations) {
  const { scans, rooms, at } = SHOTS[station];
  const cost = {};
  for (const level of levels) {
    const c = costOf(scans, level, bytes);
    cost[level] = {
      maps: `${SCAN_SIZE[level]} (${SIDE[SCAN_SIZE[level]]})`,
      pxPerMetre: Object.fromEntries(
        scans.map((n) => [n, pxPerMetre(n, level)]),
      ),
      wireMB: Math.round((c.wire / 1048576) * 100) / 100,
      cardMB: Math.round((c.card / 1048576) * 100) / 100,
      mapCardMB:
        Math.round((cardBytes(SIDE[SCAN_SIZE[level]]) / 1048576) * 100) / 100,
    };
    for (const mode of modes) {
      const dir = join(out, `${station}-${level}-${mode}`);
      const run = spawnSync(
        process.execPath,
        [
          join(ROOT, "scripts/home-inside-check.mjs"),
          "--station",
          station,
          "--quality",
          level,
          "--rooms",
          rooms,
          ...(at ? ["--at", at] : []),
          "--no-budget",
          "--size",
          size,
          "--out",
          dir,
          ...(mode === "before" ? ["--storage", "tp-scans=off"] : []),
        ],
        {
          cwd: ROOT,
          stdio: "inherit",
          env: { ...process.env, VITE_ASSET_BASE: BASE },
        },
      );
      if (run.status !== 0) {
        failed = true;
        console.error(
          `FAIL ${station} ${level} ${mode}: home-inside-check exited ${run.status}`,
        );
      }
    }
  }
  report.stations[station] = { scans, cost };
}
await writeFile(
  join(out, "surfaces.json"),
  `${JSON.stringify(report, null, 2)}\n`,
);
console.log(JSON.stringify(report, null, 2));
process.exit(failed ? 1 : 0);
