// Rendering kit: box-projected reflection probes, planar floor reflections, geometry batching, material library.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ------------------------------------------------------------------ shader patch
export const DETAIL_U = { tDetail: { value: null } };
const NORMAL_CHUNK = THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;
	#ifdef USE_DETAIL
		mapN.xy += ( dt_.xy * 2.0 - 1.0 ) * uDetail.y;
	#endif`);
export const PLANAR_U = {
  tPlanar: { value: null },
  uPlanarMatrix: { value: new THREE.Matrix4() },
  uPlanarStrength: { value: 0 },
};

const ENV_CHUNK = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
  `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			#ifdef BOX_ENV
				reflectVec = boxProject( reflectVec );
			#endif`);

function compileHook(shader) {
  const z = ZONE_OF.get(this);
  if (z) { shader.uniforms.uBoxMin = z.u.uBoxMin; shader.uniforms.uBoxMax = z.u.uBoxMax; shader.uniforms.uProbePos = z.u.uProbePos; }
  shader.uniforms.tDetail = DETAIL_U.tDetail; shader.uniforms.uDetail = { value: new THREE.Vector3(...(this.userData.detail || [8, .3, .1])) };
  shader.uniforms.tPlanar = PLANAR_U.tPlanar; shader.uniforms.uPlanarMatrix = PLANAR_U.uPlanarMatrix; shader.uniforms.uPlanarStrength = PLANAR_U.uPlanarStrength;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      varying vec3 vWPos;
      #ifdef USE_PLANAR
        uniform mat4 uPlanarMatrix; varying vec4 vPlanarUv;
      #endif`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 wp_ = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        wp_ = instanceMatrix * wp_;
      #endif
      wp_ = modelMatrix * wp_;
      vWPos = wp_.xyz;
      #ifdef USE_PLANAR
        vPlanarUv = uPlanarMatrix * wp_;
      #endif`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <envmap_physical_pars_fragment>', `
      varying vec3 vWPos;
      #ifdef BOX_ENV
        uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uProbePos;
        vec3 boxProject( vec3 dir ) {
          vec3 nd = normalize( dir );
          nd += step( abs( nd ), vec3( 1e-5 ) ) * 1e-5;
          vec3 rb = max( ( uBoxMax - vWPos ) / nd, ( uBoxMin - vWPos ) / nd );
          float t = min( min( rb.x, rb.y ), rb.z );
          return t > 0.0 ? ( vWPos + nd * t - uProbePos ) : dir;
        }
      #endif
      #ifdef USE_PLANAR
        uniform sampler2D tPlanar; uniform float uPlanarStrength; varying vec4 vPlanarUv;
      #endif
      #ifdef USE_DETAIL
        uniform sampler2D tDetail; uniform vec3 uDetail;
      #endif
      ${ENV_CHUNK}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_DETAIL
        vec4 dt_ = texture2D( tDetail, vNormalMapUv * uDetail.x );
        dt_ = mix( dt_, texture2D( tDetail, vNormalMapUv * uDetail.x * 0.23 + 0.37 ), 0.35 );
        roughnessFactor = clamp( roughnessFactor + ( dt_.b - 0.5 ) * uDetail.z, 0.04, 1.0 );
        diffuseColor.rgb *= 1.0 + ( dt_.b - 0.5 ) * uDetail.z * 0.9;
      #endif`)
    .replace('#include <normal_fragment_maps>', NORMAL_CHUNK)
    .replace('#include <lights_fragment_end>', `
      #ifdef USE_PLANAR
      {
        vec3 wn_ = inverseTransformDirection( normal, viewMatrix );
        vec2 puv_ = vPlanarUv.xy / vPlanarUv.w + wn_.xz * 0.035;
        float r_ = material.roughness;
        float lod_ = r_ * 8.0;
        vec2 px_ = ( 1.5 + lod_ * 2.0 ) / vec2( textureSize( tPlanar, 0 ) );
        vec3 pc_ = textureLod( tPlanar, puv_, lod_ ).rgb * 0.4;
        pc_ += textureLod( tPlanar, puv_ + vec2( px_.x, px_.y * 0.5 ), lod_ ).rgb * 0.15;
        pc_ += textureLod( tPlanar, puv_ - vec2( px_.x, px_.y * 0.5 ), lod_ ).rgb * 0.15;
        pc_ += textureLod( tPlanar, puv_ + vec2( -px_.x * 0.5, px_.y ), lod_ ).rgb * 0.15;
        pc_ += textureLod( tPlanar, puv_ - vec2( -px_.x * 0.5, px_.y ), lod_ ).rgb * 0.15;
        float w_ = uPlanarStrength * ( 1.0 - smoothstep( 0.3, 0.72, r_ ) );
        radiance = mix( radiance, min( pc_, vec3( 2.6 ) ), w_ );
        reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 3.5 ) );
      }
      #endif
      #include <lights_fragment_end>`);
}

