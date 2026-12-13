// Fetches what the secret world's tiffin house is furnished with, all CC0,
// and saves it ready for the web (docs/superpowers/specs/2026-12-06-tiffin-house-design.md):
//
//   models/dickansh/tiffin/<name>.glb    Poly Haven's 1K glTF props: welded,
//                                        simplified to a budget, maps to WebP,
//                                        meshopt-compressed; index.json gives
//                                        each one's triangles, bytes and size
//   dickansh/tex/<name>/{color,normal,arm}.webp   1K surfaces (and a -sm copy
//                                        at 512 for phones), Poly Haven's or
//                                        ambientCG's; arm is AO, roughness,
//                                        metalness, the normal map OpenGL's
//   dickansh/sfx/<name>.mp3              Freesound's CC0 uploads, cut to the
//                                        useful part, mono, peak at -1 dB;
//                                        a loop's tail crossfaded into its head
//                                        so it repeats without a seam
//
// A part that moves (the fan's blades, the clock's hands, a lid) keeps its
// own pivot: its mesh is moved onto a child node first, so meshopt's
// quantising shifts that child and not the part. A prop stands with its
// origin at the centre of its base, except the fan (its ceiling mount) and
// the clock (the middle of its back, its face towards +z).
//
// Run `node scripts/tiffin-assets.mjs [models|textures|sounds] [--again]`
// (all three by default; what exists is kept unless --again). Behind a proxy,
// set NODE_USE_ENV_PROXY=1 so Node's fetch uses it; the sounds need ffmpeg.
// The downloads are kept under lab/tiffin-src/ (git-ignored); the output is
// committed, so the site never asks any of these services for anything, and
// public/cc0/README.md credits every one. No key is needed or printed.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Logger, NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  meshopt,
  prune,
  simplify,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { unzipSync } from "fflate";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LAB = join(ROOT, "lab", "tiffin-src");
const MODELS_OUT = join(ROOT, "public", "models", "dickansh", "tiffin");
const TEX_OUT = join(ROOT, "public", "dickansh", "tex");
const SFX_OUT = join(ROOT, "public", "dickansh", "sfx");
const UA = { "User-Agent": "cc0-asset-fetch" };
// Freesound's pages turn away a client that doesn't look like a browser
const BROWSER = {
  "User-Agent":
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
};

// name in the world → [Poly Haven id, triangle budget, colour map px, other maps px, origin]
export const MODELS = {
  fan: ["ceiling_fan", 8000, 512, 512, "as-is"],
  chair: ["plastic_monobloc_chair_01", 4000, 512, 512, "base-centre"],
  // _02, not _01: the same mesh, but _01's is ten times too big
  shelves: ["steel_frame_shelves_02", 4500, 512, 512, "base-centre"],
  cylinder: ["small_lpg_tank", 5000, 512, 256, "base-centre"],
  brasspot: ["brass_pot_01", 4000, 512, 256, "base-centre"],
  brasspot2: ["brass_pot_02", 3500, 512, 256, "base-centre"],
  brasspan: ["brass_pan_01", 4500, 512, 256, "base-centre"],
  enamelpot: ["pot_enamel_01", 5000, 512, 256, "base-centre"],
  steeljug: ["metal_jug", 4000, 512, 256, "base-centre"],
  jug: ["jug_01", 4000, 512, 256, "base-centre"],
  clock: ["wall_clock", 4000, 512, 256, "as-is"],
  crate: ["plastic_crate_01", 8000, 512, 256, "base-centre"],
  basket: ["wicker_basket_01", 6000, 512, 256, "base-centre"],
  chalkboard: ["standing_chalkboard_01", 2500, 512, 512, "base-centre"],
  bananas: ["bananas", 6000, 512, 256, "base-centre"],
  lemon: ["lemon", 1500, 256, 256, "base-centre"],
  board: ["wooden_cutting_board", 2000, 512, 256, "base-centre"],
  teaset: ["tea_set_01", 9000, 512, 256, "base-centre"],
};

