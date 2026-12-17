// Clips carried from the crowd's library (lib/three/clipLibrary.js: Meshy's
// 24 bones) onto the 2017 game's skeleton (lib/three/walrusRig.js), as a
// pack beside the game's own (public/models/galaxy/bf2017/clips-<pack>.glb),
// for the figures who stand on that skeleton: the open world's Han and
// Chewbacca sitting, listening, giving, getting up.
//
// Each clip is played on the skeleton of its own file; each bone's turn away
// from its rest, in the model's space (the armature above the hips counted
// on both sides), is laid on the game bone of the same role at its own rest
// (lib/three/strokes.js: rigTarget, GAME_NAMES) and taken back under its
// parent as posed. The hips travel as the source's do, scaled from one hip
// height to the other, then raised or lowered so the lower foot stands where
// the source's does (on the floor while the source's is planted, never in
// it). The bones the crowd has none of (the fingers, the
// roll and cloth bones) keep a pose: the fingers the game's own idle's
// (relaxed, never the flat bind), the rest at their rest. The pack keeps the
// game's skeleton as its nodes, as bf2017-clips.mjs writes them, each clip
// named as the library names it, with extras { source, fps, loop }.
//
//   node scripts/rig-carry.mjs --to <body.glb> --skeleton <clips-pack.glb> --out <clips-x.glb>
//        --clips jump.land,stand.up,draw.shoot!=draw.pistol,… [--pack carry] [--fps 30] [--hands idle]
//     (`from=to` names the carried clip; a `!` after the source mirrors it, left for right)
//
//   carryFrame(srcLocals, source, target) → { [target bone]: Quaternion }   one frame (pure maths)
//   sourceOf(bones, parents, localOf, hipsParentQ) → each role bone's turn in the model's space, chained from the hips
//   CHILD, alignOf(srcAt, tgtAt, names) → the turn laying each target limb's rest direction on the source's
//   hipsOffset(delta, parentQ, parentScale, k) → the hips' local offset for a model-space move (pure)

import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import * as THREE from "three";
import { parse, srcImport } from "./skin-clip-check.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FINGER = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d+$/;

// a rig's rest, the turns of its 22 role bones in the model's space: each chained down from the hips under
// the hips' parent's own turn (an armature's), from the local rests given
export function sourceOf(
  STROKE_BONES,
  SOURCE_PARENT,
  localOf,
  hipsParentQ = new THREE.Quaternion(),
) {
  const world = {};
  for (const b of STROKE_BONES) {
    const q = localOf(b);
    if (!q) continue;
    const p = SOURCE_PARENT[b];
    world[b] = p
      ? world[p].clone().multiply(q)
      : hipsParentQ.clone().multiply(q);
  }
  return world;
}

// a limb's child, to read which way it points at rest
export const CHILD = {
  LeftShoulder: "LeftArm",
  LeftArm: "LeftForeArm",
  LeftForeArm: "LeftHand",
  RightShoulder: "RightArm",
  RightArm: "RightForeArm",
  RightForeArm: "RightHand",
  LeftUpLeg: "LeftLeg",
  LeftLeg: "LeftFoot",
  LeftFoot: "LeftToeBase",
  RightUpLeg: "RightLeg",
  RightLeg: "RightFoot",
  RightFoot: "RightToeBase",
};

// the turn that lays each target limb's rest direction onto the source's (two rests that differ, arms
// lower in one, would otherwise carry the difference into every pose): { [target bone]: Quaternion }
export function alignOf(srcAt, tgtAt, names) {
  const out = {};
  for (const [b, c] of Object.entries(CHILD)) {
    const s0 = srcAt(b),
      s1 = srcAt(c),
      t0 = tgtAt(names[b]),
      t1 = tgtAt(names[c]);
    if (!s0 || !s1 || !t0 || !t1) continue;
    out[names[b]] = new THREE.Quaternion().setFromUnitVectors(
      t1.clone().sub(t0).normalize(),
      s1.clone().sub(s0).normalize(),
    );
  }
  return out;
}

