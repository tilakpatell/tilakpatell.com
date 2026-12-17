// The ground's shadow on itself as TSL, for the new planet engine on three's
// node renderer: the ground drawn from straight above into a heightfield
// round the eye (metres over the eye's tangent plane, so the world's curve is
// in it), then ./terrainshadow.js's march toward the sun for every texel, a
// cell a step, soft across the sun's disc. It is made again only when the
// eye has crossed an eighth of the field or the sun has moved 0.05°. A ground
// material multiplies its direct sun by terrainSun(positionWorld). Held to
// the CPU twin end to end in Chromium by ./shadownodes-check.mjs. Pure at
// module scope: three comes in as an argument.
//
// Heights are read with a bilinear made by hand from four nearest samples: a
// float32 texture is not filterable on every WebGPU device, and half floats
// lose metres at a mountain's height. The shadow itself is 8-bit, filtered.
//
//   createShadowNodes({ THREE, tsl }, { level, spanM }) → {
//     heightNode(positionWorld): a float node, metres over the eye's tangent plane, for the material the
//       engine draws its chunks with into the field (its own morphing positionNode kept),
//     terrainSun(positionWorld): a float node, 0 … 1, how much of the sun the ground there sees (1 outside),
//     update(renderer, { drawHeights, ground, centre, up, north, sun }) → whether it was made again;
//       drawHeights(renderer, camera, target, heightNode) draws the ground into `target` from `camera`;
//       without it `ground` (a scene of plain meshes) is drawn with a material of heightNode,
//     targets: { heights, shadow }, dispose() }
//   SHADOW_LEVELS: the field's size at each level (the same march, a coarser field)

import { SHADOW_STEPS, SUN_RADIUS } from './terrainshadow.js';

export const SHADOW_LEVELS = Object.freeze({
  ultra: Object.freeze({ size: 1024 }),
  high: Object.freeze({ size: 1024 }),
  mid: Object.freeze({ size: 768 }),
  low: Object.freeze({ size: 512 }),
});

