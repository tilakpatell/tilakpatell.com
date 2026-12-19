// The castle’s pictures on a room’s walls (the owner’s “more pictures and
// stuff”): every picture painted in code (./paint.js and the painters beside
// it), many to an atlas, the atlases painted off the main thread
// (./atlas.js); a picture is an instance of a plane (or of an oval) showing
// its rectangle of its atlas, so a wall of a hundred pictures is a draw or two
// an atlas; the frames go into the room’s kit, merged with its statics
// (./frames.js). What hangs where is the rules’ (rules/paintings.js).
//
//   createGallery({ frames, kit, renderer, tier, rt }) → { group, show(frameId, subjectId), ready, count, dispose() }
//     frames: [{ id, at, ry, w, h, subject, frame?, flip?, fine?, group?, also?, glow? }] (rules/paintings.js’s hang()
//       gives subject, w, h and flip; frame defaults to frameFor’s; glow: the picture lit from within by so much,
//       for one that must read where a room lights no lamp near it)
//     show: a frame shows another subject in its atlas (the wanderer gone, a sitter asleep, eyes turned)
//     ready: a promise, settled when every atlas is on the walls

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, mx_noise_float, positionWorld, texture, uv, vec2 } from 'three/tsl';
import { sharpen } from '../../../../lib/three/textures';
import { frameFor, plan, rand, subjectOf } from '../../rules/paintings';
import { atlasSpec, jobOf, paintAtlas } from './atlas';
import { framePicture } from './frames';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);

export function createGallery({ frames, kit, renderer = null, tier = 'high', rt = null }) {
  const group = new THREE.Group();
  group.name = 'hogwarts:pictures';
  const r = rand(frames.length * 7 + 3);
  const hung = frames.filter((f) => f.subject && subjectOf(f.subject)).map((f) => ({ ...f, frame: f.frame ?? frameFor(subjectOf(f.subject), r) }));
  for (const f of hung) framePicture(kit, f);
  const { atlases, where } = plan(hung);
  const placeholder = new THREE.DataTexture(new Uint8Array([40, 32, 22, 255]), 1, 1);
  // (linear, as the atlas that takes its place: a nearest one is "unfilterable" to WGSLNodeBuilder, no sampler,
  // and a program built while the swap happened was declared for one and bound for the other)
  placeholder.minFilter = placeholder.magFilter = THREE.LinearFilter;
  placeholder.needsUpdate = true;
  const parts = []; // per atlas: { job, mat, node, meshes: [{ mesh, attr, list }] , tex }
  const index = new Map(); // frame id → { part, mesh, i }
  let gone = false;

  atlases.forEach((a, k) => {
    const job = jobOf(a.ids, atlasSpec(tier, a.fine));
    const node = texture(placeholder);
    const rect = attribute('aRect', 'vec4');
    // (the atlas painted top down, uploaded unflipped: v runs down the picture)
    node.uvNode = vec2(rect.x.add(uv().x.mul(rect.z)), rect.y.add(float(1).sub(uv().y).mul(rect.w)));
    const mat = new MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 });
    mat.colorNode = node;
    // (varnished: a highlight that moves over the paint as you pass, the varnish laid on unevenly so it breaks up;
    // the canvas's weave and cracks are in the painting itself, brush.js's age())
    mat.roughnessNode = mix(float(0.24), float(0.44), mx_noise_float(positionWorld.mul(3.1)).mul(0.5).add(0.5));
    // (a picture that glows: its own paint again, as light, by its glow; only an atlas holding one carries it)
    const glows = hung.some((f) => where[f.id] === k && f.glow);
    if (glows) mat.emissiveNode = node.mul(attribute('aGlow', 'float'));
    const part = { job, mat, node, meshes: [], tex: null };
    for (const oval of [false, true]) {
      const list = hung.filter((f) => where[f.id] === k && (f.frame === 'oval') === oval);
      if (!list.length) continue;
      const geo = oval ? new THREE.CircleGeometry(0.5, 40) : new THREE.PlaneGeometry(1, 1);
      const rects = new Float32Array(list.length * 4);
      const attr = new THREE.InstancedBufferAttribute(rects, 4);
      geo.setAttribute('aRect', attr);
      if (glows) geo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(Float32Array.from(list, (f) => f.glow ?? 0), 1));
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.name = `pictures:${k}${oval ? ':oval' : ''}`;
      list.forEach((f, i) => {
        _q.setFromAxisAngle(_y, f.ry ?? 0);
        mesh.setMatrixAt(i, _m.compose(new THREE.Vector3(...f.at), _q, new THREE.Vector3(f.w, f.h, 1)));
        index.set(f.id, { part, attr, i, flip: Boolean(f.flip) });
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
      part.meshes.push({ mesh, geo });
    }
    parts.push(part);
  });

  const show = (frameId, subjectId) => {
    const at = index.get(frameId);
    if (!at) return false;
    const uvr = at.part.job.uv[subjectId];
    if (!uvr) return false;
    const [u0, v0, du, dv] = uvr;
    const a = at.attr.array;
    // (a picture hung mirrored, for one seen twice in a big room: its rectangle read right to left)
    if (at.flip) a.set([u0 + du, v0, -du, dv], at.i * 4);
    else a.set([u0, v0, du, dv], at.i * 4);
    at.attr.needsUpdate = true;
    return true;
  };
  for (const f of hung) show(f.id, f.subject);

  const ready = Promise.all(
    parts.map(async (part) => {
      const img = await paintAtlas(part.job, { rt });
      if (gone || !img) {
        img?.close?.();
        return;
      }
      const tex = sharpen(new THREE.Texture(img), { renderer, color: true, wrap: false });
      tex.flipY = false;
      tex.needsUpdate = true;
      part.tex = tex;
      part.node.value = tex;
      part.mat.needsUpdate = true;
    }),
  );

  return {
    group,
    show,
    ready,
    count: hung.length,
    dispose() {
      gone = true;
      for (const p of parts) {
        for (const m of p.meshes) {
          m.geo.dispose();
          m.mesh.dispose?.();
        }
        p.mat.dispose();
        p.tex?.image?.close?.();
        p.tex?.dispose();
      }
      placeholder.dispose();
      group.removeFromParent();
    },
  };
}
