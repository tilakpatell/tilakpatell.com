// A built room on the classic renderer: what its materials take of it. A
// room (a zone) is a box and a point in it. A cube is taken from that point
// of the room as it is lit (./probe.js), and every lit material standing in
// the room reads that cube as the box round it (a reflected ray followed to
// the box’s wall, the cube read toward where it meets it: a reflection lines
// up with the walls it shows), which is also the room’s only fill light: no
// ambient, no hemisphere. A floor reads the mirror’s picture (./mirror.js)
// in place of the cube where it is smooth enough, the picture slid by the
// floor’s own relief and blurred by its roughness; and every surface with a
// normal map wears the fine grain close to (./maps.js’s grain()), so a wall
// a metre from the eye is not a blur of its tile.
//
// The owner’s reference station’s (its kit.js’s compileHook and Zone), sum
// for sum: one onBeforeCompile, here in the fragment shader alone (the point
// shaded is found from the view, not carried from the vertex shader), so
// the depth a material draws is what it was. It has no twin on the node
// renderer yet; ./roomRules.js holds the numbers both are to read.
//
//   PLANAR_U: { tPlanar, uPlanarMatrix, uPlanarStrength }: the mirror’s, one a page (./mirror.js sets them)
//   DETAIL_U: { tDetail }: the fine grain, one a page
//   createZone(name, min, max, probe, { exposure, envIntensity }) → {
//     name, min, max, probe (Vector3s), group (the room’s meshes go under it), mats, env,
//     rig: { spots, points } (its lamps, for the pool), exposure, envIntensity, tick: [(t, dt) → void],
//     contains(point, pad?) → whether a point stands in it (its floor plan, and under its roof)
//     own(material) → the room’s material for one given it: a shared one’s copy (the same one each
//       time), any other standard one patched where it is
//     localize() → every mesh under its group given the room’s material
//     setEnv(texture) → the room’s cube on every material of its own
//     place(matrix) → the room stood elsewhere in the world: its box and its cube’s point, as read, moved;
//       probeAt: where its cube is taken from, in the world
//   }
//   A material’s userData says what it takes (./library.js): planar (the mirror), detail ([scale, lean,
//   rough]; false for none; the default by its tile and whether it is a floor), envI (its own factor on
//   the cube), shared.
//   wear: 'floor' | 'wall' (a scanned surface’s, ./library.js): the repeat broken and wear where it has a
//   cause, in metres in the world, over the fine grain: a macro tone and dirt at 7 and 23 m (WEAR), and on a
//   floor dirt where it meets its walls and a polish where it is walked, on a wall grime at its foot (the room’s
//   box is where its floor and walls are); wearK: [tone, grime, polish] in place of WEAR’s row

import * as THREE from 'three';
import { GRAIN_OF } from './looks';
import { MIRROR } from './roomRules';

export const PLANAR_U = { tPlanar: { value: null }, uPlanarMatrix: { value: new THREE.Matrix4() }, uPlanarStrength: { value: 0 } };
export const DETAIL_U = { tDetail: { value: null } };
// (the wear's strengths by kind: [tone, grime, polish]; a material's own wearK in their place)
export const WEAR = Object.freeze({ floor: Object.freeze([0.16, 0.22, 0.06]), wall: Object.freeze([0.14, 0.3, 0]) });

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const [T0, ...T4] = MIRROR.taps;
const TAPS = [
  `vec3 pc_ = textureLod( tPlanar, puv_, lod_ ).rgb * ${f(T0[2])};`,
  ...T4.map(([dx, dy, w]) => `pc_ += textureLod( tPlanar, puv_ + vec2( ${f(dx)} * px_.x, ${f(dy)} * px_.y ), lod_ ).rgb * ${f(w)};`),
].join('\n\t\t');

// (the point shaded, in the world: from the eye along the view, as three’s own lights find it)
const WORLD = 'vec3 roomWorld_ = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;';

const PARS = /* glsl */ `
#ifdef BOX_ENV
	uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uProbePos;
	vec3 boxProject( vec3 dir ) {
		${WORLD}
		vec3 nd = normalize( dir );
		nd += step( abs( nd ), vec3( 1e-5 ) ) * 1e-5;
		vec3 rb = max( ( uBoxMax - roomWorld_ ) / nd, ( uBoxMin - roomWorld_ ) / nd );
		float t = min( min( rb.x, rb.y ), rb.z );
		return t > 0.0 ? ( roomWorld_ + nd * t - uProbePos ) : dir;
	}
#endif
#ifdef USE_PLANAR
	uniform sampler2D tPlanar; uniform mat4 uPlanarMatrix; uniform float uPlanarStrength;
#endif
#ifdef USE_DETAIL
	uniform sampler2D tDetail; uniform vec3 uDetail;
#endif
#ifdef USE_WEAR
	uniform vec3 uWear;
	float wearHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
	float wearCell( vec2 p ) {
		vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
		return mix( mix( wearHash( i ), wearHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wearHash( i + vec2( 0.0, 1.0 ) ), wearHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
	}
	float wearNoise( vec2 p ) { return wearCell( p ) * 0.65 + wearCell( p * 2.7 + 5.3 ) * 0.35; }
#endif
`;
const UNBOXED = 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );';
const BOXED = `${UNBOXED}
			#ifdef BOX_ENV
				reflectVec = boxProject( reflectVec );
			#endif`;