const ZONE_OF = new WeakMap();
function patchStd(mat, zone) {
  if (!mat.isMeshStandardMaterial) return mat;
  mat.defines = Object.assign({}, mat.defines, { BOX_ENV: '' });
  if (mat.userData.planar) mat.defines.USE_PLANAR = '';
  if (mat.normalMap && mat.userData.detail !== false) { mat.defines.USE_DETAIL = ''; if (!mat.userData.detail) { const t = mat.userData.tile || 1; mat.userData.detail = [Math.max(3, t * 4), mat.userData.planar ? .1 : .3, mat.userData.planar ? .05 : .12]; } }
  ZONE_OF.set(mat, zone);
  mat.onBeforeCompile = compileHook;
  return mat;
}

// ------------------------------------------------------------------ zones
export class Zone {
  /** min/max: interior bounds used for box projection and "camera is here" tests. */
  constructor(name, min, max, probe, opts = {}) {
    this.name = name; this.min = new THREE.Vector3(...min); this.max = new THREE.Vector3(...max);
    this.probe = new THREE.Vector3(...probe);
    this.u = { uBoxMin: { value: this.min }, uBoxMax: { value: this.max }, uProbePos: { value: this.probe } };
    this.group = new THREE.Group(); this.group.name = name;
    this.mats = new Map(); this.env = null;
    this.rig = { spots: [], points: [] }; this.exposure = opts.exposure ?? 1; this.envIntensity = opts.envIntensity ?? 1;
    this.tick = [];           // animation callbacks (t, dt)
    this.dynShadow = false;
  }
  contains(p, pad = 0) { return p.x > this.min.x - pad && p.x < this.max.x + pad && p.z > this.min.z - pad && p.z < this.max.z + pad && p.y < this.max.y + .4 + pad && p.y > -2; }
  own(m) {
    if (!m || !m.isMeshStandardMaterial) return m;
    if (ZONE_OF.has(m)) return m;
    if (!m.userData.shared) { patchStd(m, this); this.mats.set(m, m); return m; }
    let c = this.mats.get(m);
    if (!c) { c = m.clone(); c.userData.shared = false; patchStd(c, this); this.mats.set(m, c); }
    return c;
  }
  /** Give every mesh in this zone a material bound to this zone's reflection probe. */
  localize() {
    this.group.traverse(o => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(m => this.own(m)) : this.own(o.material);
    });
  }
  setEnv(tex) {
    this.env = tex;
    for (const c of this.mats.values()) { c.envMap = tex; c.envMapIntensity = (c.userData.envI ?? 1) * this.envIntensity; c.needsUpdate = true; }
  }
}