export function createShadowNodes({ THREE, tsl }, { level = 'ultra', spanM = 64000 } = {}) {
  const L = SHADOW_LEVELS[level] ?? SHADOW_LEVELS.ultra;
  const { Fn, float, vec2, vec4, uniform, texture, uv, smoothstep, clamp, max, floor, atan, dot, Loop, If, Break } = tsl;
  const n = L.size, cell = spanM / n, steps = Math.min(SHADOW_STEPS, Math.round(spanM / 2 / cell));
  const heights = new THREE.RenderTarget(n, n, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const shadow = new THREE.RenderTarget(n, n, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const u = {
    centre: uniform(new THREE.Vector3()),
    up: uniform(new THREE.Vector3(0, 1, 0)),
    east: uniform(new THREE.Vector3(1, 0, 0)),
    north: uniform(new THREE.Vector3(0, 0, -1)),
    sunLocal: uniform(new THREE.Vector3(0, 0, 1)),
  };

  const heightNode = (p) => dot(p.sub(u.centre), u.up);

  // the field's height at texel coordinates (x, y; y north), bilinear from four nearest samples at texel
  // centres, clamped to the field. Sampled through uv, not loaded by memory row: the two backends keep a
  // target's rows in opposite orders, and uv is the one convention three holds the same on both
  const heightAt = (x, y) => {
    const fx = clamp(x, 0, n - 1.001), fy = clamp(y, 0, n - 1.001);
    const i = floor(fx), j = floor(fy), ax = fx.sub(i), ay = fy.sub(j);
    const at = (di, dj) => texture(heights.texture, vec2(i.add(di + 0.5), j.add(dj + 0.5)).div(n)).r;
    return at(0, 0).mul(float(1).sub(ax)).add(at(1, 0).mul(ax)).mul(float(1).sub(ay)).add(at(0, 1).mul(float(1).sub(ax)).add(at(1, 1).mul(ax)).mul(ay));
  };

  const march = Fn(() => {
    // texel centres: (i + .5) / n ↔ i, by the quad's uv. three's QuadMesh runs its uv top-down, so in this
    // frame the field's rows run south and the sun's northward step is taken as −y (below): found against
    // the CPU twin on both backends (./shadownodes-check.mjs), the one of four ways that agrees
    const x0 = uv().x.mul(n).sub(0.5), y0 = uv().y.mul(n).sub(0.5);
    const s = u.sunLocal, across = s.xy.length();
    const lit = float(1).toVar();
    If(across.greaterThan(1e-6), () => {
      const el = atan(s.z, across), dir = s.xy.div(across).mul(vec2(1, -1));
      const h0 = heightAt(x0, y0);
      const block = float(0).toVar();
      Loop({ start: 1, end: steps + 1, type: 'int', condition: '<' }, ({ i }) => {
        const k = float(i);
        const x = x0.add(dir.x.mul(k)), y = y0.add(dir.y.mul(k));
        If(x.lessThan(0).or(y.lessThan(0)).or(x.greaterThan(n - 1)).or(y.greaterThan(n - 1)), () => { Break(); });
        block.assign(max(block, atan(heightAt(x, y).sub(h0), k.mul(cell))));
      });
      lit.assign(smoothstep(-SUN_RADIUS, SUN_RADIUS, el.sub(block)));
    });
    return vec4(lit, 0, 0, 1);
  });

  const marchMaterial = new THREE.MeshBasicNodeMaterial();
  marchMaterial.colorNode = march();
  marchMaterial.toneMapped = false;
  const quad = new THREE.QuadMesh(marchMaterial);
  const plain = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  plain.colorNode = vec4(heightNode(tsl.positionWorld), 0, 0, 1);
  plain.toneMapped = false;
  const above = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1);

  const terrainSun = (p) => {
    const d = p.sub(u.centre);
    const uv = vec2(dot(d, u.east), dot(d, u.north)).div(spanM).add(0.5);
    const inside = uv.x.greaterThanEqual(0).and(uv.y.greaterThanEqual(0)).and(uv.x.lessThanEqual(1)).and(uv.y.lessThanEqual(1));
    // the field's last cells fade to the open sun, so its edge draws no line
    const edge = smoothstep(0, 0.04, uv.x.min(uv.y).min(float(1).sub(uv.x)).min(float(1).sub(uv.y)));
    // the march's quad wrote its rows top-down (its uv), so the field is read with v turned over
    return inside.select(float(1).add(texture(shadow.texture, vec2(uv.x, float(1).sub(uv.y))).r.sub(1).mul(edge)), float(1));
  };

  let last = null;
  function update(renderer, { drawHeights, ground, centre, up, north, sun }) {
    const U = new THREE.Vector3().copy(up).normalize();
    const N = new THREE.Vector3().copy(north).addScaledVector(U, -new THREE.Vector3().copy(north).dot(U)).normalize();
    const E = new THREE.Vector3().crossVectors(N, U).normalize();
    const S = new THREE.Vector3().copy(sun).normalize();
    const local = new THREE.Vector3(S.dot(E), S.dot(N), S.dot(U));
    const moved = !last || last.centre.distanceTo(centre) > spanM / 8 || last.up.dot(U) < 0.999999 || last.sun.dot(local) < Math.cos((0.05 * Math.PI) / 180);
    if (!moved) return false;
    last = { centre: new THREE.Vector3().copy(centre), up: U.clone(), sun: local.clone() };
    u.centre.value.copy(centre); u.up.value.copy(U); u.east.value.copy(E); u.north.value.copy(N); u.sunLocal.value.copy(local);
    const half = spanM / 2, tall = 20000;
    Object.assign(above, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: 2 * tall });
    above.position.copy(centre).addScaledVector(U, tall);
    above.up.copy(N);
    above.lookAt(centre);
    above.updateProjectionMatrix();
    above.updateMatrixWorld();
    const kept = renderer.getRenderTarget();
    renderer.setRenderTarget(heights);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    if (drawHeights) drawHeights(renderer, above, heights, heightNode);
    else if (ground) {
      const keptOverride = ground.overrideMaterial;
      ground.overrideMaterial = plain;
      renderer.render(ground, above);
      ground.overrideMaterial = keptOverride;
    }
    renderer.setRenderTarget(shadow);
    quad.render(renderer);
    renderer.setRenderTarget(kept);
    return true;
  }

  const dispose = () => { heights.dispose(); shadow.dispose(); marchMaterial.dispose(); plain.dispose(); };
  return { heightNode, terrainSun, update, targets: { heights, shadow }, dispose, level: L, uniforms: u };
}
