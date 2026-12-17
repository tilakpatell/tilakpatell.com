// Whether a saber hero's hands stay closed on the hilt through every clip of
// its pack. A figure on the 2017 game's rig (lib/three/walrusRig.js) holds
// its hilt in the game's weapon socket (Wep_Root), the hilt modelled up the
// socket's +y about its grip and scaled to its length as
// components/galaxy/surface/saber.js wears it (lib/combat/hiltFit.js); the
// game's clips swing the socket and close the fingers on it. Each clip of
// the hero's own pack is sampled at FRAMES even steps, the hand's skin is
// skinned as three skins it, and each vertex read in the hilt's frame: its
// distance from the hilt's axis less the hilt's own radius at that height
// (the hilt's outer surface, read off its vertices), its clearance.
//
//   on     the palm (the skin the hand bone itself carries) within ON of
//          the hilt's surface: the hand is on the hilt this frame (a gun:
//          any of the hand within ON)
//   gap    a finger's least clearance, while its hand is on: past GAP the
//          finger stands off the hilt (an open hand round nothing)
//   depth  how far a finger's skin goes into the hilt, while its hand is
//          on: past DEPTH a finger shows through the grip
//
// Each is given per finger and hand as its worst with where it happened,
// and as the share of on-frames past its line.
//
//   node scripts/skin-grip-check.mjs <hero> [--figure f.glb] [--pack p.glb] [--hilt h.glb] [--length m] [--tall m] [--frames 12] [--json out.json]
//   node scripts/skin-grip-check.mjs <hero> --gun <id> [--packs han,stance-p] …
//     a gun instead: the game's own (models/galaxy/surface/<id>.glb) at Wep_Root in the weapon frame, true
//     size, as lib/three/classWeapon.js hangs it; clearance is the distance to its nearest face, negative
//     inside it (ray parity); the clips played are those of the packs named (clips-<name>.glb), the body's own pack
//     when none are
//     hero: a cast body on the game's rig (lib/cast/bodies.js: luke, vader, …); a file not given is
//     read from public/ or else the site's bucket (src/data/galaxyAssets.json)
//
//   hiltSurface(triangles, { dy, bins }) → { lo, hi, dy, bins, r }: a hilt's surfaces by height and angle (pure)
//   clearance(x, y, z, surface) → signed metres from a hilt's surface (pure)
//   fingerOf(name) → { side, finger } for a hand bone of the rig, or null (pure)
//   tally(frames) → { on, gap, depth } shares past the lines (pure)
//   meshClearance(triangles) → (x, y, z) → metres from the nearest face, negative inside (ray parity both ways)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { parse, srcImport } from "./skin-clip-check.mjs";
import { PUBLIC } from "./lib/bucket.mjs";
import { MeshBVH } from "three-mesh-bvh";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const FRAMES = 12;
export const ON = 0.03; // m from the hilt's surface: the palm on it
export const GAP = 0.008; // m: a finger off the hilt past this shows a gap
export const DEPTH = 0.006; // m: a finger into the hilt past this shows through
export const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"];

