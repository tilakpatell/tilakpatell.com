// Dresses a mended soldier (build.py's mesh) in its maps (crew-paint/troopers.py's) and its finishes, so the
// look lives in the file and every scene, on either renderer, draws the same soldier: the plastic under a
// clear coat (KHR_materials_clearcoat), the under-suit and the rest on the same maps without it, the lenses
// dark glass, the recesses dark. Then gltfpack makes the maps KTX2 (colour ETC1S, normal and ORM UASTC) and
// the mesh meshopt-compressed (docs/assets/characters.md).
//
//   node scripts/troopers/dress.mjs <mesh.glb> <maps dir> <out.glb> [--gltfpack <exe>] [--png]
//
//   png   leave the maps PNG (for a look before the encode)

import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  KHRMaterialsClearcoat,
} from "@gltf-transform/extensions";
import { parseArgs } from "../lib/args.mjs";

// the finishes, by what a material is; a game material's name with `_Plastic` is its plastic
export const FINISH = {
  plastic: { clearcoat: 1, clearcoatRoughness: 0.06, doubleSided: true },
  glass: {
    color: [0.006, 0.011, 0.009, 1],
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  },
  recess: { color: [0.022, 0.022, 0.022, 1], roughness: 0.55 },
};

// what a material of build.py's is: { maps: <the game material whose maps it wears> | null, finish }
// gltfpack's packing: meshopt, the maps KTX2 (colour ETC1S, normal and ORM UASTC), normals and materials kept
const PACK = [
  "-c",
  "-kn",
  "-km",
  "-tc",
  "color",
  "-tu",
  "normal",
  "-tu",
  "attrib",
  "-tj",
  "4",
];
// the distance cuts (docs/assets/characters.md): about 40k, 15k, 5k and 1.2k triangles, their maps to suit
export const CUTS = [
  { name: "lod1", triangles: 40000, maps: 2048 },
  { name: "lod2", triangles: 15000, maps: 1024, error: 0.05 },
  { name: "lod3", triangles: 5000, maps: 512, error: 0.2 },
  { name: "lod4", triangles: 1200, maps: 256, error: 0.3 },
];
// the errors tried for a cut, and the one taken: nearest the mark (within half as much again either way) of
// those that keep every part, else nearest of all; a fixed error landed the stormtrooper's 5k cut on 8,934
// triangles and its 1.2k on 246, the seams falling differently on each body
export const LADDER = [0.02, 0.035, 0.05, 0.08, 0.12, 0.2, 0.3, 0.5, 1];
export function pickError(trials, target, parts) {
  const off = (t) => Math.abs(Math.log(t.triangles / target));
  const near = (list) => list.reduce((a, b) => (off(b) < off(a) ? b : a));
  const whole = trials.filter(
    (t) => t.parts === parts && off(t) < Math.log(1.5),
  );
  return near(whole.length ? whole : trials).error;
}
export function cutArgs(plain, out, triangles, cut, error = cut.error) {
  const args = [
    "-i",
    plain,
    "-o",
    out.replace(/\.glb$/, `.${cut.name}.glb`),
    "-si",
    (cut.triangles / triangles).toFixed(4),
  ];
  // (under 40,000 the simplifier stops at the map's seams short of the mark. The sloppy one (-sa) gets there
  // by ignoring them, and smears the black cloth across the white plates; instead a seam is crossed only
  // where the maps on its two sides agree (-sp), with the error let grow as the cut is seen from further)
  if (cut.error) args.push("-sp", "-se", String(error));
  return [...args, "-tl", String(cut.maps), ...PACK];
}

export function roleOf(name) {
  if (name === "Lens_Glass") return { maps: null, finish: "glass" };
  if (name === "Recess_Dark") return { maps: null, finish: "recess" };
  const plate = name.match(/^(.*)_Plastic(?:_Bend)?$/); // (a boot bends; it is the same plastic)
  if (plate) return { maps: plate[1], finish: "plastic" };
  return { maps: name, finish: null };
}

