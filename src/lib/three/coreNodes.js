// core.js on the node renderer: triplanar photo-scanned surfaces via node
// hooks (./hookNodes.js). Shared scan loading, meanColour, dress and rolesFor
// live in ./coreShared.js (free of GLSL).

import * as THREE from 'three';
import { abs, cameraViewMatrix, dFdx, dFdy, dot, faceDirection, floor, fract, max, mix, normalWorldGeometry, normalize, positionWorld, pow, select, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { CORE, coreFiles, coreOf, dressWith, loadCore, meanColour, rolesForWith } from './coreShared';
import { asNode, onColor, onNormal } from './hookNodes';

export { CORE, coreFiles, coreOf, loadCore, meanColour };

const FLAT = (() => {
  const t = new THREE.DataTexture(Uint8Array.from([128, 128, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

const weightsOf = (n) => {
  const w = pow(abs(n), vec3(4));
  return w.div(w.x.add(w.y).add(w.z));
};

const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isMeshStandardNodeMaterial || m.isMeshLambertNodeMaterial || m.isMeshPhongNodeMaterial || m.isMeshToonNodeMaterial));

const facing = (n, x, y, z) => {
  const a = abs(n);
  return select(a.x.greaterThan(max(a.y, a.z)), x, select(a.y.greaterThan(a.z), y, z));
};

const hash2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const valueNoise = (p) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(f.mul(-2).add(3));
  const a = hash2(i);
  const b = hash2(i.add(vec2(1, 0)));
  const c = hash2(i.add(vec2(0, 1)));
  const d = hash2(i.add(vec2(1, 1)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
};
const shiftOf = (k) => vec2(fract(sin(k.mul(12.9898)).mul(43758.5453)), fract(sin(k.mul(78.233)).mul(43758.5453)));
const SCATTER_SHIFTS = 8;
const scattered = (map, at) => {
  const pick = valueNoise(at.mul(0.29)).mul(SCATTER_SHIFTS);
  const k = floor(pick);
  const f = fract(pick);
  const gx = dFdx(at);
  const gy = dFdy(at);
  const a = map.sample(at.add(shiftOf(k))).grad(gx, gy);
  const b = map.sample(at.add(shiftOf(k.add(1)))).grad(gx, gy);
  return mix(a, b, smoothstep(0.2, 0.8, f));
};

export function wear(material, scan, { metres = 2, strength = 0.55, normal = 0.8, mean = 0.8, single = false, scatter = false } = {}) {
  if (!LIT(material) || !scan?.map || material.userData.core) return material;
  const uniforms = {
    uCoreMap: texture(scan.map),
    uCoreNormal: texture(scan.normalMap ?? FLAT),
    uCoreScale: uniform(1 / metres),
    uCoreStrength: uniform(strength),
    uCoreNormalStrength: uniform(scan.normalMap ? normal : 0),
    uCoreMean: uniform(mean ** 2.2),
  };
  const m = asNode(material);
  Object.defineProperty(m.userData, 'core', { value: uniforms, enumerable: false, configurable: true });
  const withNormal = Boolean(scan.normalMap);
  const nw = () => normalize(normalWorldGeometry);
  const cp = () => positionWorld.mul(uniforms.uCoreScale);
  onColor(
    m,
    (d) => {
      const n = nw();
      const p = cp();
      const read = (at) => (scatter ? scattered(uniforms.uCoreMap, at) : uniforms.uCoreMap.sample(at));
      if (single) return d.rgb.mul(mix(vec3(1, 1, 1), read(facing(n, p.zy, p.xz, p.xy)).rgb.div(uniforms.uCoreMean), uniforms.uCoreStrength));
      const w = weightsOf(n);
      const cc = read(p.zy).rgb.mul(w.x).add(read(p.xz).rgb.mul(w.y)).add(read(p.xy).rgb.mul(w.z));
      return d.rgb.mul(mix(vec3(1, 1, 1), cc.div(uniforms.uCoreMean), uniforms.uCoreStrength));
    },
    `core${withNormal ? ':n' : ''}${single ? ':1' : ''}${scatter ? ':r' : ''}`,
    uniforms,
  );
  if (withNormal)
    onNormal(
      m,
      (nrm) => {
        const n = nw();
        const p = cp();
        const unpack = (at) => (scatter ? scattered(uniforms.uCoreNormal, at) : uniforms.uCoreNormal.sample(at)).xyz.mul(2).sub(1);
        const s = uniforms.uCoreNormalStrength;
        const shifted = (dn) => normalize(nrm.add(cameraViewMatrix.mul(vec4(dn.sub(n), 0)).xyz.mul(faceDirection)));
        if (single) {
          const t = unpack(facing(n, p.zy, p.xz, p.xy)).xy.mul(s);
          return shifted(normalize(facing(n, vec3(t.add(n.zy), n.x).zyx, vec3(t.add(n.xz), n.y).xzy, vec3(t.add(n.xy), n.z))));
        }
        const w = weightsOf(n);
        const tx = unpack(p.zy);
        const ty = unpack(p.xz);
        const tz = unpack(p.xy);
        const x = vec3(tx.xy.mul(s).add(n.zy), n.x);
        const y = vec3(ty.xy.mul(s).add(n.xz), n.y);
        const z = vec3(tz.xy.mul(s).add(n.xy), n.z);
        return shifted(normalize(x.zyx.mul(w.x).add(y.xzy.mul(w.y)).add(z.xyz.mul(w.z))));
      },
      `core:normal${single ? ':1' : ''}${scatter ? ':r' : ''}`,
    );
  return m;
}

export const dress = (materials, roles, opts) => dressWith(wear, LIT, materials, roles, opts);
export const rolesFor = (materials) => rolesForWith(LIT, materials);