// The hilt's surfaces by height and angle round its axis (+y): from the
// axis at each height, a ray out at each angle, and every distance at which
// it meets one of the hilt's triangles. A point on that ray is inside the
// hilt where an odd number of them lie beyond it. A clamp or a shroud
// stands out only at its own angles, and a long face with no vertex along
// it still counts, so a finger is read against the hilt where it is.
export function hiltSurface(tris, { dy = 0.001, bins = 64 } = {}) {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 1; i < tris.length; i += 3) {
    lo = Math.min(lo, tris[i]);
    hi = Math.max(hi, tris[i]);
  }
  const ny = Math.max(1, Math.ceil((hi - lo) / dy));
  const r = Array.from({ length: ny * bins }, () => []);
  const e1 = [0, 0, 0],
    e2 = [0, 0, 0],
    pv = [0, 0, 0],
    tv = [0, 0, 0],
    qv = [0, 0, 0];
  const cross = (o, a, b) => {
    o[0] = a[1] * b[2] - a[2] * b[1];
    o[1] = a[2] * b[0] - a[0] * b[2];
    o[2] = a[0] * b[1] - a[1] * b[0];
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let t = 0; t + 8 < tris.length; t += 9) {
    const ylo = Math.min(tris[t + 1], tris[t + 4], tris[t + 7]),
      yhi = Math.max(tris[t + 1], tris[t + 4], tris[t + 7]);
    for (let k = 0; k < 3; k++) {
      e1[k] = tris[t + 3 + k] - tris[t + k];
      e2[k] = tris[t + 6 + k] - tris[t + k];
    }
    for (
      let j = Math.max(0, Math.floor((ylo - lo) / dy));
      j <= Math.min(ny - 1, Math.ceil((yhi - lo) / dy));
      j++
    ) {
      const y = lo + (j + 0.5) * dy;
      for (let a = 0; a < bins; a++) {
        const th = ((a + 0.5) / bins) * 2 * Math.PI;
        const d = [Math.cos(th), 0, Math.sin(th)];
        cross(pv, d, e2);
        const det = dot(e1, pv);
        if (Math.abs(det) < 1e-12) continue;
        tv[0] = -tris[t];
        tv[1] = y - tris[t + 1];
        tv[2] = -tris[t + 2];
        const u = dot(tv, pv) / det;
        if (u < 0 || u > 1) continue;
        cross(qv, tv, e1);
        const v = dot(d, qv) / det;
        if (v < 0 || u + v > 1) continue;
        const dist = dot(e2, qv) / det;
        if (dist > 0) r[j * bins + a].push(dist);
      }
    }
  }
  for (const h of r) h.sort((x, y) => x - y);
  return { lo, hi, dy, bins, r };
}

// a point's clearance from the hilt (hilt-frame metres) along its ray:
// outside, to the nearest surface; inside, the same, negative; past an end,
// from the end
export function clearance(x, y, z, surf) {
  const { lo, hi, dy, bins, r } = surf;
  const rho = Math.hypot(x, z);
  const ny = r.length / bins;
  let a = Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * bins);
  if (a >= bins) a = bins - 1;
  if (y < lo || y > hi) {
    const h = r[(y < lo ? 0 : ny - 1) * bins + a];
    return Math.hypot(
      y < lo ? lo - y : y - hi,
      Math.max(0, rho - (h.length ? h[h.length - 1] : 0)),
    );
  }
  const h = r[Math.min(ny - 1, Math.floor((y - lo) / dy)) * bins + a];
  let below = -Infinity,
    above = Infinity,
    beyond = 0;
  for (const d of h) {
    if (d <= rho) below = d;
    else {
      beyond++;
      if (above === Infinity) above = d;
    }
  }
  const near = Math.min(rho - below, above - rho);
  return beyond % 2 ? -near : near;
}

export function fingerOf(name) {
  const m = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)?\d*$/.exec(name);
  return m ? { side: m[1], finger: m[2] ?? "palm" } : null;
}

export function tally(frames) {
  const on = frames.filter((f) => f.on);
  const out = {
    on: frames.length ? on.length / frames.length : 0,
    gap: {},
    depth: {},
  };
  for (const k of FINGERS) {
    const seen = on.filter((f) => f.gap[k] != null);
    out.gap[k] = seen.length
      ? seen.filter((f) => f.gap[k] > GAP).length / seen.length
      : 0;
    out.depth[k] = seen.length
      ? seen.filter((f) => f.depth[k] > DEPTH).length / seen.length
      : 0;
  }
  return out;
}

