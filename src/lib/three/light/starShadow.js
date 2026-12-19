// A star's shadow edge from its true size (classic renderer): percentage-closer
// soft shadows (PCSS) on the key's shadow map, the penumbra set by the angle
// the nearest star fills in the sky and the gap between what casts and what
// takes the shadow. A star of angular radius θ seen past an edge a gap g in
// front of a face lights that face through a band 2·g·tan θ wide: sharp
// where a turret meets the hull, wider down the length of a wing's shade,
// widest in a capital's shade far below its tower. The ship-sized box it is
// read from is ./heroShadow.js's.
//
// The kernel reads raw depth, so the renderer's map is three's basic one
// (nearest, no comparison) wherever a level takes it, and each filter tap is
// compared at its four texels and blended (bilinear PCF by hand), so the edge
// has no steps at any size. Per pixel, under a Vogel disc turned by
// interleaved gradient noise:
//   1. the search: `search` taps over the widest penumbra a blocker between
//      the box's near face and the pixel could cast; none blocked is lit
//      (the search's cost alone), every one blocked is shade;
//   2. else the penumbra from the blockers' mean depth, never under
//      LEAST texels (a contact edge still filtered), and `filter` taps over it.
// Box and star are one uniform: the normalised depth's penumbra in the map's
// UV (`penumbraScale`). The box ./heroShadow.js fits is a cube, so that is
// tan θ itself.
//
//   angularRadius(r, d) → θ, the half-angle a star of radius r fills from d (π/2 inside it)
//   penumbraWidth(gap, θ) → the band's width, 2·gap·tan θ
//   penumbraScale({ theta, depth, width }) → UV of penumbra radius per unit of normalised depth gap
//   searchRadius(z, scale, size) → UV: the search's radius for a pixel at normalised depth z
//   filterRadius(gap, scale, size, search) → UV: the filter's, LEAST texels at least, the search's at most
//   PCSS: taps a level ({ search, filter }); pcssOf(detail) → its row
//   texelsPer(r, size) → metres a texel for a box round a sphere of radius r (heroShadow's SPARE)
//   DENSITY: the classes' sizes (m) a texel is stated for; densityTable(sizes) → texel (m) a class a level
//   PCSS_UNIFORMS: the shared uniforms (the key is one light); setStar(theta, { depth, width })
//   pcssChunk(chunk) → three's shadowmap_pars_fragment with the kernel in, or null if it moved
//   pcssPatch(shader, detail) → the kernel put into a compiling shader; pcssKey(detail) → its program key's part
//   teachPcss(material, detail) → whether a material ./finish.js taught now takes the edge (once each)

import * as THREE from 'three';

// cells of the taps' turning noise a map texel (the kernel's slIgn): fine enough that a magnified texel's band shows no
// blocks, held to the map so it never swims
export const NOISE_SUB = 4;
export const LEAST = 1.5; // texels: the narrowest band, under which a coarse map's edge shows its steps
export const SEARCH_MOST = 0.25; // of the map: the widest search (a star some 28° across, near the home stations)
export const SLOPE_MOST = 4; // the receiver plane's depth a UV at most (a face 76° to the light, in the cube box)
export const SPARE = 1.05; // (./heroShadow.js's: the box a twentieth past the sphere)

// taps a pixel at each level: Low's search and filter stay near three's PCF it replaces (5 hardware-bilinear
// taps, 20 texels): 4 to search, and in a penumbra 6 filter taps of 4 texels each, 28 in all
export const PCSS = Object.freeze({
  low: Object.freeze({ search: 4, filter: 6 }),
  mid: Object.freeze({ search: 8, filter: 12 }),
  high: Object.freeze({ search: 12, filter: 20 }),
  ultra: Object.freeze({ search: 16, filter: 32 }),
});
export const pcssOf = (detail) => PCSS[detail] ?? PCSS.low;
// texel reads a pixel at most: the search, then four a filter tap
export const tapsOf = (row) => row.search + 4 * row.filter;

export function angularRadius(r, d) {
  if (!(r > 0)) return 0;
  if (!(d > r)) return Math.PI / 2;
  return Math.asin(r / d);
}

export const penumbraWidth = (gap, theta) => 2 * Math.max(0, gap) * Math.tan(Math.max(0, Math.min(theta, Math.PI / 2 - 1e-6)));

// the radius (half the band) in UV for a gap of one normalised depth: depth and width the box's, in metres
export function penumbraScale({ theta, depth = 1, width = 1 }) {
  if (!(width > 0)) return 0;
  return (penumbraWidth(depth, theta) / 2) / width;
}