// (the fine grain read twice, a tile and a little under a quarter of one, so it never shows its own repeat)
const ROUGH = /* glsl */ `
#ifdef USE_DETAIL
	vec4 dt_ = texture2D( tDetail, vNormalMapUv * uDetail.x );
	dt_ = mix( dt_, texture2D( tDetail, vNormalMapUv * uDetail.x * 0.23 + 0.37 ), 0.35 );
	roughnessFactor = clamp( roughnessFactor + ( dt_.b - 0.5 ) * uDetail.z, 0.04, 1.0 );
	diffuseColor.rgb *= 1.0 + ( dt_.b - 0.5 ) * uDetail.z * 0.9;
#endif
#ifdef USE_WEAR
	{
		${WORLD}
		#ifdef WEAR_FLOOR
			vec2 mp_ = roomWorld_.xz;
		#else
			vec2 mp_ = vec2( roomWorld_.x + roomWorld_.z, roomWorld_.y );
		#endif
		float tone_ = wearNoise( mp_ / 7.0 ) * 0.6 + wearNoise( mp_ / 23.0 + 17.0 ) * 0.4;
		float k_ = ( tone_ - 0.5 ) * uWear.x;
		diffuseColor.rgb *= 1.0 + k_;
		roughnessFactor = clamp( roughnessFactor - k_ * 0.5, 0.04, 1.0 );
		#ifdef WEAR_FLOOR
			vec2 edge_ = min( roomWorld_.xz - uBoxMin.xz, uBoxMax.xz - roomWorld_.xz );
			float d_ = min( edge_.x, edge_.y );
			float grime_ = ( 1.0 - smoothstep( 0.0, 1.4 + tone_ * 0.8, d_ ) ) * uWear.y;
			float worn_ = smoothstep( 2.0, 6.0, d_ ) * uWear.z;
		#else
			float grime_ = ( 1.0 - smoothstep( 0.0, 0.35 + tone_ * 0.5, roomWorld_.y - uBoxMin.y ) ) * uWear.y;
			float worn_ = 0.0;
		#endif
		diffuseColor.rgb *= 1.0 - grime_;
		roughnessFactor = clamp( roughnessFactor + grime_ * 0.6 - worn_, 0.04, 1.0 );
	}
#endif
`;
const SCALED = 'mapN.xy *= normalScale;';
const LEAN = `${SCALED}
	#ifdef USE_DETAIL
		mapN.xy += ( dt_.xy * 2.0 - 1.0 ) * uDetail.y;
	#endif`;
const REFLECT = /* glsl */ `
#ifdef USE_PLANAR
	{
		${WORLD}
		vec4 pclip_ = uPlanarMatrix * vec4( roomWorld_, 1.0 );
		vec3 wn_ = transformDirectionByInverseViewMatrix( normal, viewMatrix );
		vec2 puv_ = pclip_.xy / pclip_.w + wn_.xz * ${f(MIRROR.lean)};
		float r_ = material.roughness;
		float lod_ = r_ * ${f(MIRROR.blur)};
		vec2 px_ = ( ${f(MIRROR.spread[0])} + lod_ * ${f(MIRROR.spread[1])} ) / vec2( textureSize( tPlanar, 0 ) );
		${TAPS}
		float w_ = uPlanarStrength * ( 1.0 - smoothstep( ${f(MIRROR.fade[0])}, ${f(MIRROR.fade[1])}, r_ ) );
		radiance = mix( radiance, min( pc_, vec3( ${f(MIRROR.most)} ) ), w_ );
		reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( ${f(MIRROR.glint)} ) );
	}
#endif
`;

// what the patch leans on in three’s own shader: an upgrade that moves one is caught by room.test.js
export const HOOKS = Object.freeze({
  pars: '#include <envmap_physical_pars_fragment>',
  unboxed: UNBOXED,
  rough: '#include <roughnessmap_fragment>',
  normal: '#include <normal_fragment_maps>',
  scaled: SCALED,
  end: '#include <lights_fragment_end>',
  maps: '#include <lights_fragment_maps>',
  lightmap: 'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;',
  ibl: 'iblIrradiance += getIBLIrradiance( geometryNormal );',
});
// (a baked room’s lightmap, ./lightmap.js’s RGBM, is its diffuse fill in place of the cube’s: put where three puts
// the cube’s, so the highlight’s share is taken from it as from the cube’s; the cube stays the reflection)
const BAKED = THREE.ShaderChunk.lights_fragment_maps
  .replace(
    HOOKS.lightmap,
    `#ifdef LIGHTMAP_RGBM
			vec3 lmx_ = lightMapTexel.rgb * lightMapTexel.a;
			iblIrradiance += lmx_ * lmx_ * ( LIGHTMAP_RGBM * lightMapIntensity );
			vec3 lightMapIrradiance = vec3( 0.0 );
		#else
			${HOOKS.lightmap}
		#endif`,
  )
  .replace(HOOKS.ibl, `#ifndef LIGHTMAP_RGBM\n\t\t\t${HOOKS.ibl}\n\t\t\t#endif`);