// name → [where from, its id]
export const SURFACES = {
  hallfloor: ["polyhaven", "floor_tiles_06"], // the hall: chequered stone tiles
  walltile: ["ambientcg", "Tiles107"], // the kitchen's walls: white glazed squares
  granite: ["ambientcg", "Marble006"], // the counters: polished black stone
  steel: ["ambientcg", "Metal009"], // brushed steel: the tables' tops, the hood
  plaster: ["polyhaven", "plastered_wall_04"], // the hall's painted walls
  wood: ["polyhaven", "wood_table_001"], // the tables, the doors, the cash desk
  // (2026-12-13, the look pass: what was flat paint in the hall and the kitchen)
  // (a fourth: the side of the full copy, 1024 unless said; the -sm copy half of it)
  ceiling: ["polyhaven", "ceiling_interior", "grey", 512], // the ceilings: old distemper, its drips and patches, seen from 2 m below
  paint: ["polyhaven", "painted_plaster_wall", "grey"], // the hall's mint and the kitchen's butter paint, its colour the material's
  kfloor: ["polyhaven", "terracotta_floor_tiles"], // the kitchen: worn terracotta squares
  enamel: ["polyhaven", "blue_metal_plate", "grey"], // the cupboards: painted sheet steel, scratched, its colour the material's
};

// name → [Freesound id, start s, length s, loop crossfade s (0: one shot), kbps]
export const SOUNDS = {
  sizzle: [341938, 0.5, 4, 0.5, 80], // Sizzling meat 1, Qwirkie
  fry: [455653, 44, 5, 0.5, 80], // deep-fryer sizzle, Audeption
  steam: [383368, 3, 5, 0.5, 72], // a pressure cooker letting off steam, eduardogon
  boil: [635619, 10, 6, 0.5, 72], // a metal pot simmering on the stove, kyles
  whistle: [536520, 1.3, 2.5, 0, 80], // a pressure cooker's whistle, Jibanshil
  pour: [658711, 0.5, 2.5, 0, 80], // coffee poured into a cup, tlabrant1
  clatter: [33986, 0, 1.6, 0, 80], // dishes, moxobna
  ladle: [144184, 3.9, 1.4, 0, 80], // a pan scraped, lolamadeus
  bell: [685111, 0.75, 1.9, 0, 80], // a desk bell, tonmayster
  till: [584168, 1.4, 3.2, 0, 80], // an old cash register: keys, its bell, the drawer
  chop: [829282, 1.3, 2.5, 0, 80], // vegetables chopped on a board, megahope
  murmur: [508874, 30, 10, 1, 64], // a busy South Indian restaurant in Delhi, SoundEnsemble
  fan: [455671, 10, 6, 0.5, 64], // a ceiling fan at speed, kyles
  door: [451932, 8.1, 1.5, 0, 80], // a swinging door, kyles
  bite: [718593, 0.1, 0.95, 0, 80], // a crispy bite, JoMungus
  slurp: [568043, 0.1, 1.25, 0, 80], // a coffee slurp, benkenart
};

const args = process.argv.slice(2);
const AGAIN = args.includes("--again");
const kinds = args.filter((a) => !a.startsWith("--"));
const wanted = (kind) => kinds.length === 0 || kinds.includes(kind);

async function get(url, as = "json", headers = UA) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers, redirect: "follow" });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      if (as === "json") return await res.json();
      if (as === "text") return await res.text();
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  return null;
}

// a download kept in lab/, fetched once
async function cached(path, url, headers) {
  if (existsSync(path)) return readFile(path);
  const buf = await get(url, "buffer", headers);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buf);
  return buf;
}

async function readIndex(path) {
  return existsSync(path) ? JSON.parse(await readFile(path, "utf8")) : {};
}
// in the order the table above gives
const writeIndex = (path, index, order) =>
  writeFile(
    path,
    `${JSON.stringify(Object.fromEntries(Object.keys(order).flatMap((k) => (index[k] ? [[k, index[k]]] : []))), null, 2)}\n`,
  );
