// grounding.js on the node renderer: floor masks, bounce and blob shadows
// via node hooks (./hookNodes.js). Pure helpers and blob instancing live in
// ./groundingCore.js (free of GLSL).

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, attribute, clamp, cos, dot, float, length, max, min, mix, modelWorldMatrix, normalWorldGeometry, normalize, positionWorld, pow, select, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { BOUNCE, SHADE_TINT, blobPlacement, clamp01, createBlobShadowsBase, loadFloorShadow, maskWeights, shadeTint } from './groundingCore';
import { asNode, colourOf, instanceMatrixOf, isSun, onColor, onDirect, onIndirect, onLight } from './hookNodes';

export { BOUNCE, SHADE_TINT, blobPlacement, loadFloorShadow, maskWeights, shadeTint };

const pick = (m, c) => select(c.lessThan(0.5), m.r, select(c.lessThan(1.5), m.g, select(c.lessThan(2.5), m.b, float(1))));

function readMasks(u, p) {
  let v = vec2(1, 1);
  u.uMask.forEach((mask, i) => {
    const rect = u.uMaskRect[i];
    const at = p.xz.sub(rect.xy).mul(rect.zw);
    const inside = at.x.greaterThan(0).and(at.y.greaterThan(0)).and(at.x.lessThan(1)).and(at.y.lessThan(1));
    const m = mask.sample(at);
    v = select(inside, vec2(mix(pick(m, u.uMaskMix.x), pick(m, u.uMaskMix.y), u.uMaskMix.z), m.a), v);
  });
  return v;
}

const shared = new WeakMap();
function floorUniforms(bake) {
  let u = shared.get(bake);
  if (!u) {
    const shade = bake.shade?.isColor ? bake.shade : new THREE.Color(bake.shade ?? 0x5a3420);
    u = {
      uMask: bake.areas.map((a) => texture(a.texture)),
      uMaskRect: bake.areas.map((a) => uniform(new THREE.Vector4(a.x0, a.z0, 1 / a.w, 1 / a.d))),
      uMaskMix: uniform(new THREE.Vector3(3, 3, 0)),
      uShadeTint: uniform(shadeTint(shade, bake.shadeLuminance ?? SHADE_TINT.luminance, SHADE_TINT.saturation)),
      uShadeMix: uniform(bake.shadeMix ?? SHADE_TINT.mix),
      uSunFloor: uniform(bake.sunFloor ?? 0),
    };
    shared.set(bake, u);
  }
  return u;
}

const nodesOf = (u) => ({ ...u, ...Object.fromEntries(u.uMask.map((m, i) => [`m${i}`, m])), ...Object.fromEntries(u.uMaskRect.map((r, i) => [`r${i}`, r])) });

function hookMasks(material, u, { mover, tag }) {
  const reads = new WeakMap();
  onColor(
    material,
    (_, builder) => {
      let gV = readMasks(u, positionWorld);
      if (mover) gV = select(positionWorld.y.lessThan(u.uMoverRange.x).or(positionWorld.y.greaterThan(u.uMoverRange.y)), vec2(1, 1), gV);
      reads.set(builder, vec2(0, 0).toVar().assign(gV));
      return null;
    },
    `${tag}:read`,
    nodesOf(u),
  );
  return (builder) => reads.get(builder) ?? vec2(1, 1);
}

function shadowHooks(material, u, { mover, tag }) {
  const read = hookMasks(material, u, { mover, tag });
  onDirect(
    material,
    (input, call, builder) => {
      if (!isSun(input.lightNode)) return call();
      const gSun = read(builder).x;
      const cut = mover ? mix(0.45, 1, gSun) : mix(u.uSunFloor, 1, gSun);
      return call({ ...input, lightColor: input.lightColor.mul(cut) });
    },
    `${tag}:sun`,
  );
  onIndirect(
    material,
    (reflected, builder) => {
      const gSky = mix(mover ? 0.7 : 0.35, 1, read(builder).y);
      reflected.indirectDiffuse.mulAssign(gSky);
      reflected.indirectSpecular.mulAssign(gSky);
    },
    `${tag}:sky`,
  );
  if (!mover) {
    onLight(
      material,
      (light, builder) => {
        const gV = read(builder);
        return light.mul(mix(vec3(1, 1, 1), u.uShadeTint, u.uShadeMix.mul(min(gV.x, gV.y).oneMinus())));
      },
      `${tag}:shade`,
    );
  }
  return material;
}

export function floorShadow(material, bake) {
  if (!material || !bake?.areas?.length) return material;
  const m = asNode(material);
  const uniforms = floorUniforms(bake);
  shadowHooks(m, uniforms, { mover: false, tag: `floorShadow:${bake.areas.length}` });
  m.userData.floorShadow = uniforms;
  return m;
}

export function setFloorMask(bake, index, tex) {
  const area = bake?.areas?.[index];
  if (!area) return;
  area.texture = tex;
  const u = shared.get(bake);
  if (u) u.uMask[index].value = tex;
}

