// The kit's scanned surfaces (src/lib/three/built/scanned.js's SCANS), baked:
// for each, the owner's painted surface drawn by his own painter at the
// bake's size (in Chromium: the painter draws on a canvas), a CC0 scan of
// the material it stands for fetched once and tiled at its real size, the
// two laid together (scripts/lib/stationSurfacesBake.mjs), and the three maps
// encoded as the hull's are (scripts/ktx2.mjs: KTX2, UASTC, mipmapped,
// bottom row first) at 4,096, 2,048 and 1,024. The files go to the public
// bucket under scanned.js's PREFIX (scripts/bucket-put.mjs, never git); their
// sizes and hashes are written to src/lib/three/built/scannedBytes.json, which
// the station's cost reads. Credited in docs/assets/station-surfaces.md.
//
//   NODE_USE_ENV_PROXY=1 node scripts/station-surfaces.mjs [name …] [--again] [--masters]
//     name     a row of SCANS (all of them when none is named)
//     again    bake and encode again over files already made
//     masters  stop after the 4,096 PNG masters (to look at them)
//
// Masters and scans under lab/station-surfaces/ (git-ignored): src/<id>/ the scans as fetched,
// out/<name>-<role>.png the masters, ktx2/<name>-<role>-<4k|2k|1k>.ktx2 what is sent.
// Then: node scripts/bucket-put.mjs --root lab/station-surfaces/ktx2 --list <list> --bucket tilak-assets
// --prefix station-kit/surfaces/v1/ --dry (and again without --dry).

import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeImage } from "./ktx2.mjs";
import { boxBlur, composite, tileScan } from "./lib/stationSurfacesBake.mjs";
import { findChromium } from "./lib/chromium.mjs";
import {
  SCANS,
  SIDE,
  ROLES,
  scanRepeats,
} from "../src/lib/three/built/scanned.js";

sharp.cache(false);
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LAB = resolve(ROOT, "lab/station-surfaces");
const BYTES = resolve(ROOT, "src/lib/three/built/scannedBytes.json");
const N = 4096;

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(`--${f}`);
const names = argv.filter((a) => !a.startsWith("--"));
const todo = Object.keys(SCANS).filter(
  (n) => !names.length || names.includes(n),
);