const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
const round = (v, places = 3) => Number(v.toFixed(places));

// ---- models

const triangles = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce(
      (n, p) =>
        n +
        (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) /
          3,
      0,
    );

async function model(io, name, [id, budget, tex, data, origin], index) {
  const out = join(MODELS_OUT, `${name}.glb`);
  if (existsSync(out) && !AGAIN && index[name]) return;
  const files = await get(`https://api.polyhaven.com/files/${id}`);
  const gltf = files.gltf["1k"].gltf;
  const dir = join(LAB, id);
  for (const [path, { url }] of [
    [basename(gltf.url), gltf],
    ...Object.entries(gltf.include ?? {}),
  ])
    await cached(join(dir, path), url);
  const doc = await io.read(join(dir, basename(gltf.url)));
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const parts = root.listNodes().filter((n) => n.getMesh());
  if (parts.length > 1) {
    for (const node of parts) {
      const mesh = node.getMesh();
      node.setMesh(null).addChild(doc.createNode("").setMesh(mesh));
    }
  }
  if (origin === "base-centre") {
    const { min, max } = getBounds(scene);
    const shift = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    for (const node of scene.listChildren())
      node.setTranslation(node.getTranslation().map((v, i) => v - shift[i]));
  }
  const before = triangles(doc);
  await doc.transform(dedup(), prune(), weld());
  // the error bound loosens a step at a time until the budget is met, never past 2%
  for (const error of [0.001, 0.002, 0.005, 0.01, 0.02]) {
    const now = triangles(doc);
    if (now <= budget * 1.05) break;
    await doc.transform(
      simplify({ simplifier: MeshoptSimplifier, ratio: budget / now, error }),
    );
  }
  const { min, max } = getBounds(scene);
  // colour at its size; normal, roughness and the rest at theirs
  const webp = (side, quality, slots) =>
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [side, side],
      quality,
      slots,
    });
  await doc.transform(
    webp(tex, 82, /baseColor|emissive/),
    webp(data, 75, /^(?!baseColor|emissive)/),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  const glb = await io.writeBinary(doc);
  await mkdir(MODELS_OUT, { recursive: true });
  await writeFile(out, glb);
  const tris = Math.round(triangles(doc));
  const size = max.map((v, i) => round(v - min[i]));
  index[name] = { src: id, bytes: glb.byteLength, tris, size, origin };
  const named = parts.map((n) => n.getName()).filter(Boolean);
  if (named.length > 1) index[name].parts = named;
  console.log(
    `${name.padEnd(10)} ${id.padEnd(26)} ${String(Math.round(before)).padStart(6)} → ${String(tris).padStart(5)} tris  ${kb(glb.byteLength).padStart(7)}  ${size.join(" × ")} m  min ${min.map((v) => round(v, 2)).join(",")}`,
  );
}

async function models() {
  await Promise.all([
    MeshoptEncoder.ready,
    MeshoptDecoder.ready,
    MeshoptSimplifier.ready,
  ]);
  const io = new NodeIO()
    .setLogger(new Logger(Logger.Verbosity.WARN))
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      "meshopt.encoder": MeshoptEncoder,
      "meshopt.decoder": MeshoptDecoder,
    });
  const path = join(MODELS_OUT, "index.json");
  const index = await readIndex(path);
  for (const [name, spec] of Object.entries(MODELS)) {
    try {
      await model(io, name, spec, index);
    } catch (e) {
      console.log(`${name}: skipped, ${e.message}`);
    }
  }
  await mkdir(MODELS_OUT, { recursive: true });
  await writeIndex(path, index, MODELS);
  const total = Object.values(index).reduce((n, m) => n + m.bytes, 0);
  console.log(`models: ${Object.keys(index).length}, ${kb(total)}`);
}

// ---- textures