export async function dress(
  meshFile,
  mapsDir,
  out,
  { gltfpack = null, png = false, cuts = CUTS } = {},
) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(meshFile);
  const coat = doc.createExtension(KHRMaterialsClearcoat);
  const textures = new Map();
  const tex = (file, mime = "image/png") => {
    if (!textures.has(file))
      textures.set(
        file,
        doc
          .createTexture(basename(file))
          .setImage(readFileSync(file))
          .setMimeType(mime)
          .setURI(basename(file)),
      );
    return textures.get(file);
  };
  const said = [];
  for (const m of doc.getRoot().listMaterials()) {
    const role = roleOf(m.getName());
    const f = FINISH[role.finish] ?? {};
    if (role.maps) {
      const at = (kind) => join(mapsDir, `${role.maps}-${kind}.png`);
      const orm = tex(at("orm"));
      m.setBaseColorTexture(tex(at("color"))).setBaseColorFactor([1, 1, 1, 1]);
      m.setNormalTexture(tex(at("normal")));
      m.setOcclusionTexture(orm)
        .setMetallicRoughnessTexture(orm)
        .setMetallicFactor(1)
        .setRoughnessFactor(1);
    } else {
      m.setBaseColorTexture(null)
        .setNormalTexture(null)
        .setOcclusionTexture(null)
        .setMetallicRoughnessTexture(null);
      m.setBaseColorFactor(f.color)
        .setMetallicFactor(0)
        .setRoughnessFactor(f.roughness);
    }
    m.setDoubleSided(Boolean(f.doubleSided));
    if (f.clearcoat)
      m.setExtension(
        "KHR_materials_clearcoat",
        coat
          .createClearcoat()
          .setClearcoatFactor(f.clearcoat)
          .setClearcoatRoughnessFactor(f.clearcoatRoughness),
      );
    said.push(
      `${m.getName()}: ${role.maps ? `${role.maps}'s maps` : "flat"}${f.clearcoat ? ", clear coat" : ""}`,
    );
  }
  // (a texture build.py's placeholder left unused)
  for (const t of doc.getRoot().listTextures())
    if (![...textures.values()].includes(t)) t.dispose();
  const plain = png ? out : out.replace(/\.glb$/, ".png.glb");
  await io.write(plain, doc);
  if (!png) {
    const exe =
      gltfpack ??
      "C:/Users/tilak/Downloads/BF2_Extract/tools_ext/gltfpack/gltfpack.exe";
    const pack = (args) => {
      const r = spawnSync(exe, args, { stdio: "inherit" });
      if (r.status !== 0) throw new Error(`gltfpack failed (${r.status})`);
    };
    pack(["-i", plain, "-o", out, ...PACK]);
    // the distance cuts, from the same lossless file, each with its maps made smaller
    const triangles = doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
    const trial = join(dirname(out), `.${basename(out, ".glb")}.trial.gltf`);
    const landed = [];
    for (const c of cuts) {
      let error = c.error;
      if (c.error) {
        const trials = LADDER.map((e) => {
          const r = spawnSync(
            exe,
            [
              ...cutArgs(plain, trial, triangles, c, e).slice(0, 6),
              "-sp",
              "-se",
              String(e),
              "-kn",
              "-km",
              "-noq",
              "-v",
            ],
            { encoding: "utf8" },
          );
          const m = `${r.stdout}${r.stderr}`.match(
            /output: (\d+) mesh primitives \((\d+) triangles/,
          );
          return {
            error: e,
            parts: Number(m?.[1] ?? 0),
            triangles: Number(m?.[2] ?? 0),
          };
        }).filter((t) => t.triangles);
        const parts = Math.max(...trials.map((t) => t.parts));
        error = pickError(trials, c.triangles, parts);
        landed.push(
          `${c.name} ${c.triangles} → ${trials.find((t) => t.error === error).triangles} (error ${error})`,
        );
      } else landed.push(`${c.name} ${c.triangles}`);
      pack(cutArgs(plain, out, triangles, c, error));
    }
    for (const f of [trial, trial.replace(/\.gltf$/, ".bin")])
      rmSync(f, { force: true });
    said.push(`cuts: ${landed.join(", ")} (of ${triangles})`);
  }
  return said;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const [mesh, maps, out] = args._;
  if (!mesh || !maps || !out) {
    console.error(
      "usage: node scripts/troopers/dress.mjs <mesh.glb> <maps dir> <out.glb> [--gltfpack <exe>] [--png]",
    );
    process.exit(2);
  }
  dress(mesh, maps, out, {
    gltfpack: typeof args.gltfpack === "string" ? args.gltfpack : null,
    png: Boolean(args.png),
  }).then(
    (said) => console.log(said.join("\n")),
    (e) => {
      console.error(e.message);
      process.exit(1);
    },
  );
}
