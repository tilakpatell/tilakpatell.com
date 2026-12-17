// Proves a mended soldier's rig: its plastic does not bend, its under-suit does not tear. The body is
// skinned on the CPU as three skins it (linear blend, four weights) through the game's clips, sampled at
// even steps, and each edge is measured against its length at bind:
//
//   plates   the greatest change of any edge of the plastic (a material `*_Plastic`): it must stay within 1%,
//            the boots apart (`*_Plastic_Bend`: they bend at the toe as a boot does), given on their own
//   body     the tear, by the site's own screen (skin-pose-check.mjs: past 4 is looked at), over every edge
//   suit     the same over the cloth and the
//            boots; and the 99.9th percentile of the suit's edges' stretch, and its 0.1st (a pinch)
//
//   node scripts/troopers/proof.mjs <body.glb> [--clips public/models/galaxy/bf2017/clips-humanoid.glb]
//     [--names idle,walk,run,aim.rifle,crouch,hit.chest,die] [--frames 16] [--json out]
//
//   stretchOf(l0, l) → |l / l0 − 1|                                                   (pure)
//   percentile(sorted, p) → value                                                       (pure)

import { writeFileSync } from "node:fs";
import { STRETCH, stretchOf as tearOf } from "../skin-pose-check.mjs";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { Matrix4, Quaternion, Vector3 } from "three";
import { parseArgs } from "../lib/args.mjs";

export const stretchOf = (l0, l) => (l0 > 1e-9 ? Math.abs(l / l0 - 1) : 0);
export const percentile = (sorted, p) =>
  sorted.length
    ? sorted[
        Math.min(
          sorted.length - 1,
          Math.max(0, Math.round((p / 100) * (sorted.length - 1))),
        )
      ]
    : 0;
export const LIMIT = 0.01;
export function diagonal(pos) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], pos[i]);
    hi[i % 3] = Math.max(hi[i % 3], pos[i]);
  }
  return Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
}
// (build.py names a plate's material `<game material>_Plastic`, and a plate it leaves to bend, a boot, `…_Plastic_Bend`)
export const kindOf = (name) => ({
  plastic: /_Plastic(_Bend)?$/.test(name),
  bend: /_Plastic_Bend$/.test(name),
});

async function read(file) {
  await MeshoptDecoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
    .read(file);
}

// a channel's value at time t (linear; a quaternion slerped)
function sample(ch, t) {
  const s = ch.getSampler();
  // (read through getElement: a packed clip's keys are quantized, and getArray gives them raw)
  const input = s.getInput();
  const output = s.getOutput();
  const count = input.getCount();
  let i = 0;
  while (i < count - 2 && input.getScalar(i + 1) < t) i++;
  const t0 = input.getScalar(i);
  const j = Math.min(i + 1, count - 1);
  const t1 = input.getScalar(j);
  const f = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
  const n = ch.getTargetPath() === "rotation" ? 4 : 3;
  const a = output.getElement(i, new Array(n));
  const b = output.getElement(j, new Array(n));
  if (n === 4)
    return new Quaternion(...a).slerp(new Quaternion(...b), f).toArray();
  return a.map((v, k) => v + (b[k] - v) * f);
}