export function meshClearance(tris) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
  const bvh = new MeshBVH(geo);
  const p = new THREE.Vector3();
  const ray = new THREE.Ray();
  // inside by parity, not by a face's normal (a game's mesh need not be wound one way): rays both
  // ways along x each cross the surface an odd number of times
  const odd = (dir) => {
    ray.set(p, dir);
    return bvh.raycast(ray, THREE.DoubleSide).length % 2 === 1;
  };
  const PX = new THREE.Vector3(1, 0, 0),
    NX = new THREE.Vector3(-1, 0, 0);
  return (x, y, z) => {
    p.set(x, y, z);
    const hit = bvh.closestPointToPoint(p);
    if (!hit) return Infinity;
    return hit.distance < 0.05 && odd(PX) && odd(NX)
      ? -hit.distance
      : hit.distance;
  };
}

const median = (a) => {
  const s = Float64Array.from(a).sort();
  return s.length ? s[s.length >> 1] : 0;
};

// ── reading ──

const assets = () =>
  JSON.parse(readFileSync(join(ROOT, "src/data/galaxyAssets.json"), "utf8"));
async function fileOf(key, given) {
  if (given) return resolve(ROOT, given);
  const local = join(ROOT, "public", key);
  if (existsSync(local)) return local;
  const row = assets()[key];
  if (!row) throw new Error(`${key}: not on the bucket`);
  const out = join(ROOT, "rigproof", key.split("/").pop());
  if (!existsSync(out)) {
    mkdirSync(dirname(out), { recursive: true });
    const r = await fetch(`${PUBLIC}/${row.hash}/${key}`);
    if (!r.ok) throw new Error(`${key}: ${r.status}`);
    writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  }
  return out;
}

// heroes.js's HILTS: { model, modelLength } for a hilt id, read off the file (it imports the scene)
function hiltOf(id) {
  const src = readFileSync(
    join(ROOT, "src/components/galaxy/heroes.js"),
    "utf8",
  );
  const m = new RegExp(
    `\\{ id: '${id}',[^\\n]*?model: '(\\w+)', modelLength: ([\\d.]+)`,
  ).exec(src);
  return m ? { model: m[1], length: Number(m[2]) } : null;
}

// ── one hero ──

function handsOf(root) {
  const out = [];
  root.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const bones = m.skeleton.bones;
    const part = bones.map((b) => fingerOf(b.name));
    const si = m.geometry.attributes.skinIndex,
      sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) {
      let best = -1,
        w = 0;
      for (let k = 0; k < 4; k++)
        if (sw.getComponent(i, k) > w) {
          w = sw.getComponent(i, k);
          best = si.getComponent(i, k);
        }
      const p = best >= 0 ? part[best] : null;
      if (p) out.push({ m, i, ...p });
    }
  });
  return out;
}