export const searchRadius = (z, scale, size) => Math.min(SEARCH_MOST, Math.max(LEAST / size, Math.max(0, z) * scale));
export const filterRadius = (gap, scale, size, search) => Math.min(search, Math.max(LEAST / size, Math.max(0, gap) * scale));

// a box round a sphere of radius r, `size` texels across: a texel's side (metres if r is)
export const texelsPer = (r, size) => (2 * r * SPARE) / size;

// what a texel is, by class: the length each is drawn at (m), the map's size at each level
export const DENSITY = Object.freeze({ fighter: 12, freighter: 35, corvette: 150, capital: 1600, station: 160000 });
export const MAP_SIZES = Object.freeze({ low: 512, mid: 1024, high: 2048, ultra: 4096 });
export function densityTable(sizes = DENSITY, maps = MAP_SIZES) {
  const out = {};
  for (const [kind, length] of Object.entries(sizes)) {
    out[kind] = {};
    // (a ship's sphere reaches its far ends: half its length, the corners a little past)
    for (const [level, size] of Object.entries(maps)) out[kind][level] = texelsPer(length / 2, size);
  }
  return out;
}

export const PCSS_UNIFORMS = {
  uSlPenumbra: { value: 0 },
};
export function setStar(theta, { depth = 1, width = 1 } = {}) {
  PCSS_UNIFORMS.uSlPenumbra.value = penumbraScale({ theta, depth, width });
  return PCSS_UNIFORMS.uSlPenumbra.value;
}

const KERNEL = /* glsl */ `
#elif defined( SL_PCSS )
	uniform float uSlPenumbra;
	// the taps' turn, interleaved gradient noise read off the shadow map's own grid (SL_NOISE_SUB cells a texel),
	// not the screen's: the pattern rides with the surface and the box, so a moving camera or ship moves it and
	// never redraws it in place (swim, the shimmer a screen-held pattern makes in motion: star-shadow-bench.mjs)
	#define SL_NOISE_SUB ${NOISE_SUB.toFixed(1)}
	float slIgn( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
	vec2 slVogel( int i, int n, float phi ) {
		float r = sqrt( ( float( i ) + 0.5 ) / float( n ) );
		float t = float( i ) * 2.399963229728653 + phi;
		return vec2( cos( t ), sin( t ) ) * r;
	}
	// how far the stored depth stands in front of z (> 0: it blocks)
	float slAhead( float stored, float z ) {
		#ifdef USE_REVERSED_DEPTH_BUFFER
			return stored - z;
		#else
			return z - stored;
		#endif
	}
	// the depth the receiver's own plane has an offset \`o\` away, in the map's own z (either way round)
	float slPlane( vec2 slope, vec2 o ) { return dot( slope, o ); }
	// four texels compared and blended, as a hardware PCF tap
	float slLit( sampler2D m, vec2 size, vec2 uv, float z ) {
		vec2 st = uv * size - 0.5;
		vec2 f = fract( st );
		vec2 b = ( floor( st ) + 0.5 ) / size;
		vec2 t = 1.0 / size;
		float a = step( slAhead( texture2D( m, b ).r, z ), 0.0 );
		float c = step( slAhead( texture2D( m, b + vec2( t.x, 0.0 ) ).r, z ), 0.0 );
		float d = step( slAhead( texture2D( m, b + vec2( 0.0, t.y ) ).r, z ), 0.0 );
		float e = step( slAhead( texture2D( m, b + t ).r, z ), 0.0 );
		return mix( mix( a, c, f.x ), mix( d, e, f.x ), f.y );
	}
	// (a second map read with a comparison, as ./detailShadow.js's deck map is: three's own five-tap PCF;
	// named apart from getShadow because ANGLE D3D11 mangles sampler2DShadow and sampler2D overloads to one HLSL symbol)
	float slDetailShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		if ( shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0 && shadowCoord.z <= 1.0 ) {
			float radius = shadowRadius / shadowMapSize.x;
			float phi = slIgn( floor( shadowCoord.xy * shadowMapSize * SL_NOISE_SUB ) ) * PI2; // (held to the map, not the screen: see slIgn)
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + slVogel( i, 5, phi ) * radius, shadowCoord.z ) );
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		#ifdef USE_REVERSED_DEPTH_BUFFER
			shadowCoord.z -= shadowBias;
			float fromNear = 1.0 - shadowCoord.z;
		#else
			shadowCoord.z += shadowBias;
			float fromNear = shadowCoord.z;
		#endif
		// the receiver's plane in the map (Isidoro's receiver-plane depth bias): each tap compared at the
		// depth the face itself has there, so a wide band on a slanted lit face doesn't shade the face
		vec3 sdx = dFdx( shadowCoord.xyz );
		vec3 sdy = dFdy( shadowCoord.xyz );
		float det = sdx.x * sdy.y - sdx.y * sdy.x;
		vec2 slope = abs( det ) > 1e-12 ? vec2( sdy.y * sdx.z - sdx.y * sdy.z, sdx.x * sdy.z - sdy.x * sdx.z ) / det : vec2( 0.0 );
		slope = clamp( slope, -${SLOPE_MOST.toFixed(1)}, ${SLOPE_MOST.toFixed(1)} );
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		if ( inFrustum && shadowCoord.z <= 1.0 ) {
			float least = ${LEAST.toFixed(2)} / shadowMapSize.x;
			float phi = slIgn( floor( shadowCoord.xy * shadowMapSize * SL_NOISE_SUB ) ) * PI2; // (held to the map, not the screen: see slIgn)
			// 1. the search, over the widest band a blocker between the box's near face and here could cast
			float search = min( ${SEARCH_MOST.toFixed(3)}, max( least, fromNear * uSlPenumbra ) );
			float gaps = 0.0;
			float blockers = 0.0;
			for ( int i = 0; i < SL_PCSS_SEARCH; i ++ ) {
				vec2 o = slVogel( i, SL_PCSS_SEARCH, phi ) * search;
				float ahead = slAhead( texture2D( shadowMap, shadowCoord.xy + o ).r, shadowCoord.z + slPlane( slope, o ) );
				if ( ahead > 0.0 ) { gaps += ahead; blockers += 1.0; }
			}
			if ( blockers < 0.5 ) {
				shadow = 1.0;
			} else {
				// 2. the band from the blockers' mean gap, filtered
				float radius = min( search, max( least, ( gaps / blockers ) * uSlPenumbra ) );
				float sum = 0.0;
				for ( int i = 0; i < SL_PCSS_FILTER; i ++ ) {
					vec2 o = slVogel( i, SL_PCSS_FILTER, phi + 1.0 ) * radius;
					sum += slLit( shadowMap, shadowMapSize, shadowCoord.xy + o, shadowCoord.z + slPlane( slope, o ) );
				}
				shadow = sum / float( SL_PCSS_FILTER );
			}
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#else`;