export function standIn(material, bake) {
  if (!material || !bake?.areas?.length || material.userData?.standIn) return material;
  const m = asNode(material);
  const f = floorUniforms(bake);
  const [lo, hi] = bake.range ?? [-1e9, 1e9];
  const uniforms = { uMask: f.uMask, uMaskRect: f.uMaskRect, uMaskMix: f.uMaskMix, uShadeTint: uniform(new THREE.Color(1, 1, 1)), uShadeMix: uniform(0), uSunFloor: uniform(0), uMoverRange: uniform(new THREE.Vector2(lo - 2, hi + 8)) };
  shadowHooks(m, uniforms, { mover: true, tag: `standIn:${bake.areas.length}` });
  m.userData.standIn = uniforms;
  return m;
}

export function setFloorTime(bake, tod, sun = 1) {
  if (!bake?.areas?.length) return;
  const [a, b, t] = maskWeights(tod, bake.times);
  const u = floorUniforms(bake);
  u.uMaskMix.value.set(a, b, t);
  u.uShadeMix.value = (bake.shadeMix ?? SHADE_TINT.mix) * clamp01(Number.isFinite(sun) ? sun : 1);
}

const maskFloor = Fn(([p, mask, rect, range, floor]) => {
  const at = p.xz.sub(rect.xy).mul(rect.zw);
  const outside = at.x.lessThanEqual(0).or(at.y.lessThanEqual(0)).or(at.x.greaterThanEqual(1)).or(at.y.greaterThanEqual(1));
  const m = mask.sample(at);
  const v = m.g.mul(65280).add(m.b.mul(255));
  const h = range.x.add(v.sub(1).div(65534).mul(range.y.sub(range.x)));
  return select(outside.or(v.lessThan(0.5)), floor, h);
});

export function bounce(material, { color, height = BOUNCE.height, strength = BOUNCE.strength, angleOffset = BOUNCE.angleOffset, floor = 0, mask = null } = {}) {
  if (!material || material.userData?.bounce) return material;
  const m = asNode(material);
  const base = floor === 'instance';
  const area = !base && mask?.areas?.[0];
  const uniforms = {
    uBounceColor: uniform(colourOf(color, 0xb08a5a)),
    uBounceFloor: uniform(base ? 0 : Number(floor) || 0),
    uBounceHeight: uniform(height),
    uBounceStrength: uniform(strength),
    uBounceOffset: uniform(angleOffset),
  };
  if (area) {
    const [lo, hi] = mask.range ?? [0, 1];
    Object.assign(uniforms, {
      uBounceMask: texture(area.texture),
      uBounceRect: uniform(new THREE.Vector4(area.x0, area.z0, 1 / area.w, 1 / area.d)),
      uBounceRange: uniform(new THREE.Vector2(lo, hi)),
    });
  }
  onLight(
    m,
    (light, builder) => {
      let at = uniforms.uBounceFloor;
      if (base) {
        const im = instanceMatrixOf(builder);
        const origin = im ? im.mul(vec4(0, 0, 0, 1)) : vec4(0, 0, 0, 1);
        at = modelWorldMatrix.mul(origin).y.toVarying('vGroundBase').add(uniforms.uBounceFloor);
      } else if (area) at = maskFloor(positionWorld, uniforms.uBounceMask, uniforms.uBounceRect, uniforms.uBounceRange, uniforms.uBounceFloor);
      const bD = pow(clamp(positionWorld.y.sub(at).div(uniforms.uBounceHeight).oneMinus(), 0, 1), 2).mul(uniforms.uBounceStrength);
      const bA = clamp(dot(normalize(normalWorldGeometry), vec3(0, -1, 0)).add(uniforms.uBounceOffset).mul(1.5), 0, 1);
      return mix(light, uniforms.uBounceColor, bD.mul(bA));
    },
    `bounce:${base ? 1 : 0}${area ? ':mask' : ''}`,
    uniforms,
  );
  m.userData.bounce = uniforms;
  return m;
}

export function blobMaterial({ color = 0x5a3420, opacity = 0.75, fade = 0.35 } = {}) {
  const u = { uShade: uniform(colourOf(color)), uOpacity: uniform(opacity), uFade: uniform(fade) };
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
  const q = uv().sub(0.5).abs();
  const d = clamp(length(max(q.sub(u.uFade.oneMinus().sub(0.5)), 0)).div(u.uFade), 0, 1);
  const a = cos(d.mul(3.14159265)).mul(0.5).add(0.5).mul(attribute('aBlob', 'float')).mul(u.uOpacity);
  material.colorNode = u.uShade;
  material.opacityNode = a;
  return { material, u };
}

const nodeBlobMaterial = (opts) => {
  const { material, u } = blobMaterial(opts);
  material.uniforms = u;
  return material;
};

export const createBlobShadows = (opts) => createBlobShadowsBase(nodeBlobMaterial, opts);