// a hero's files: its figure, the humanoid pack and its own, its hilt, the hilt's length and its height
export async function filesOf(hero, opts = {}) {
  const { BODIES } = await srcImport("src/lib/cast/bodies.js");
  const body = BODIES[hero];
  if (!body || body.rig !== "walrus")
    throw new Error(`${hero}: not a body on the game's rig`);
  const packs = opts.packs ?? (body.pack ? [body.pack] : []);
  const common = {
    figure: await fileOf(body.url.replace(/^\//, ""), opts.figure),
    humanoid: await fileOf("models/galaxy/bf2017/clips-humanoid.glb"),
    pack: opts.pack
      ? resolve(ROOT, opts.pack)
      : await fileOf(`models/galaxy/bf2017/clips-${packs[0]}.glb`),
    more: await Promise.all(
      packs.slice(1).map((k) => fileOf(`models/galaxy/bf2017/clips-${k}.glb`)),
    ),
    tall: opts.tall ?? body.tall,
  };
  if (opts.gun)
    return {
      ...common,
      gun: await fileOf(`models/galaxy/surface/${opts.gun}.glb`, opts.gunFile),
      model: opts.gun,
    };
  const hilt = hiltOf(opts.hilt ?? hero);
  if (!hilt) throw new Error(`${hero}: no hilt in heroes.js's HILTS`);
  return {
    ...common,
    hilt: await fileOf(
      `models/galaxy/surface/${hilt.model}.glb`,
      opts.hiltFile,
    ),
    model: hilt.model,
    length: opts.length ?? hilt.length,
  };
}

export async function checkHero(hero, opts = {}) {
  const { clipsFor } = await srcImport("src/lib/three/walrus.js");
  const f = await filesOf(hero, opts);
  const hilt = { model: f.model, length: f.length ?? null };
  const [fig, humanoid, pack, model, ...more] = await Promise.all(
    [f.figure, f.humanoid, f.pack, f.gun ?? f.hilt, ...f.more].map(parse),
  );
  // the hilt as saber.js wears it: scaled to its length along +y, about its grip; a gun at its own size
  const box = new THREE.Box3().setFromObject(model.scene);
  const scale = f.gun ? 1 : hilt.length / (box.max.y - box.min.y);
  const tris = [];
  model.scene.updateMatrixWorld(true);
  model.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry,
      pa = g.attributes.position,
      v = new THREE.Vector3();
    const idx = g.index
      ? g.index.array
      : Array.from({ length: pa.count }, (_, i) => i);
    for (const i of idx) {
      v.fromBufferAttribute(pa, i)
        .applyMatrix4(o.matrixWorld)
        .multiplyScalar(scale);
      tris.push(v.x, v.y, v.z);
    }
  });
  const prof = f.gun ? null : hiltSurface(tris);
  const clearOf = f.gun
    ? meshClearance(tris)
    : (x, y, z) => clearance(x, y, z, prof);
  // the figure at its height, as the site stands it
  const root = fig.scene;
  root.updateMatrixWorld(true);
  const h = new THREE.Box3().setFromObject(root);
  const tall = f.tall;
  root.scale.setScalar(tall / (h.max.y - h.min.y));
  const all = new Map();
  for (const g of [humanoid, pack, ...more])
    for (const c of g.animations) all.set(c.name, c);
  const clips = clipsFor(root, all);
  const own = new Set(
    [pack, ...more].flatMap((g) => g.animations.map((c) => c.name)),
  );
  const socket = root.getObjectByName("Wep_Root");
  const verts = handsOf(root);
  const frames = opts.frames ?? FRAMES;
  const mixer = new THREE.AnimationMixer(root);
  const per = {};
  const worst = {};
  const v = new THREE.Vector3(),
    pos = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    inv = new THREE.Matrix4();
  for (const name of Object.keys(clips)) {
    if (!own.has(name) || clips[name].userData?.additive) continue;
    const clip = clips[name];
    const action = mixer.clipAction(clip).play();
    const rows = [];
    for (let k = 0; k < frames; k++) {
      const t = (clip.duration * k) / Math.max(1, frames - 1);
      mixer.setTime(t);
      root.updateMatrixWorld(true);
      socket.matrixWorld.decompose(pos, q, s);
      inv.compose(pos, q, s.set(1, 1, 1)).invert();
      const row = { t };
      for (const side of ["Right", "Left"]) {
        const r = { on: false, gap: {}, depth: {}, palm: Infinity };
        const least = {};
        for (const x of verts) {
          if (x.side !== side) continue;
          x.m.getVertexPosition(x.i, v);
          v.applyMatrix4(x.m.matrixWorld).applyMatrix4(inv);
          const c = clearOf(v.x, v.y, v.z);
          least[x.finger] = Math.min(least[x.finger] ?? Infinity, c);
        }
        r.palm = least.palm ?? Infinity;
        // (a gun's grip lies in the fingers' roots, the hand bone carrying little: on by the whole hand)
        r.on = (f.gun ? Math.min(...Object.values(least)) : r.palm) < ON;
        for (const f of FINGERS)
          if (least[f] != null) {
            r.gap[f] = Math.max(0, least[f]);
            r.depth[f] = Math.max(0, -least[f]);
          }
        row[side] = r;
      }
      rows.push(row);
    }
    action.stop();
    mixer.uncacheAction(clip);
    per[name] = {
      Right: tally(rows.map((x) => x.Right)),
      Left: tally(rows.map((x) => x.Left)),
    };
    for (const side of ["Right", "Left"])
      for (const row of rows) {
        const r = row[side];
        if (!r.on) continue;
        for (const f of FINGERS)
          for (const kind of ["gap", "depth"]) {
            const key = `${side}.${f}.${kind}`;
            if (r[kind][f] != null && r[kind][f] > (worst[key]?.v ?? -1))
              worst[key] = { v: r[kind][f], clip: name, t: row.t };
          }
      }
  }
  return {
    hero,
    tall,
    hilt,
    radius: prof
      ? median(prof.r.filter((h) => h.length).map((h) => h[h.length - 1]))
      : null,
    clips: Object.keys(per).length,
    frames,
    per,
    worst,
  };
}