// one greyscale map per channel, packed as Poly Haven's arm is: AO, roughness, metalness
async function packArm(ao, rough, metal) {
  const side = 1024;
  const grey = (buf, fill) =>
    buf
      ? sharp(buf)
          .resize(side, side, { fit: "fill" })
          .greyscale()
          .extractChannel(0)
          .raw()
          .toBuffer()
      : Buffer.alloc(side * side, fill);
  const [r, g, b] = await Promise.all([
    grey(ao, 255),
    grey(rough, 128),
    grey(metal, 0),
  ]);
  const rgb = Buffer.alloc(side * side * 3);
  for (let i = 0; i < side * side; i++)
    [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]] = [r[i], g[i], b[i]];
  return sharp(rgb, { raw: { width: side, height: side, channels: 3 } })
    .png()
    .toBuffer();
}

async function surfaceMaps(source, id) {
  if (source === "polyhaven") {
    const files = await get(`https://api.polyhaven.com/files/${id}`);
    const map = async (key) =>
      cached(join(LAB, "tex", id, `${key}.jpg`), files[key]["1k"].jpg.url);
    return {
      color: await map("Diffuse"),
      normal: await map("nor_gl"),
      arm: await map("arm"),
    };
  }
  const zip = unzipSync(
    new Uint8Array(
      await cached(
        join(LAB, "tex", `${id}_1K-JPG.zip`),
        `https://ambientcg.com/get?file=${id}_1K-JPG.zip`,
      ),
    ),
  );
  const pick = (suffix) => {
    const key = Object.keys(zip).find((k) => k.endsWith(`_${suffix}.jpg`));
    return key ? Buffer.from(zip[key]) : null;
  };
  return {
    color: pick("Color"),
    normal: pick("NormalGL"),
    arm: await packArm(
      pick("AmbientOcclusion"),
      pick("Roughness"),
      pick("Metalness"),
    ),
  };
}

async function textures() {
  for (const [name, [source, id, tint, full = 1024]] of Object.entries(SURFACES)) {
    const dir = join(TEX_OUT, name);
    if (existsSync(join(dir, "arm-sm.webp")) && !AGAIN) continue;
    await mkdir(dir, { recursive: true });
    const maps = await surfaceMaps(source, id);
    // a painted scan whose colour the material gives: its own made grey, light, so the
    // wear and the stains stay and the paint is whatever the room is painted
    if (tint === "grey")
      maps.color = await sharp(
        await sharp(maps.color)
          .greyscale()
          .normalise({ lower: 2, upper: 99 })
          .toBuffer(),
      )
        .linear(0.3, 255 * 0.66)
        .median(3) // (the scan's speckle, which costs bytes and reads as noise once it's this faint)
        .toBuffer();
    let bytes = 0;
    for (const [map, raw] of Object.entries(maps)) {
      for (const [suffix, side] of [
        ["", full],
        ["-sm", full / 2],
      ]) {
        const file = join(dir, `${map}${suffix}.webp`);
        await sharp(raw)
          .resize(side, side, { fit: "fill" })
          .webp({ quality: map === "color" ? 80 : 78, effort: 6 })
          .toFile(file);
        bytes += (await stat(file)).size;
      }
    }
    console.log(`${name.padEnd(10)} ${source} ${id}, ${kb(bytes)}`);
  }
}

// ---- sounds

const unescape = (s) =>
  s
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