// (three's basic getShadow: the `#else` straight before it, its comment kept or stripped by the build)
const BASIC_FROM = /#else[^\n]*\n(\s*)float getShadow\( sampler2D shadowMap/;

export function pcssChunk(chunk = THREE.ShaderChunk.shadowmap_pars_fragment) {
  if (typeof chunk !== 'string') return null;
  if (chunk.includes('SL_PCSS')) return chunk;
  if (!BASIC_FROM.test(chunk)) return null;
  return chunk.replace(BASIC_FROM, (all, pad) => `${KERNEL.trimStart()}\n${pad}float getShadow( sampler2D shadowMap`);
}

const PARS = '#include <shadowmap_pars_fragment>';
// the kernel put into a shader three hands a material's compile hook (./finish.js's, the one hook a taught
// material has: teachFinish(material, { pcss }) reads the detail teachPcss leaves); a shader with no shadow
// chunk is left alone
export function pcssPatch(shader, detail) {
  const chunk = pcssChunk();
  if (!chunk || !shader.fragmentShader.includes(PARS)) return false;
  const row = pcssOf(detail);
  shader.fragmentShader = shader.fragmentShader.replace(PARS, chunk);
  shader.defines = { ...shader.defines, SL_PCSS: '', SL_PCSS_SEARCH: row.search, SL_PCSS_FILTER: row.filter };
  shader.uniforms.uSlPenumbra = PCSS_UNIFORMS.uSlPenumbra;
  return true;
}
export const pcssKey = (detail) => (detail ? `|pcss${pcssOf(detail).search}.${pcssOf(detail).filter}` : '');
// a material ./finish.js has taught takes the edge from its next compile; one it has not is left as it is
// (its shadow then three's own filter: no second compile hook on a material, the GLSL sites' budget)
export function teachPcss(material, detail) {
  if (!material?.userData?.spaceLight || material.userData.slPcss || !pcssChunk()) return false;
  material.userData.slPcss = detail;
  material.needsUpdate = true;
  return true;
}
