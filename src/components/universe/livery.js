// A paint job (paint.js) on a ship: its lit materials taught to wear one.
// The ships' models are one texture each, so the paint can't go on a part at
// a time: it reads each texel instead. The ship's plain panels take the
// hull's colour and its markings the trim's (each ship says how its own
// markings stand out: by their colour, like the X-wing's red stripes, or by
// being darker, like the Falcon's plating), keeping their own light and
// shade; the darkest bits (glass, vents, the engines' insides) stay as they
// were. The factory paint leaves the texture alone.
//
// Every material is changed once and the paint is in its uniforms, shared
// by the whole ship, so a new paint is only new numbers: nothing is
// recompiled. Materials that already have their own changes (the cruiser's
// glass dome) keep them; a mesh marked userData.noPaint (its crew) is left
// alone, and so is anything unlit (the engines' glow, the ink).
//
// And the stars' light on its edges: a rim on the edges that face the light
// that isn't the key (lighting.js's fill), so the ship stands off the dark on
// its unlit side. The light is the hull's own (SHIP_PROFILE.light: key 1,
// fill 0.6, rim a half): the hull takes 0.6 of the fill
// (the fill is found in three's light loop by its direction, the rim's, so
// the order the scene adds its lights in doesn't matter; the lights
// themselves are untouched), and the rim is half the fill's colour and half
// the key's complement, warm when the key is cool and cool when it's warm,
// so the outline is a line of light against whatever lights the rest.
// And the key's own light round it from behind (liveryCore.js's BACK): with
// the star beyond the ship, a face's diffuse light from the key leans
// forward at grazing, as a rough plate's does (light scattered on toward the
// eye off an edge): the key's own Lambert on that face, in three's light loop
// with its shadow already in it, times 1 + BACK · (1 − n·v)⁴ · (max(0, −l·v)
// − max(0, l·v)). What the edge gains looking toward the star it loses
// looking from it, so the lobe moves the key's light and makes none, and it
// is the face's own colour (the albedo), in its own shadow, under its own
// occlusion: a face the star doesn't reach takes nothing. It was an emissive
// glow, `0.55 ×` the key on every grazing edge whatever lit it, and from a
// level chase camera most of a fighter is grazing: the ship drew flat white
// with the star behind it (docs/superpowers/evidence/ship-shadow/README.md;
// proofs/Proofs/Shadow.lean's `lean_*`). Bare metal has next to no diffuse,
// so its edge is its Fresnel, as three's specular draws it.
//
// createLivery({ light }) → { apply(root, fit, { clone, only }), set(paint),
//   rim({ colour, dir, key, back }), dispose() }
// light: { key, fill, rim, back }, how the hull takes the light (SHIP_PROFILE.light
//   when none is given; a capital ship's is capitalLight.js's)
// rim: colour (a THREE.Color or linear [r, g, b]: the fill's), dir (the way
//   toward the fill, in the world) and key (the key's colour, optional: the
//   rim is the fill's colour alone without it), each frame; the paint's
//   uniforms are untouched
// complement(key) → [r, g, b]: 1 − the key, at the key's luminance
// fit: { mid, marks: [from, to], dark: [from, to, how much], keep } (linear
//   luminance and saturation): the luminance of a plain panel, where the
//   saturation becomes a marking, where darkness does (and how strongly),
//   and below which the texel is left as it is.
// clone: copy each material before changing it (it's shared with others).
// only: which materials are the hull's, by name (a model that brings its
// cockpit, glass and lights as materials of their own keeps those as they are).
//
// (Its workings are ./liveryCore.js's, shared with liveryNodes.js, the same
// on the node renderer; the GLSL below is this file's alone.)

import * as THREE from 'three';
import { SPATIAL } from '../../lib/three/mipBias';
import { createLiveryWith } from './liveryCore';

export { complement } from './liveryCore';

const DECLARE = `
uniform vec3 paintHull;
uniform vec3 paintTrim;
uniform float paintOn;
uniform vec4 paintFit;
uniform vec4 paintDark;
uniform vec3 uRimColour;
uniform vec3 uRimDir;
uniform float uRimStrength;
uniform float uBackK;
uniform vec3 uBackDir;
uniform float uFillScale;
uniform float uFillGrey;`;

// after the texture's been read into diffuseColor (linear)
const PAINT = `
if (paintOn > 0.0) {
  vec3 bare = diffuseColor.rgb;
  float lum = dot(bare, vec3(0.2126, 0.7152, 0.0722));
  float top = max(bare.r, max(bare.g, bare.b));
  float sat = top > 0.0001 ? 1.0 - min(bare.r, min(bare.g, bare.b)) / top : 0.0;
  float marked = max(smoothstep(paintFit.y, paintFit.z, sat), paintDark.z * (1.0 - smoothstep(paintDark.x, paintDark.y, lum)));
  float shade = clamp(pow(lum / paintFit.x, 0.7), 0.3, 1.5);
  vec3 coat = min(mix(paintHull, paintTrim, marked) * shade, vec3(1.0));
  diffuseColor.rgb = mix(bare, coat, paintOn * smoothstep(paintFit.w * 0.5, paintFit.w, lum));
}`;