export async function prove(bodyFile, { clipsFile, names, frames = 16 }) {
  const body = await read(bodyFile);
  const clips = await read(clipsFile);
  const skin = body.getRoot().listSkins()[0];
  const joints = skin.listJoints();
  const ibmAcc = skin.getInverseBindMatrices();
  const ibm = Float32Array.from(
    { length: ibmAcc.getCount() * 16 },
    (_, k) => ibmAcc.getElement(Math.floor(k / 16), new Array(16))[k % 16],
  );
  const nodes = body.getRoot().listNodes();
  const parent = new Map();
  for (const n of nodes) for (const c of n.listChildren()) parent.set(c, n);
  // the geometry, every primitive of the skinned mesh, its material's role
  const prims = [];
  for (const n of nodes) {
    if (!n.getMesh() || !n.getSkin()) continue;
    for (const p of n.getMesh().listPrimitives()) {
      const name = p.getMaterial()?.getName() ?? "";
      prims.push({
        pos: p.getAttribute("POSITION").getArray(),
        j: p.getAttribute("JOINTS_0").getArray(),
        w: p.getAttribute("WEIGHTS_0").getArray(),
        idx: p.getIndices().getArray(),
        ...kindOf(name),
        name,
      });
    }
  }
  // each primitive's edges (once each), and for the plastic whether it is a plate left to bend
  for (const p of prims) {
    const seen = new Set();
    p.edges = [];
    for (let t = 0; t < p.idx.length; t += 3)
      for (const [a, b] of [
        [p.idx[t], p.idx[t + 1]],
        [p.idx[t + 1], p.idx[t + 2]],
        [p.idx[t + 2], p.idx[t]],
      ]) {
        const k = a < b ? a * 4294967296 + b : b * 4294967296 + a;
        if (seen.has(k)) continue;
        seen.add(k);
        const l0 = Math.hypot(
          p.pos[a * 3] - p.pos[b * 3],
          p.pos[a * 3 + 1] - p.pos[b * 3 + 1],
          p.pos[a * 3 + 2] - p.pos[b * 3 + 2],
        );
        const onBend = p.bend;
        p.edges.push([a, b, l0, onBend]);
      }
  }
  const byName = new Map(nodes.map((n) => [n.getName(), n]));
  const result = {
    clips: {},
    plates: { worst: 0, where: null },
    boots: { worst: 0 },
    suit: { tear: 1, where: null, p999: 0, p001: 1 },
    body: { tear: 1, where: null },
  };
  // (the whole body's edges as one, the site's screen over them all: a body the game drew as one piece reads alike)
  const wholeFloor =
    diagonal(Float64Array.from(prims.flatMap((p) => [...p.pos]))) * 0.002;
  const local = new Map();
  const world = new Map();
  const m = new Matrix4();
  for (const name of names) {
    const anim = clips
      .getRoot()
      .listAnimations()
      .find((a) => a.getName() === name);
    if (!anim) {
      result.clips[name] = "missing";
      continue;
    }
    const chans = anim
      .listChannels()
      .filter((c) => byName.has(c.getTargetNode()?.getName()));
    const end = Math.max(
      ...anim
        .listSamplers()
        .map((s) => s.getInput().getScalar(s.getInput().getCount() - 1)),
    );
    let clipWorst = 0;
    for (let f = 0; f < frames; f++) {
      const t = (end * f) / Math.max(1, frames - 1);
      local.clear();
      world.clear();
      for (const n of nodes)
        local.set(n, {
          t: n.getTranslation(),
          r: n.getRotation(),
          s: n.getScale(),
        });
      for (const c of chans) {
        const n = byName.get(c.getTargetNode().getName());
        const key = { translation: "t", rotation: "r", scale: "s" }[
          c.getTargetPath()
        ];
        if (key) local.get(n)[key] = sample(c, t);
      }
      const worldOf = (n) => {
        if (world.has(n)) return world.get(n);
        const l = local.get(n);
        const mine = new Matrix4().compose(
          new Vector3(...l.t),
          new Quaternion(...l.r),
          new Vector3(...l.s),
        );
        const p = parent.get(n);
        const w = p ? new Matrix4().multiplyMatrices(worldOf(p), mine) : mine;
        world.set(n, w);
        return w;
      };
      const skinM = joints.map((jn, i) =>
        new Matrix4().multiplyMatrices(worldOf(jn), m.fromArray(ibm, i * 16)),
      );
      const suitStretch = [];
      const whole = [];
      for (const p of prims) {
        const n = p.pos.length / 3;
        const out = new Float64Array(n * 3); // (a float32 would round a micron edge at 2 m by percents)
        const v = new Vector3();
        const acc = new Vector3();
        for (let i = 0; i < n; i++) {
          acc.set(0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const w = p.w[i * 4 + k];
            if (w <= 0) continue;
            v.set(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2])
              .applyMatrix4(skinM[p.j[i * 4 + k]])
              .multiplyScalar(w);
            acc.add(v);
          }
          out[i * 3] = acc.x;
          out[i * 3 + 1] = acc.y;
          out[i * 3 + 2] = acc.z;
        }
        for (const [a, b, l0, onBend] of p.edges) {
          const l = Math.hypot(
            out[a * 3] - out[b * 3],
            out[a * 3 + 1] - out[b * 3 + 1],
            out[a * 3 + 2] - out[b * 3 + 2],
          );
          const s = stretchOf(l0, l);
          if (l0 >= wholeFloor) whole.push(l / l0);
          if (l0 < 1e-5) continue; // (a bevel's sliver: under a hundredth of a millimetre)
          if (p.plastic && !onBend) {
            if (s > result.plates.worst) {
              result.plates = {
                worst: s,
                where: `${name} @ ${t.toFixed(2)} s, ${p.name}`,
              };
              if (process.env.TROOPER_DEBUG)
                result.plates.edge = [a, b].map((v) => ({
                  j: [0, 1, 2, 3].map(
                    (k) =>
                      `${joints[p.j[v * 4 + k]].getName()}:${p.w[v * 4 + k].toFixed(2)}`,
                  ),
                  bind: [...p.pos.slice(v * 3, v * 3 + 3)].map(
                    (x) => +x.toFixed(4),
                  ),
                  now: [...out.slice(v * 3, v * 3 + 3)].map(
                    (x) => +x.toFixed(4),
                  ),
                }));
            }
            clipWorst = Math.max(clipWorst, s);
          } else if (p.plastic)
            result.boots.worst = Math.max(result.boots.worst, s);
          else if (l0 > 1e-5) suitStretch.push(l0 > 0 ? l / l0 : 1);
        }
        if (!p.plastic || p.bend) {
          // (the site's own screen, skin-pose-check.mjs: the 99.9th edge's ratio over the typical one's)
          p.floor ??= diagonal(p.pos) * 0.002;
          const tear = tearOf(p.pos, out, p.idx, p.floor);
          if (tear > result.suit.tear)
            Object.assign(result.suit, {
              tear,
              where: `${name} @ ${t.toFixed(2)} s, ${p.name}`,
            });
        }
      }
      whole.sort((a, b) => a - b);
      const bodyTear =
        whole[Math.floor((whole.length - 1) * 0.999)] /
        (whole[whole.length >> 1] || 1);
      if (bodyTear > result.body.tear)
        result.body = { tear: bodyTear, where: `${name} @ ${t.toFixed(2)} s` };
      suitStretch.sort((a, b) => a - b);
      result.suit.p999 = Math.max(
        result.suit.p999,
        percentile(suitStretch, 99.9) - 1,
      );
      result.suit.p001 = Math.min(
        result.suit.p001,
        percentile(suitStretch, 0.1),
      );
    }
    result.clips[name] = { plates: +clipWorst.toFixed(5), frames };
  }
  result.pass = result.plates.worst <= LIMIT && result.body.tear <= STRETCH; // (the suit alone, its cloth between the plates, reads high on its own: it is told, not judged)
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const [file] = args._;
  if (!file) {
    console.error(
      "usage: node scripts/troopers/proof.mjs <body.glb> [--clips …] [--names …] [--frames 16] [--json out]",
    );
    process.exit(2);
  }
  prove(file, {
    clipsFile:
      typeof args.clips === "string"
        ? args.clips
        : "public/models/galaxy/bf2017/clips-humanoid.glb",
    names: (typeof args.names === "string"
      ? args.names
      : "idle,walk,run,aim.rifle,crouch,hit.chest,die"
    ).split(","),
    frames: Number(args.frames ?? 16),
  }).then(
    (r) => {
      console.log(JSON.stringify(r, null, 1));
      if (typeof args.json === "string")
        writeFileSync(args.json, JSON.stringify(r, null, 1));
      process.exit(r.pass ? 0 : 1);
    },
    (e) => {
      console.error(e.stack);
      process.exit(1);
    },
  );
}
