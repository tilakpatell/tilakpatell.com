// Whether a mended soldier holds his rifle: the game's own first-person mesh of it hung at the body's
// Wep_Root as the site hangs a gun (classWeapon.js: the game models its guns in that socket's frame, the
// grip at the origin), the body posed by three through the game's clips, and each fingertip's distance to
// the gun's surface (its nearest vertex) read at even steps. A hand that holds has every fingertip within
// REACH of the gun; the right hand is judged in every clip given, the left (on the foregrip) is told.
//
//   node scripts/troopers/grip.mjs <body.glb> <gun.glb> [--clips public/models/galaxy/bf2017/clips-humanoid.glb]
//     [--names aim.rifle,walk,run,crouch,idle] [--frames 12] [--json out]
//
//   TIPS(side) → the five fingertip bones                                              (pure)
//   nearest(cloud, point) → the distance from point to the cloud's nearest point        (pure)
//   verdict({ right }, reach) → { held, worst }                                         (pure)

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { parseGlb } from "../../src/lib/three/fixtures/glb.js";

export const REACH = 0.03; // (a fingertip bone sits under a centimetre of glove; a finger round a grip is within three)

export const TIPS = (side) =>
  ["Thumb", "Index", "Middle", "Ring", "Pinky"].map((f) => `${side}Hand${f}4`);

export function nearest(cloud, [x, y, z]) {
  let best = Infinity;
  for (let i = 0; i < cloud.length; i += 3) {
    const d =
      (cloud[i] - x) ** 2 + (cloud[i + 1] - y) ** 2 + (cloud[i + 2] - z) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function verdict({ right }, reach = REACH) {
  const worst = Math.max(...right);
  return { held: worst <= reach, worst };
}

// the gun's vertices as modelled (in Wep_Root's frame: its bind puts Wep_Root at the origin)
async function gunCloud(file) {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
  const out = [];
  const e = [];
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) {
      const a = p.getAttribute("POSITION");
      for (let i = 0; i < a.getCount(); i++) out.push(...a.getElement(i, e));
    }
  return Float32Array.from(out);
}

export async function grip(
  bodyFile,
  gunFile,
  { clipsFile, names, frames = 12 },
) {
  const [body, pack, cloud] = await Promise.all([
    parseGlb(bodyFile),
    parseGlb(clipsFile),
    gunCloud(gunFile),
  ]);
  const model = body.scene;
  // (as walrus.js's clipsFor: a clip's tracks on the bones this body has, each clip from the body's rest)
  const bones = new Map();
  model.traverse(
    (o) => o.isBone && o.name && !bones.has(o.name) && bones.set(o.name, o),
  );
  const clips = Object.fromEntries(
    pack.animations.map((c) => [
      c.name,
      new THREE.AnimationClip(
        c.name,
        c.duration,
        c.tracks.filter((t) =>
          bones.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName),
        ),
      ),
    ]),
  );
  const rest = [...bones.values()].map((b) => [
    b,
    b.position.clone(),
    b.quaternion.clone(),
    b.scale.clone(),
  ]);
  const atRest = () =>
    rest.forEach(
      ([b, p, q, s]) => (
        b.position.copy(p),
        b.quaternion.copy(q),
        b.scale.copy(s)
      ),
    );
  const root = model.getObjectByName("Wep_Root");
  const world = new THREE.Vector3();
  const local = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  const out = { clips: {}, held: true, worst: 0, where: null };
  for (const name of names) {
    if (!clips[name]) {
      out.clips[name] = { missing: true };
      continue;
    }
    atRest();
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clips[name]).play();
    const per = { right: [], left: [] };
    for (let f = 0; f < frames; f++) {
      mixer.setTime((clips[name].duration * f) / Math.max(1, frames - 1));
      model.updateMatrixWorld(true);
      inv.copy(root.matrixWorld).invert();
      for (const [side, key] of [
        ["Right", "right"],
        ["Left", "left"],
      ]) {
        const d = TIPS(side).map((tip) => {
          model.getObjectByName(tip).getWorldPosition(world);
          local.copy(world).applyMatrix4(inv); // (into the gun's frame, where its cloud is)
          return nearest(cloud, local.toArray());
        });
        per[key].push(d);
      }
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    const worstOf = (rows) => rows.map((d) => Math.max(...d));
    const right = worstOf(per.right);
    const v = verdict({ right: [Math.max(...right)] });
    out.clips[name] = {
      right: {
        worst: +v.worst.toFixed(4),
        median: +[...right].sort((a, b) => a - b)[right.length >> 1].toFixed(4),
        tips: per.right[right.indexOf(Math.max(...right))].map(
          (x) => +x.toFixed(4),
        ),
      },
      left: {
        worst: +Math.max(...worstOf(per.left)).toFixed(4),
        best: +Math.min(...worstOf(per.left)).toFixed(4),
      },
      held: v.held,
    };
    if (v.worst > out.worst)
      Object.assign(out, { worst: v.worst, where: name });
    out.held &&= v.held;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { parseArgs } = await import("node:util");
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      clips: { type: "string" },
      names: { type: "string" },
      frames: { type: "string" },
      json: { type: "string" },
    },
  });
  const [bodyFile, gunFile] = positionals;
  if (!bodyFile || !gunFile) {
    console.error(
      "usage: node scripts/troopers/grip.mjs <body.glb> <gun.glb> [--clips …] [--names …] [--frames 12] [--json out]",
    );
    process.exit(2);
  }
  const r = await grip(bodyFile, gunFile, {
    clipsFile: args.clips ?? "public/models/galaxy/bf2017/clips-humanoid.glb",
    names: (args.names ?? "aim.rifle,walk,run,crouch,idle").split(","),
    frames: Number(args.frames ?? 12),
  });
  console.log(JSON.stringify(r, null, 1));
  if (args.json) writeFileSync(args.json, JSON.stringify(r, null, 1));
  process.exit(r.held ? 0 : 1);
}