// with the emissive: the edges (n·v grazing, cubed) that face the rim's light
const RIM = `
{
  vec3 rimV = normalize((viewMatrix * vec4(uRimDir, 0.0)).xyz);
  vec3 eyeV = normalize(vViewPosition);
  float graze = 1.0 - saturate(dot(normal, eyeV));
  float edge = graze * graze * graze;
  totalEmissiveRadiance += uRimColour * uRimStrength * edge * max(0.0, dot(normal, rimV));
}`;

// the key's light leaning forward at a grazing edge (the header's last part): three's RE_Direct for the
// material's model, then the key's own Lambert on the face times the lobe, added to its direct diffuse. The
// key is found by its direction, uBackDir's (the way toward it), as the fill is found by the rim's
export const BACK_LOBE = `
vec3 liveryBack( const in IncidentLight dl, const in vec3 n, const in vec3 v ) {
  if ( uBackK <= 0.0 || dot( dl.direction, normalize( ( viewMatrix * vec4( uBackDir, 0.0 ) ).xyz ) ) < 0.9999 ) return vec3( 0.0 );
  float g = 1.0 - saturate( dot( n, v ) );
  float lv = dot( dl.direction, v );
  float lobe = uBackK * g * g * g * g * ( saturate( -lv ) - saturate( lv ) );
  return dl.color * saturate( dot( n, dl.direction ) ) * RECIPROCAL_PI * lobe;
}`;
// (each model's own RE_Direct by name: the macro can't call itself)
const DIRECT = { lights_physical_pars_fragment: ['RE_Direct_Physical', 'diffuseContribution'], lights_lambert_pars_fragment: ['RE_Direct_Lambert', 'diffuseColor'], lights_phong_pars_fragment: ['RE_Direct_BlinnPhong', 'diffuseColor'], lights_toon_pars_fragment: ['RE_Direct_Toon', 'diffuseColor'] };
const backDirect = (fn, albedo) => `${BACK_LOBE}
#undef RE_Direct
#define RE_Direct( dl, gp, gn, gv, gc, mat, rl ) { ${fn}( dl, gp, gn, gv, gc, mat, rl ); rl.directDiffuse += liveryBack( dl, gn, gv ) * mat.${albedo}; }`;

// in three's light loop, as each directional light's info is read: the one
// that comes from the rim's way (the fill) is scaled, and greyed by uFillGrey (its colour mixed toward its own
// brightness: 0 keeps it, a capital ship's hull takes most of it out). (A light's direction
// is the way toward it in view space, as uRimDir is made.) It wraps the
// function by a macro rather than rewriting the loop, so a hook that expands
// the loop itself (grounding.js's sun) still finds what it looks for, in
// whichever order the two are taught.
const FILL = `
void liveryDirectional( const in DirectionalLight dl, out IncidentLight il ) {
  getDirectionalLightInfo( dl, il );
  if (dot(dl.direction, normalize((viewMatrix * vec4(uRimDir, 0.0)).xyz)) > 0.9999) il.color = mix(il.color, vec3(dot(il.color, vec3(0.2126, 0.7152, 0.0722))), uFillGrey) * uFillScale;
}
#define getDirectionalLightInfo( dl, il ) liveryDirectional( dl, il )`;

// Its maps sampled at the picture's mip bias (lib/three/mipBias.js's
// spatialBias): drawn under the screen and brought up by FSR1, a texel's
// mip is the screen's again, not one the upscale blurs further. Each chunk
// is three's own with the bias put in its sample; WebGL has no sampler bias.
const SAMPLE = /texture2D\( (map|normalMap|roughnessMap|metalnessMap), (v\w+Uv) \)/g;
export const BIASED = ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'metalnessmap_fragment'];
export const biased = (chunk) => THREE.ShaderChunk[chunk].replace(SAMPLE, 'texture2D( $1, $2, uMipBias )');

// A material taught the paint, on top of whatever it's already taught.
function teach(m, uniforms) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uMipBias: SPATIAL });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${DECLARE}\nuniform float uMipBias;`)
      .replace('#include <map_fragment>', `${biased('map_fragment')}${PAINT}`)
      .replace('#include <normal_fragment_maps>', biased('normal_fragment_maps'))
      .replace('#include <roughnessmap_fragment>', biased('roughnessmap_fragment'))
      .replace('#include <metalnessmap_fragment>', biased('metalnessmap_fragment'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${RIM}`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${FILL}`);
    for (const [chunk, [fn, albedo]] of Object.entries(DIRECT)) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>${backDirect(fn, albedo)}`);
  };
  // (its own changes still tell its programs apart)
  m.customProgramCacheKey = function () {
    return `${key.call(this)}|paint|bias|lobe`;
  };
  m.needsUpdate = true;
  m.userData.painted = true;
  return m;
}

export const createLivery = (o) => createLiveryWith(teach, o);
