// The soldiers' library: every soldier the 2017 game has and the site had
// not brought in, as the game made them (scripts/bf2017-import.mjs --full
// --rig --crew --join: the game's LOD0, its whole skeleton, its own maps at
// up to 2,048, a light and a far cut), written to a folder on the PC and sent
// to the private bucket under characters/library/v1/. Never to the public
// address: they are another company's models (docs/assets/characters.md).
//
//   node scripts/troopers/library.mjs [--only <kind>,…] [--root C:/Users/tilak/Downloads/BF2_Extract] [--out C:/Users/tilak/characters-library/v1]
//   node --env-file=<main checkout>/.env.local scripts/troopers/library.mjs --publish [--dry]
//
//   (no --publish)  imports each row of library.json, then writes
//                   <out>/library.tsv: each file's path, bytes and sha256
//   publish         sends what library.tsv lists with scripts/bucket-put.mjs
//                   --keep (nothing on the bucket is replaced), to
//                   bf2017-assets under characters/library/v1/
//
// An import is a heavy job on the shared PC: run it through the PC's queue.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "../lib/args.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const LIBRARY = join(HERE, "library.json");
export const BUCKET = "bf2017-assets";
export const PREFIX = "characters/library/v1/";
const KIND = /^[a-z0-9]+$/;
// (the sequel era and the campaign's third act are never shown: bf2017-import.mjs refuses them too)
const SEQUEL = /newera|_ep[789]|act3|kyloren|finn|rey|phasma|glebgang/;

export const readLibrary = (file = LIBRARY) =>
  JSON.parse(readFileSync(file, "utf8")).kinds;

// what is wrong with the rows, as sentences (none: they are good); `taken`
// is the kinds the site already has (src/lib/cast/bodies.js), `known` the
// manifest's names when it is on this PC
export function problems(rows, { taken = new Set(), known = null } = {}) {
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    if (!KIND.test(r.kind ?? ""))
      out.push(`${r.kind}: a kind is letters and digits`);
    if (seen.has(r.kind)) out.push(`${r.kind}: twice`);
    seen.add(r.kind);
    if (taken.has(r.kind))
      out.push(`${r.kind}: the site has it already (bodies.js)`);
    if (!r.as) out.push(`${r.kind}: no 'as'`);
    for (const name of [r.body, ...(r.parts ?? [])]) {
      if (typeof name !== "string" || !name.startsWith("characters/"))
        out.push(`${r.kind}: ${name} is not a manifest name`);
      else if (SEQUEL.test(name)) out.push(`${r.kind}: ${name} is sequel-era`);
      else if (known && !known.has(name))
        out.push(`${r.kind}: ${name} is not in the manifest`);
    }
  }
  return out;
}

// the import's options for a row
export const importOpts = (row, { root, out }) => ({
  kind: row.kind,
  as: row.as,
  rig: true,
  crew: true,
  full: true,
  join: true,
  far: Boolean(row.far),
  ...(row.parts?.length ? { parts: row.parts.join(",") } : {}),
  root,
  out,
  credits: join(out, "credits.json"),
  catalog: false,
});

// every file under a folder, as paths relative to it (forward slashes)
export function filesUnder(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(relative(dir, p).replace(/\\/g, "/"));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// library.tsv's lines: path, bytes, sha256
export const ledger = (root, paths) =>
  paths.map(
    (p) =>
      `${p}\t${statSync(join(root, p)).size}\t${sha256(readFileSync(join(root, p)))}`,
  );

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = resolve(
    typeof args.root === "string"
      ? args.root
      : "C:/Users/tilak/Downloads/BF2_Extract",
  );
  const out = resolve(
    typeof args.out === "string"
      ? args.out
      : "C:/Users/tilak/characters-library/v1",
  );
  const tsv = join(out, "library.tsv");
  if (args.publish) {
    if (!existsSync(tsv)) throw new Error(`no ${tsv}: import first`);
    const paths = readFileSync(tsv, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => l.split("\t")[0]);
    const list = join(out, "library.list");
    writeFileSync(list, `${paths.join("\n")}\n`);
    const r = spawnSync(
      process.execPath,
      [
        join(HERE, "..", "bucket-put.mjs"),
        "--root",
        out,
        "--list",
        list,
        "--bucket",
        BUCKET,
        "--prefix",
        PREFIX,
        "--keep",
        ...(args.dry ? ["--dry"] : []),
      ],
      { stdio: "inherit" },
    );
    return r.status ?? 1;
  }
  const rows = readLibrary();
  const { BODIES } = await import("../../src/lib/cast/bodies.js");
  const manifest = join(root, "web", "models.jsonl");
  const known = existsSync(manifest)
    ? new Set(
        readFileSync(manifest, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l).name),
      )
    : null;
  const bad = problems(rows, { taken: new Set(Object.keys(BODIES)), known });
  if (bad.length) throw new Error(bad.join("\n"));
  const only =
    typeof args.only === "string" ? new Set(args.only.split(",")) : null;
  const { importModel } = await import("../bf2017-import.mjs");
  const failed = [];
  // (the importer adds each kind's credit to this file, which it reads first: an empty one to start)
  mkdirSync(out, { recursive: true });
  if (!existsSync(join(out, "credits.json")))
    writeFileSync(join(out, "credits.json"), "{}\n");
  for (const row of rows.filter((r) => !only || only.has(r.kind))) {
    console.log(`\n== ${row.kind}`);
    try {
      await importModel(row.body, importOpts(row, { root, out }));
    } catch (e) {
      failed.push(row.kind);
      console.error(`  ${row.kind} failed: ${e.message}`);
    }
  }
  const lines = ledger(
    out,
    filesUnder(out).filter((p) => p.endsWith(".glb")),
  );
  writeFileSync(tsv, `${lines.join("\n")}\n`);
  console.log(
    `\n${lines.length} files in ${tsv}${failed.length ? `; failed: ${failed.join(", ")}` : ""}`,
  );
  return failed.length ? 1 : 0;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      console.error(e.message);
      process.exit(1);
    },
  );
}