// what the sound's own page says: its licence, title and author, and where its preview is
async function freesound(id) {
  const page = await get(`https://freesound.org/s/${id}/`, "text", BROWSER);
  const licence =
    /Go to the full license text" href="([^"]+)"/.exec(page)?.[1] ?? "";
  if (!licence.includes("publicdomain/zero/1.0"))
    throw new Error(`${id} is not CC0 (${licence || "no licence found"})`);
  const author = decodeURIComponent(
    /og:url" content="https:\/\/freesound\.org\/people\/([^/]+)\//.exec(
      page,
    )[1],
  );
  const heading = unescape(/og:title" content="([^"]*)"/.exec(page)[1]);
  const title = heading.endsWith(` by ${author}`)
    ? heading.slice(0, -` by ${author}`.length)
    : heading;
  const lq = /(https:\/\/cdn\.freesound\.org\/previews\/[^"]+)-lq\.mp3/.exec(
    page,
  )[1];
  return { author, title, preview: `${lq}-hq.mp3` };
}

// the cut: a one shot fades out at its end. A loop starts `fade` seconds in
// and runs `fade` past its length, and that tail crossfades (equal power)
// into the `fade` seconds it skipped, so its last sample leads into its first;
// two reads of the file, as ffmpeg's asplit stalls feeding acrossfade
function graph(start, length, fade) {
  const cut = (from, to) =>
    `aformat=sample_rates=44100:channel_layouts=mono,atrim=start=${from}:end=${to},asetpts=PTS-STARTPTS`;
  if (!fade)
    return `[0:a]${cut(start, start + length)},afade=t=in:d=0.005,afade=t=out:st=${length - 0.2}:d=0.2`;
  return `[0:a]${cut(start + fade, start + length + fade)}[body];[1:a]${cut(start, start + fade)}[head];[body][head]acrossfade=d=${fade}:c1=qsin:c2=qsin`;
}

// ffmpeg's report (it writes it to stderr), or its last words if it fails
function ffmpeg(argv) {
  const run = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...argv], {
    encoding: "utf8",
  });
  if (run.status !== 0)
    throw new Error(run.stderr.trim().split("\n").slice(-2).join(" "));
  return run.stderr;
}

// cut, then peak at -1 dB: measured first, then applied
function encode(input, out, [, start, length, fade, kbps]) {
  const inputs = ["-i", input, "-i", input];
  const filter = graph(start, length, fade);
  const report = ffmpeg([
    ...inputs,
    "-filter_complex",
    `${filter},volumedetect`,
    ..."-f null -".split(" "),
  ]);
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(report)?.[1] ?? 0);
  const mp3 = `-ac 1 -c:a libmp3lame -b:a ${kbps}k -map_metadata -1`.split(" ");
  ffmpeg([
    ...inputs,
    "-filter_complex",
    `${filter},volume=${(-1 - peak).toFixed(2)}dB`,
    ...mp3,
    out,
  ]);
}

function seconds(file) {
  const argv = "-v error -show_entries format=duration -of csv=p=0".split(" ");
  return round(
    Number(execFileSync("ffprobe", [...argv, file], { encoding: "utf8" })),
    2,
  );
}

async function sounds() {
  const path = join(SFX_OUT, "index.json");
  const index = await readIndex(path);
  await mkdir(SFX_OUT, { recursive: true });
  for (const [name, spec] of Object.entries(SOUNDS)) {
    const out = join(SFX_OUT, `${name}.mp3`);
    if (existsSync(out) && !AGAIN && index[name]) continue;
    const [id, , , fade] = spec;
    try {
      const { author, title, preview } = await freesound(id);
      const input = join(LAB, "sfx", `${id}.mp3`);
      await cached(input, preview, BROWSER);
      encode(input, out, spec);
      const length = seconds(out);
      index[name] = {
        freesound: id,
        title,
        author,
        licence: "CC0",
        seconds: length,
        loop: fade > 0,
      };
      console.log(
        `${name.padEnd(8)} ${String(id).padStart(6)} ${length}s ${kb((await stat(out)).size).padStart(6)}  ${title} (${author})`,
      );
    } catch (e) {
      console.log(`${name}: skipped, ${e.message}`);
    }
  }
  await writeIndex(path, index, SOUNDS);
  let total = 0;
  for (const name of Object.keys(index))
    total += (await stat(join(SFX_OUT, `${name}.mp3`))).size;
  console.log(`sounds: ${Object.keys(index).length}, ${kb(total)}`);
}

if (wanted("models")) await models();
if (wanted("textures")) await textures();
if (wanted("sounds")) await sounds();