function report(r) {
  const held =
    r.radius == null
      ? `${r.hilt.model} at its own size`
      : `${r.hilt.model} ${r.hilt.length} m, ${(r.radius * 1000).toFixed(1)} mm its middle radius`;
  const lines = [
    `${r.hero}: ${r.clips} clips × ${r.frames} frames; ${held}; lines: on ${ON * 1000} mm, gap ${GAP * 1000} mm, depth ${DEPTH * 1000} mm`,
  ];
  for (const side of ["Right", "Left"]) {
    lines.push(`  ${side} hand: worst over the frames it is on the hilt`);
    for (const f of FINGERS) {
      const g = r.worst[`${side}.${f}.gap`],
        d = r.worst[`${side}.${f}.depth`];
      if (!g && !d) continue;
      lines.push(
        `    ${f.padEnd(7)} gap ${g ? `${(g.v * 1000).toFixed(1)} mm (${g.clip} @${g.t.toFixed(2)}s)` : "-"}   depth ${d ? `${(d.v * 1000).toFixed(1)} mm (${d.clip} @${d.t.toFixed(2)}s)` : "-"}`,
      );
    }
  }
  lines.push(
    "  per clip: share of frames each hand is on; for the frames it is on, share past the gap / depth lines by finger (T I M R P)",
  );
  for (const [n, c] of Object.entries(r.per)) {
    const f = (t) =>
      `on ${(t.on * 100).toFixed(0).padStart(3)}% gap ${FINGERS.map((k) => (t.gap[k] * 100).toFixed(0).padStart(3)).join("")} depth ${FINGERS.map((k) => (t.depth[k] * 100).toFixed(0).padStart(3)).join("")}`;
    lines.push(`    ${n.padEnd(22)} R ${f(c.Right)} | L ${f(c.Left)}`);
  }
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? args.splice(i, 2)[1] : null;
  };
  const o = {
    figure: opt("--figure"),
    pack: opt("--pack"),
    hiltFile: opt("--hilt"),
    gun: opt("--gun"),
    gunFile: opt("--gun-file"),
    frames: Number(opt("--frames") ?? FRAMES),
  };
  const packs = opt("--packs");
  if (packs) o.packs = packs.split(",");
  const len = opt("--length"),
    tall = opt("--tall"),
    json = opt("--json");
  if (tall) o.tall = Number(tall);
  if (len) o.length = Number(len);
  const heroes = args;
  if (!heroes.length) {
    console.log(
      "node scripts/skin-grip-check.mjs <hero> [--figure f.glb] [--pack p.glb] [--hilt h.glb] [--tall m] [--frames 12] [--json out.json]",
    );
    return;
  }
  const out = [];
  for (const h of heroes) {
    const r = await checkHero(h, o);
    console.log(report(r));
    out.push(r);
  }
  if (json) writeFileSync(json, JSON.stringify(out, null, 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