const ZONE_OF = new WeakMap();
function compileHook(shader) {
  const z = ZONE_OF.get(this);
  if (z) Object.assign(shader.uniforms, z.u);
  shader.uniforms.tDetail = DETAIL_U.tDetail;
  shader.uniforms.uDetail = { value: new THREE.Vector3(...(this.userData.detail || [8, 0.3, 0.1])) };
  if (this.userData.wear) shader.uniforms.uWear = { value: new THREE.Vector3(...(this.userData.wearK || WEAR[this.userData.wear] || WEAR.wall)) };
  Object.assign(shader.uniforms, PLANAR_U);
  shader.fragmentShader = shader.fragmentShader
    .replace(HOOKS.pars, `${PARS}\n${THREE.ShaderChunk.envmap_physical_pars_fragment.replace(UNBOXED, BOXED)}`)
    .replace(HOOKS.rough, `${HOOKS.rough}\n${ROUGH}`)
    .replace(HOOKS.normal, THREE.ShaderChunk.normal_fragment_maps.replace(SCALED, LEAN))
    .replace(HOOKS.maps, BAKED)
    .replace(HOOKS.end, `${REFLECT}\n${HOOKS.end}`);
}

function patch(material, zone) {
  if (!material.isMeshStandardMaterial) return material;
  material.defines = { ...material.defines, BOX_ENV: '' };
  if (material.userData.planar) material.defines.USE_PLANAR = '';
  if (material.normalMap && material.userData.detail !== false) {
    material.defines.USE_DETAIL = '';
    material.userData.detail ||= GRAIN_OF({ floor: material.userData.planar }, material.userData.tile || 1);
  }
  if (material.userData.wear) {
    material.defines.USE_WEAR = '';
    if (material.userData.wear === 'floor') material.defines.WEAR_FLOOR = '';
  }
  // (its cube is its room’s own: nothing that hands out another environment may take it away)
  material.userData.keepEnv = true;
  ZONE_OF.set(material, zone);
  material.onBeforeCompile = compileHook;
  return material;
}

export function createZone(name, min, max, probe, opts = {}) {
  const zone = {
    name,
    min: new THREE.Vector3(...min),
    max: new THREE.Vector3(...max),
    probe: new THREE.Vector3(...probe),
    group: new THREE.Group(),
    mats: new Map(),
    env: null,
    rig: { spots: [], points: [] },
    exposure: opts.exposure ?? 1,
    envIntensity: opts.envIntensity ?? 1,
    tick: [],
    dynShadow: false,
    contains: (p, pad = 0) => p.x > zone.min.x - pad && p.x < zone.max.x + pad && p.z > zone.min.z - pad && p.z < zone.max.z + pad && p.y < zone.max.y + 0.4 + pad && p.y > -2,
    own(m) {
      if (!m || !m.isMeshStandardMaterial) return m;
      if (ZONE_OF.has(m)) return m;
      // (one made its own after the room’s cube was taken wears it at once)
      const wear = (x) => {
        if (!zone.env) return x;
        x.envMap = zone.env;
        x.envMapIntensity = (x.userData.envI ?? 1) * zone.envIntensity;
        return x;
      };
      if (!m.userData.shared) {
        patch(m, zone);
        zone.mats.set(m, m);
        return wear(m);
      }
      let c = zone.mats.get(m);
      if (!c) {
        c = m.clone();
        c.userData.shared = false;
        patch(c, zone);
        zone.mats.set(m, c);
        wear(c);
      }
      return c;
    },
    localize() {
      zone.group.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => zone.own(m)) : zone.own(o.material);
      });
    },
    setEnv(texture) {
      zone.env = texture;
      for (const c of zone.mats.values()) {
        c.envMap = texture;
        c.envMapIntensity = (c.userData.envI ?? 1) * zone.envIntensity;
        c.needsUpdate = true;
      }
    },
  };
  zone.u = { uBoxMin: { value: zone.min.clone() }, uBoxMax: { value: zone.max.clone() }, uProbePos: { value: zone.probe.clone() } };
  zone.probeAt = zone.u.uProbePos.value;
  // the room stood somewhere else in the world (a turn about the upright by quarter turns, and a move): its
  // box and its cube’s point as the materials read them, in the world; min, max and probe stay its own
  zone.place = (matrix) => {
    const a = zone.min.clone().applyMatrix4(matrix);
    const b = zone.max.clone().applyMatrix4(matrix);
    zone.u.uBoxMin.value.copy(a).min(b);
    zone.u.uBoxMax.value.copy(a).max(b);
    zone.u.uProbePos.value.copy(zone.probe).applyMatrix4(matrix);
  };
  zone.group.name = name;
  return zone;
}