// one frame: each target bone set so its turn from rest in the model's space is the source's
export function carryFrame(
  STROKE_BONES,
  SOURCE_PARENT,
  posedLocalOf,
  sourceRest,
  hipsParentQ,
  target,
  align = {},
  mirror = false,
) {
  const posed = sourceOf(
    STROKE_BONES,
    SOURCE_PARENT,
    posedLocalOf,
    hipsParentQ,
  );
  const placed = {};
  const out = {};
  for (const { name, src, parent, between } of target.bones) {
    // (mirrored: the other side's turn, reflected through the figure's middle, x = 0)
    const from = mirror ? sideSwap(src) : src;
    if (!posed[from] || !sourceRest[from]) continue;
    const d = posed[from].clone().multiply(sourceRest[from].clone().invert());
    if (mirror) reflectX(d);
    const w = align[name]
      ? d.multiply(align[name]).multiply(target.rest[name])
      : d.multiply(target.rest[name]);
    placed[name] = w;
    const under =
      parent && placed[parent]
        ? placed[parent].clone().multiply(between)
        : between.clone();
    out[name] = under.invert().multiply(w);
  }
  return out;
}

// a bone's name on the other side, and a turn reflected through the plane x = 0 (as its mirror image turns)
export const sideSwap = (b) =>
  b.startsWith("Left")
    ? `Right${b.slice(4)}`
    : b.startsWith("Right")
      ? `Left${b.slice(5)}`
      : b;
export const reflectX = (q) => q.set(q.x, -q.y, -q.z, q.w);

// the hips' local offset for a move in the model's space: into the parent's frame, out of its scale
export function hipsOffset(delta, parentQ, parentScale, k = 1) {
  return delta
    .clone()
    .multiplyScalar(k)
    .applyQuaternion(parentQ.clone().invert())
    .divideScalar(parentScale || 1);
}