// ------------------------------------------------------------------ geometry batching
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function xf(x, y, z, o = {}) {
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ'); _q.setFromEuler(_e);
  const s = o.s ?? 1; _s.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
  return _m.compose(_p.set(x, y, z), _q, _s).clone();
}
/** Box whose UVs are in metres / tile so textures keep one density everywhere. */
export function boxGeo(w, h, d, tile = 0, round = 0) {
  const g = round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d);
  if (tile && !round) {
    const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const off = (w * 0.37 + h * 0.61 + d * 0.83) % 1;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile + off, uv.getY(i) * dims[f][1] / tile + off * .7); }
  }
  return g;
}
export class Builder {
  constructor(parent) { this.parent = parent; this.buckets = new Map(); }
  _push(geo, mat, m4, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.applyMatrix4(m4);
    if (mat.userData.worldUV && g.attributes.uv) {
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, t = mat.userData.tile || 2;
      for (let i = 0; i < P.count; i++) { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)); if (ay > ax && ay > az) U.setXY(i, P.getX(i) / t, P.getZ(i) / t); else if (ax > az) U.setXY(i, P.getZ(i) / t, P.getY(i) / t); else U.setXY(i, P.getX(i) / t, P.getY(i) / t); }
    }
    const cast = o.cast ?? !mat.isMeshBasicMaterial, recv = o.recv ?? !mat.isMeshBasicMaterial;
    const key = mat.uuid + (cast ? 'c' : '') + (recv ? 'r' : '');
    let b = this.buckets.get(key); if (!b) this.buckets.set(key, b = { mat, cast, recv, list: [] });
    b.list.push(g); return this;
  }
  box(mat, w, h, d, x, y, z, o = {}) { return this._push(boxGeo(w, h, d, o.tile ?? mat.userData.tile ?? 0, o.round || 0), mat, xf(x, y, z, o), o); }
  /** Box from bounds. */
  bb(mat, x0, x1, y0, y1, z0, z1, o = {}) { return this.box(mat, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o); }
  cyl(mat, r, h, x, y, z, o = {}) {
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 24, 1, !!o.open);
    const tile = o.tile ?? mat.userData.tile ?? 0;
    if (tile) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * r / tile, uv.getY(i) * h / tile); }
    return this._push(g, mat, xf(x, y, z, o), o);
  }
  geo(mat, g, x = 0, y = 0, z = 0, o = {}) { return this._push(g, mat, xf(x, y, z, o), o); }
  finish() {
    for (const b of this.buckets.values()) {
      const g = mergeGeometries(b.list, false); if (!g) continue;
      const mesh = new THREE.Mesh(g, b.mat); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      this.parent.add(mesh); b.list.forEach(x => x.dispose());
    }
    this.buckets.clear();
  }
}
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
  if (o.s) m.scale.setScalar(o.s);
  m.castShadow = o.cast ?? !mat.isMeshBasicMaterial; m.receiveShadow = o.recv ?? !mat.isMeshBasicMaterial;
  parent.add(m); return m;
}

// ------------------------------------------------------------------ planar reflection (one plane, y = 0)
export class Planar {
  constructor(w, h) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.PerspectiveCamera(); this.hide = [];
    PLANAR_U.tPlanar.value = this.rt.texture;
    this._n = new THREE.Vector3(0, 1, 0); this._v = new THREE.Vector3(); this._t = new THREE.Vector3(); this._l = new THREE.Vector3();
    this._r = new THREE.Matrix4(); this._pl = new THREE.Plane(); this._cp = new THREE.Vector4(); this._q = new THREE.Vector4();
  }
  setSize(w, h) { this.rt.setSize(Math.max(64, w | 0), Math.max(64, h | 0)); }
  render(renderer, scene, camera) {
    const n = this._n, cam = this.cam, view = this._v, target = this._t, look = this._l;
    const cw = view.setFromMatrixPosition(camera.matrixWorld).clone();
    if (cw.y <= 0.01) return;
    view.copy(cw).negate().reflect(n).negate();
    this._r.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(this._r).add(cw);
    target.copy(look).negate().reflect(n).negate();
    cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(this._r).reflect(n); cam.lookAt(target);
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    PLANAR_U.uPlanarMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane so nothing below the floor leaks into the mirror image
    this._pl.setFromNormalAndCoplanarPoint(n, new THREE.Vector3(0, 0.002, 0)).applyMatrix4(cam.matrixWorldInverse);
    const cp = this._cp.set(this._pl.normal.x, this._pl.normal.y, this._pl.normal.z, this._pl.constant), pm = cam.projectionMatrix, q = this._q;
    q.x = (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0]; q.y = (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1; q.w = (1 + pm.elements[10]) / pm.elements[14];
    cp.multiplyScalar(2 / cp.dot(q));
    pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1; pm.elements[14] = cp.w;
    const vis = this.hide.map(o => o.visible); this.hide.forEach(o => { o.visible = false; });
    const prev = renderer.getRenderTarget(), s = PLANAR_U.uPlanarStrength.value; PLANAR_U.uPlanarStrength.value = 0;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    PLANAR_U.uPlanarStrength.value = s; this.hide.forEach((o, i) => { o.visible = vis[i]; });
  }
}