// ── the scans, fetched once ──
// (ambientCG: its 4K JPG set, a zip; Poly Haven: its 4K JPGs by role, from its own API's list)
async function fetchScan(source) {
  const dir = join(LAB, "src", source.id);
  await mkdir(dir, { recursive: true });
  const has = (f) => existsSync(join(dir, f));
  if (source.site === "ambientCG") {
    if (!has(`${source.id}_4K-JPG_Color.jpg`)) {
      const res = await fetch(
        `https://ambientcg.com/get?file=${source.id}_4K-JPG.zip`,
      );
      if (!res.ok) throw new Error(`${source.id}: ${res.status}`);
      const zip = join(dir, "set.zip");
      await writeFile(zip, Buffer.from(await res.arrayBuffer()));
      execFileSync("unzip", ["-qo", zip, "-d", dir]);
    }
    const f = (k) =>
      has(`${source.id}_4K-JPG_${k}.jpg`)
        ? join(dir, `${source.id}_4K-JPG_${k}.jpg`)
        : null;
    return {
      colour: f("Color"),
      normal: f("NormalGL"),
      rough: f("Roughness"),
      ao: f("AmbientOcclusion"),
    };
  }
  const files = await (
    await fetch(`https://api.polyhaven.com/files/${source.id}`)
  ).json();
  const out = {};
  for (const [role, key] of [
    ["colour", "Diffuse"],
    ["normal", "nor_gl"],
    ["rough", "Rough"],
    ["ao", "AO"],
  ]) {
    const url = files[key]?.["4k"]?.jpg?.url;
    if (!url) {
      out[role] = null;
      continue;
    }
    const file = join(dir, `${role}.jpg`);
    if (!existsSync(file)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${source.id} ${key}: ${res.status}`);
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
    }
    out[role] = file;
  }
  return out;
}

// the scan's maps resized to one cell of the tile and laid `times` across it; with `highpass` (metres), its
// colour's and roughness's broad tone over that reach too, laid the same, for composite() to divide out
async function laidScan(files, row) {
  const times = scanRepeats(row);
  const cell = Math.round(N / times);
  const reach = row.highpass
    ? Math.max(1, Math.round((row.highpass / (row.tile / times)) * cell))
    : 0;
  const one = async (file, channels, low = false) => {
    if (!file) return null;
    let img = sharp(file)
      .removeAlpha()
      .resize(cell, cell, { kernel: "lanczos3" });
    if (channels === 1) img = img.greyscale();
    const { data, info } = await img
      .raw()
      .toBuffer({ resolveWithObject: true });
    const lay = (d) =>
      tileScan(
        {
          width: info.width,
          height: info.height,
          channels: info.channels,
          data: d,
        },
        N,
        times,
      );
    return low
      ? lay(boxBlur(data, info.width, info.height, info.channels, reach))
      : lay(data);
  };
  return {
    colour: await one(files.colour, 3),
    normal: await one(files.normal, 3),
    rough: await one(files.rough, 1),
    ao: await one(files.ao, 1),
    colourLow: reach ? await one(files.colour, 3, true) : null,
    roughLow: reach ? await one(files.rough, 1, true) : null,
  };
}

// ── his painted surfaces, drawn by his painter in Chromium ──
async function painter() {
  const dir = join(LAB, "painter");
  await mkdir(dir, { recursive: true });
  const entry = join(dir, "entry.js");
  await writeFile(
    entry,
    `import { SURFACES } from ${JSON.stringify(resolve(ROOT, "src/lib/three/built/maps.js"))};
window.paintOne = async (name, size) => {
  const b = SURFACES[name].paint(size);
  const out = {};
  for (const k of ['colour', 'normal', 'orm']) {
    const c = b[k];
    const blob = await (c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise((r) => c.toBlob(r, 'image/png')));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    out[k] = btoa(s);
  }
  return out;
};
`,
  );
  const { build } = await import("vite");
  await build({
    configFile: false,
    logLevel: "warn",
    root: dir,
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    build: {
      lib: { entry, formats: ["iife"], name: "P", fileName: () => "bundle.js" },
      outDir: join(dir, "dist"),
      emptyOutDir: true,
      minify: false,
    },
  });
  const require = createRequire(import.meta.url);
  let pw;
  try {
    pw = require("playwright");
  } catch {
    pw = createRequire("/opt/node-tools/")("playwright");
  }
  const browser = await pw.chromium.launch({
    executablePath: findChromium() ?? undefined,
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage();
  await page.setContent("<html><body></body></html>");
  await page.addScriptTag({
    content: readFileSync(join(dir, "dist", "bundle.js"), "utf8"),
  });
  return {
    async paint(name, size) {
      const o = await page.evaluate(
        ([n, s]) => globalThis.paintOne(n, s),
        [name, size],
      );
      const raw = async (b64) =>
        new Uint8Array(
          (
            await sharp(Buffer.from(b64, "base64"))
              .removeAlpha()
              .raw()
              .toBuffer({ resolveWithObject: true })
          ).data,
        );
      return {
        colour: await raw(o.colour),
        normal: await raw(o.normal),
        orm: await raw(o.orm),
      };
    },
    close: () => browser.close(),
  };
}

// his surface at the bake's size: painted at N / repeats and laid `repeats` times (his own tile, unchanged)
async function hisMaps(p, row) {
  const times = Math.round(row.tile / row.his);
  const side = N / times;
  const m = await p.paint(row.from, side);
  const lay = (data) =>
    tileScan({ width: side, height: side, channels: 3, data }, N, times);
  return { colour: lay(m.colour), normal: lay(m.normal), orm: lay(m.orm) };
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const raw3 = (data) =>
  sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width: N, height: N, channels: 3 },
  });

if (import.meta.url === `file://${process.argv[1]}`) {
  await mkdir(join(LAB, "out"), { recursive: true });
  await mkdir(join(LAB, "ktx2"), { recursive: true });
  const bytes = existsSync(BYTES)
    ? JSON.parse(readFileSync(BYTES, "utf8"))
    : {};
  const p = await painter();
  try {
    for (const name of todo) {
      const row = SCANS[name];
      const masters = Object.fromEntries(
        ROLES.map((r) => [r, join(LAB, "out", `${name}-${r}.png`)]),
      );
      if (flag("again") || !ROLES.every((r) => existsSync(masters[r]))) {
        const t0 = Date.now();
        const scan = await laidScan(await fetchScan(row.source), row);
        const his = await hisMaps(p, row);
        const out = composite({
          n: N,
          his,
          scan,
          mix: row.mix,
          soften: row.soften ?? 0,
        });
        for (const r of ROLES) await raw3(out[r]).png().toFile(masters[r]);
        console.log(
          `${name}: baked in ${((Date.now() - t0) / 1000).toFixed(1)} s`,
        );
      }
      if (flag("masters")) continue;
      bytes[name] ??= {};
      for (const [k, side] of Object.entries(SIDE)) {
        bytes[name][k] ??= {};
        for (const role of ROLES) {
          const file = join(LAB, "ktx2", `${name}-${role}-${k}.ktx2`);
          if (flag("again") || !existsSync(file)) {
            const png =
              side === N
                ? await readFile(masters[role])
                : await sharp(masters[role])
                    .resize(side, side, { kernel: "lanczos3" })
                    .png()
                    .toBuffer();
            const { ktx2 } = await encodeImage(png, {
              role,
              flipY: true,
              rdo: 1,
            });
            await writeFile(file, ktx2);
          }
          const buf = await readFile(file);
          bytes[name][k][role] = buf.length;
          bytes[name][k][`${role}Sha256`] = sha(buf);
          console.log(
            `${name}-${role}-${k}.ktx2 ${(buf.length / 1048576).toFixed(2)} MB`,
          );
        }
      }
    }
  } finally {
    await p.close();
  }
  if (!flag("masters"))
    await writeFile(BYTES, `${JSON.stringify(bytes, null, 2)}\n`);
}