export async function carry({
  to,
  skeleton,
  out,
  clips,
  pack = "carry",
  fps = 30,
  hands = "idle",
}) {
  const {
    STROKE_BONES,
    SOURCE_PARENT,
    MESHY_NAMES,
    GAME_NAMES,
    rigTarget,
    bindRestOf,
  } = await srcImport("src/lib/three/strokes.js");
  const lib = await srcImport("src/lib/three/clipLibrary.js");
  // the target: the body at rest
  const body = await parse(to);
  const troot = body.scene;
  troot.updateMatrixWorld(true);
  const tBy = new Map();
  troot.traverse((o) => o.isBone && !tBy.has(o.name) && tBy.set(o.name, o));
  const target = rigTarget((n) => tBy.get(n) ?? null, {
    names: GAME_NAMES,
    rest: bindRestOf(troot),
  });
  const tHips = tBy.get("Hips");
  // (where each bone stands at rest, before anything is played on the body)
  const tAt = new Map(
    [...tBy].map(([n, b]) => [n, b.getWorldPosition(new THREE.Vector3())]),
  );
  const tToes = ["LeftToeBase", "RightToeBase"]
    .map((n) => tBy.get(n))
    .filter(Boolean);
  const tToeRest = Math.min(
    ...tToes.map((b) => b.getWorldPosition(new THREE.Vector3()).y),
  );
  const tRest = new Map(
    [...tBy].map(([n, b]) => [
      n,
      { q: b.quaternion.clone(), p: b.position.clone() },
    ]),
  );
  const tHipsY = tHips.getWorldPosition(new THREE.Vector3()).y;
  const tParentQ = tHips.parent.getWorldQuaternion(new THREE.Quaternion());
  const tParentS = tHips.parent.getWorldScale(new THREE.Vector3()).x;
  // the hands: the game's own pose for the fingers, from a clip of the skeleton pack
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      "meshopt.decoder": MeshoptDecoder,
      "meshopt.encoder": MeshoptEncoder,
    });
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const skel = await parse(skeleton);
  const handClip = skel.animations.find((a) => a.name === hands);
  const handPose = {};
  if (handClip) {
    const mixer = new THREE.AnimationMixer(troot);
    mixer.clipAction(handClip).play();
    mixer.setTime(0);
    for (const [n, b] of tBy)
      if (FINGER.test(n)) handPose[n] = b.quaternion.clone();
    mixer.stopAllAction();
  }
  const doc = await io.read(skeleton);
  const droot = doc.getRoot();
  for (const a of droot.listAnimations()) a.dispose();
  const nodes = new Map(droot.listNodes().map((n) => [n.getName(), n]));
  const buffer = droot.listBuffers()[0] ?? doc.createBuffer();
  const report = [];
  for (const spec of clips) {
    // (`from=to` renames, a `!` after the source mirrors it: `draw.shoot!=draw.pistol`)
    const [fromSpec, to] = spec.split("=");
    const mirror = fromSpec.endsWith("!");
    const from = mirror ? fromSpec.slice(0, -1) : fromSpec;
    const name = to ?? from;
    const e = lib.CLIPS[from];
    if (!e) {
      report.push({ name, error: "not in the library" });
      continue;
    }
    const g = await parse(join(ROOT, "public", e.url));
    const clip =
      (e.take
        ? g.animations.find((a) => a.name === e.take)
        : g.animations[0]) ?? null;
    if (!clip) {
      report.push({ name, error: "no clip in its file" });
      continue;
    }
    const sroot = g.scene;
    sroot.updateMatrixWorld(true);
    // (a library file's skeleton is plain nodes, no skin: found by name, its rest as the file stands)
    const sBy = new Map();
    sroot.traverse((o) => o.name && !sBy.has(o.name) && sBy.set(o.name, o));
    const sb = (src) => sBy.get(MESHY_NAMES[src]) ?? null;
    const sHips = sb("Hips");
    if (!sHips) {
      report.push({ name, error: "its file has no Meshy hips" });
      continue;
    }
    const restLocal = new Map(
      [...sBy.values()].map((o) => [o, o.quaternion.clone()]),
    );
    const align = alignOf(
      (b) => sb(b)?.getWorldPosition(new THREE.Vector3()) ?? null,
      (n) => tAt.get(n) ?? null,
      GAME_NAMES,
    );
    const sParentQ = sHips.parent.getWorldQuaternion(new THREE.Quaternion());
    const sourceRest = sourceOf(
      STROKE_BONES,
      SOURCE_PARENT,
      (b) =>
        sb(b) ? (restLocal.get(sb(b)) ?? sb(b).quaternion).clone() : null,
      sParentQ,
    );
    const sHipsRest = sHips.getWorldPosition(new THREE.Vector3());
    const k = tHipsY / (sHipsRest.y || 1);
    const mixer = new THREE.AnimationMixer(sroot);
    mixer.clipAction(clip).play();
    const n = Math.max(2, Math.round(clip.duration * fps) + 1);
    const times = new Float32Array(n);
    const rot = Object.fromEntries(
      target.bones.map((b) => [b.name, new Float32Array(n * 4)]),
    );
    const hips = new Float32Array(n * 3);
    const hp = new THREE.Vector3();
    const sToes = ["LeftToeBase", "RightToeBase"]
      .map((r) => sb(r))
      .filter(Boolean);
    const sToeRest = Math.min(
      ...sToes.map((b) => b.getWorldPosition(new THREE.Vector3()).y),
    );
    const lift = new Float32Array(n); // m: how far the hips go up (down) to set the feet where the source's are
    for (let f = 0; f < n; f++) {
      const t = Math.min(clip.duration, f / fps);
      times[f] = t;
      mixer.setTime(t);
      sroot.updateMatrixWorld(true);
      const q = carryFrame(
        STROKE_BONES,
        SOURCE_PARENT,
        (b) => sb(b)?.quaternion.clone() ?? null,
        sourceRest,
        sParentQ,
        target,
        align,
        mirror,
      );
      for (const b of target.bones)
        (q[b.name] ?? target.local[b.name]).toArray(rot[b.name], f * 4);
      const delta = sHips.getWorldPosition(hp).sub(sHipsRest);
      if (mirror) delta.x = -delta.x;
      hipsOffset(delta, tParentQ, tParentS, k)
        .add(tRest.get("Hips").p)
        .toArray(hips, f * 3);
      // the feet: the body posed as carried, its lower toe against its own rest height; where the source's
      // foot is planted (its lower toe within 1 cm of its rest height) the toe is set there, else only kept
      // from sinking into the floor
      for (const b of target.bones)
        tBy.get(b.name)?.quaternion.copy(q[b.name] ?? target.local[b.name]);
      tHips.position.fromArray(hips, f * 3);
      troot.updateMatrixWorld(true);
      const low = Math.min(...tToes.map((b) => b.getWorldPosition(hp).y));
      const planted =
        Math.min(...sToes.map((b) => b.getWorldPosition(hp).y)) - sToeRest <
        0.01;
      lift[f] = planted ? tToeRest - low : Math.max(0, tToeRest - low);
    }
    // (smoothed over five frames, so a foot set down does not pop the body)
    for (let f = 0; f < n; f++) {
      let sum = 0,
        c = 0;
      for (let j = Math.max(0, f - 2); j <= Math.min(n - 1, f + 2); j++) {
        sum += lift[j];
        c++;
      }
      const up = hipsOffset(
        new THREE.Vector3(0, sum / c, 0),
        tParentQ,
        tParentS,
        1,
      );
      hips[f * 3] += up.x;
      hips[f * 3 + 1] += up.y;
      hips[f * 3 + 2] += up.z;
    }
    for (const [bn, r] of tRest) {
      tBy.get(bn).quaternion.copy(r.q);
      tBy.get(bn).position.copy(r.p);
    }
    troot.updateMatrixWorld(true);
    const anim = doc.createAnimation(name);
    const input = doc
      .createAccessor()
      .setType("SCALAR")
      .setArray(times)
      .setBuffer(buffer);
    const channel = (node, path, values, type) => {
      const output = doc
        .createAccessor()
        .setType(type)
        .setArray(values)
        .setBuffer(buffer);
      const sampler = doc
        .createAnimationSampler()
        .setInput(input)
        .setOutput(output)
        .setInterpolation("LINEAR");
      anim
        .addSampler(sampler)
        .addChannel(
          doc
            .createAnimationChannel()
            .setTargetNode(node)
            .setTargetPath(path)
            .setSampler(sampler),
        );
    };
    let bones = 0;
    for (const b of target.bones) {
      const node = nodes.get(b.name);
      if (!node) continue;
      channel(node, "rotation", rot[b.name], "VEC4");
      bones++;
    }
    if (nodes.get("Hips"))
      channel(nodes.get("Hips"), "translation", hips, "VEC3");
    // (the fingers held in the game's idle: two keys over the clip)
    const two = doc
      .createAccessor()
      .setType("SCALAR")
      .setArray(new Float32Array([0, times[n - 1]]))
      .setBuffer(buffer);
    for (const [bn, q] of Object.entries(handPose)) {
      const node = nodes.get(bn);
      if (!node) continue;
      const output = doc
        .createAccessor()
        .setType("VEC4")
        .setArray(new Float32Array([...q.toArray(), ...q.toArray()]))
        .setBuffer(buffer);
      const sampler = doc
        .createAnimationSampler()
        .setInput(two)
        .setOutput(output)
        .setInterpolation("LINEAR");
      anim
        .addSampler(sampler)
        .addChannel(
          doc
            .createAnimationChannel()
            .setTargetNode(node)
            .setTargetPath("rotation")
            .setSampler(sampler),
        );
    }
    anim.setExtras({
      source: `crowd library ${from}${mirror ? ", mirrored" : ""} (${e.url})`,
      fps,
      loop: Boolean(e.loop),
    });
    report.push({
      name,
      frames: n,
      seconds: +clip.duration.toFixed(2),
      bones,
      fingers: Object.keys(handPose).length,
      hipsScale: +k.toFixed(3),
    });
  }
  droot.listScenes()[0].setExtras({ pack, aliases: {} });
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high" }));
  if (!existsSync(dirname(out))) mkdirSync(dirname(out), { recursive: true });
  await io.write(out, doc);
  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (k, d) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args[i + 1] : d;
  };
  const r = await carry({
    to: resolve(flag("to")),
    skeleton: resolve(flag("skeleton")),
    out: resolve(flag("out")),
    clips: flag("clips", "").split(",").filter(Boolean),
    pack: flag("pack", "carry"),
    fps: +flag("fps", 30),
    hands: flag("hands", "idle"),
  });
  console.log(JSON.stringify(r, null, 1));
}