// ------------------------------------------------------------------ materials
const _emis = new Map();
/** Unlit HDR emitter: colour * intensity straight into the HDR buffer so bloom picks it up. */
export function glow(color, intensity = 4) {
  const k = color + ':' + intensity; if (_emis.has(k)) return _emis.get(k);
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }); _emis.set(k, m); return m;
}
/** Self-lit screen / hologram panel from a canvas texture. */
export function screenMat(tex, boost = 1.4, opts = {}) {
  return new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(boost, boost, boost), transparent: opts.transparent ?? true, depthWrite: false, side: opts.side ?? THREE.DoubleSide, blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: opts.opacity ?? 1 });
}

export function makeLib(T) {
  const std = (t, o = {}, tile = 2) => {
    const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1, ...o });
    m.userData.shared = true; m.userData.tile = tile; return m;
  };
  const phys = (o, tile = 0) => { const m = new THREE.MeshPhysicalMaterial(o); m.userData.shared = true; m.userData.tile = tile; return m; };
  const plain = (o, tile = 0) => { const m = new THREE.MeshStandardMaterial(o); m.userData.shared = true; m.userData.tile = tile; return m; };
  const L = {};
  // surfaces only some stations use are made on first use, so a station paints only what it shows
  const lazy = (k, f) => Object.defineProperty(L, k, { configurable: true, enumerable: true, get() { const v = f(); Object.defineProperty(L, k, { value: v, enumerable: true }); return v; } });
  lazy('deck', () => { const m = std(T.deck, { normalScale: new THREE.Vector2(1.1, 1.1) }, 4); m.userData.planar = true; return m; });
  lazy('gloss', () => { const m = std(T.gloss, {}, 2); m.userData.planar = true; return m; });
  lazy('wall', () => std(T.wall, {}, 4));
  L.hull = std(T.hull, {}, 2);
  L.hullLight = std(T.hull, { color: 0xb9bec6 }, 2);
  L.brushed = std(T.brushed, {}, 1);
  L.brushedDark = std(T.brushed, { color: 0x3c4046 }, 1);
  lazy('panel', () => std(T.panel, {}, 2));
  lazy('panelDark', () => std(T.panel, { color: 0x4a4e56 }, 2));
  lazy('hazard', () => std(T.hazard, {}, 1));
  lazy('grate', () => std(T.grate, { alphaMap: T.grate.alphaMap, alphaTest: 0.5, side: THREE.DoubleSide }, 1));
  const paint = c => std(T.paint, { color: c }, 2);
  L.pYellow = paint(0xd9a516); L.pOrange = paint(0xd2591b); L.pRed = paint(0xa51f1c); L.pWhite = paint(0xd6d8da);
  L.pBlue = paint(0x34506e); L.pOlive = paint(0x5d6348); L.pDark = paint(0x2a2d31); L.pSand = paint(0xa89b7c); L.pGreen = paint(0x2c6e56);
  const crate = c => std(T.crate, { color: c }, 0);
  for (const [k, c] of [['crateBlue', 0x4a6583], ['crateSand', 0xb3a584], ['crateOlive', 0x6c7354], ['crateOrange', 0xc8612a], ['crateGrey', 0x8c9198]]) lazy(k, () => crate(c));
  const mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(.25, .25) };
  L.chrome = plain({ color: 0xe8eaee, metalness: 1, roughness: 0.14, ...mr }, 1);
  L.steel = plain({ color: 0xa9adb3, metalness: 1, roughness: 0.42, ...mr }, 1);
  L.gold = plain({ color: 0xffc35a, metalness: 1, roughness: 0.2, ...mr }, 1);
  L.copper = plain({ color: 0xd98a5b, metalness: 1, roughness: 0.34, ...mr }, 1);
  L.blackMetal = plain({ color: 0x1c1d20, metalness: .9, roughness: 0.5, ...mr }, 1);
  L.brass = plain({ color: 0xb08d57, metalness: 1, roughness: 0.27, ...mr }, 1);
  L.leather = plain({ color: 0x7c4526, metalness: 0, roughness: 0.48, ...mr, normalScale: new THREE.Vector2(.6, .6) }, 1);
  L.rubber = plain({ color: 0x0e0e10, metalness: 0, roughness: 0.85 }, 1);
  L.plasticDark = plain({ color: 0x17181b, metalness: 0, roughness: 0.42, ...mr }, 1);
  L.plasticGrey = plain({ color: 0xbab7af, metalness: 0, roughness: 0.6, ...mr }, 1);
  L.pcb = plain({ color: 0x0c3b2a, metalness: .1, roughness: 0.38, ...mr }, 1);
  L.blackGloss = phys({ color: 0x08090b, metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, ...mr }, 1);
  L.redGloss = phys({ color: 0x8e1414, metalness: 0.1, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08, ...mr }, 1);
  L.whiteGloss = phys({ color: 0xd9dbde, metalness: 0, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1, ...mr }, 1);
  L.glass = phys({ color: 0x0b1118, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }, 0);
  L.glass.userData.envI = 1.6;
  L.fabric = std(T.fabric, {}, .5);
  L.walnut = std(T.planks, { color: 0xd9b38c }, 1.2); L.fabricRed = std(T.fabric, { color: 0x9a3a2c }, .5);
  const wuv = m => { m.userData.worldUV = true; return m; }, fl = m => { m.userData.planar = true; return m; };
  // room sets are made when a station first asks for one, so a station paints only its own surfaces
  const sets = {
    prom: () => ({ wall: wuv(std(T.fluted, {}, 2)), floor: fl(std(T.terrazzo, {}, 2)), ceil: wuv(std(T.ceil, { color: 0xb9b2a4 }, 2)) }),
    bayA: () => ({ wall: wuv(std(T.molded, {}, 2)), floor: fl(std(T.pcb, {}, 2)), ceil: wuv(std(T.ceil, { color: 0x9aa08c }, 2)) }),
    bayB: () => { const m = { wall: wuv(std(T.slats, {}, 2)), floor: fl(std(T.planks, {}, 2)), ceil: wuv(std(T.ceil, { color: 0xb8a48c }, 2)) }; m.wall.userData.envI = 1.7; m.wall.userData.detail = [8, .22, .1]; return m; },
    bayC: () => { const m = { wall: wuv(std(T.mesh, {}, 2)), floor: fl(std(T.raised, {}, 2)), ceil: wuv(std(T.ceil, { color: 0x8d96a3 }, 2)) }; m.wall.userData.envI = 1.5; return m; },
    bayD: () => { const m = { wall: wuv(std(T.hexfelt, {}, 2)), floor: fl(std(T.stud, {}, 2)), ceil: wuv(std(T.ceil, { color: 0x9fa9b8 }, 2)) }; m.floor.userData.detail = [8, .12, .05]; m.wall.userData.detail = [10, .5, .1]; return m; },
    deck: () => { const m = { wall: wuv(std(T.carbon, {}, 2)), floor: fl(std(T.stone, {}, 2)), ceil: wuv(std(T.ceil, { color: 0x6a6660 }, 2)) }; m.wall.userData.envI = 1.6; return m; },
  };
  L.rm = new Proxy({}, { get(t, k) { if (!(k in t) && sets[k]) t[k] = sets[k](); return t[k]; } });
  /** A room's three surfaces from texture names: walls and ceiling world-anchored, floor reflecting. */
  L.roomSet = (wall, floor, ceilColor = 0xa0a4aa, o = {}) => ({ wall: wuv(std(T[wall], o.wall || {}, o.wallTile || 2)), floor: fl(std(T[floor], o.floor || {}, o.floorTile || 2)), ceil: wuv(std(T[o.ceil || 'ceil'], { color: ceilColor }, 2)) });
  L.std = std; L.plain = plain; L.phys = phys; L.wuv = wuv; L.fl = fl;
  L.plating = std(T.plating, { color: 0xd2d5da, metalness: .4 }, 9);
  L.platingDark = std(T.plating, { color: 0x61656d, metalness: .5 }, 9);
  L.solar = std(T.solar, {}, 2); L.solar.userData.envI = 1.4;
  L.foil = std(T.foil, { color: 0xc9a468 }, 1.5);
  return L;
}

const PROXY = new THREE.MeshBasicMaterial({ visible: false });
/** Invisible hit box that makes something clickable: label is the prompt, fn runs on click / E. */
export function hot(ctx, zone, parent, size, pos, label, fn, range = 9, markOff = null) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), PROXY); m.position.set(pos[0], pos[1], pos[2]);
  m.userData.hot = { label, fn, zone, range, markOff }; parent.add(m); ctx.hots.push(m); return m;
}

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
