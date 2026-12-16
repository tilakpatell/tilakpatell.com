// A very large sphere's lit material in layers: the body's own colour map as the macro layer (its bands,
// its regions, whatever it already is), and over it a tiling detail set (colour, normal, ambient-roughness-
// metal) laid in the sphere's own space at a size in world units, so a panel is the same size at the pole as
// at the equator and holds as the camera closes. It has no pattern of its own: what it lays is the detail set
// it is handed (by default the hull kit's plating, lib/three/hull/materials.js's sets).
//
// Each detail map is read on three planes (triplanar, blended by the surface's own normal), and on Ultra a
// second octave eight times finer comes in as the camera nears. Each octave fades out where one repeat of it is
// under a few dozen pixels on the screen (its UV's screen derivative), so nothing glitters from far off and the
// macro map alone is what a distant sphere shows. It is a MeshStandardMaterial underneath: lit by the scene's
// lights and environment, casting and taking shadows as any lit mesh does.
//
//   SPHERE_DETAIL: { [level]: { octaves, color, normal, arm, samples } } what each level reads; samples is the
//       texture reads a pixel of it costs over the macro map (Low none: the macro map alone)
//   new SphereDetailMaterial({ map, detail: { color, normal, arm }, radius, panel, level, strength, ...standard })
//       map: the body's colour map; detail: the tiling set (any may be missing); radius: the sphere's radius in
//       its geometry's units; panel: one repeat of the detail set in those units; level: 'low' … 'ultra';
//       strength: 0 … 1, how far the detail moves the macro colour (its roughness always whole); bend: how hard
//       its normals bend the light (1 as the set was made)
//   sphereDetailCost(level) → texture reads a pixel over the macro map

import * as THREE from 'three';

export const SPHERE_DETAIL = Object.freeze({
  low: Object.freeze({ octaves: 0, color: false, normal: false, arm: false }),
  mid: Object.freeze({ octaves: 1, color: true, normal: true, arm: false }),
  high: Object.freeze({ octaves: 1, color: true, normal: true, arm: true }),
  ultra: Object.freeze({ octaves: 2, color: true, normal: true, arm: true }),
});
const FINER = 8; // (the second octave's repeats a first's)

export function sphereDetailCost(level) {
  const row = SPHERE_DETAIL[level] ?? SPHERE_DETAIL.high;
  return row.octaves * 3 * [row.color, row.normal, row.arm].filter(Boolean).length;
}

// (the sphere's own axes in the view's space, passed down: a fragment shader has no normalMatrix of its own)
const VERT_HEAD = `
varying vec3 vSphereAt;
varying vec3 vSphereNormal;
varying vec3 vSphereAxisX;
varying vec3 vSphereAxisY;
varying vec3 vSphereAxisZ;
`;
const VERT_BODY = `
  vSphereAt = position;
  vSphereNormal = normal;
  vSphereAxisX = normalMatrix * vec3( 1.0, 0.0, 0.0 );
  vSphereAxisY = normalMatrix * vec3( 0.0, 1.0, 0.0 );
  vSphereAxisZ = normalMatrix * vec3( 0.0, 0.0, 1.0 );
`;

// (the fragment's helpers: a triplanar read of a map, and how much of an octave a pixel can hold)
const fragHead = (row) => `
varying vec3 vSphereAt;
varying vec3 vSphereNormal;
varying vec3 vSphereAxisX;
varying vec3 vSphereAxisY;
varying vec3 vSphereAxisZ;
uniform float uSpherePanel;
uniform float uSphereStrength;
uniform float uSphereBend;
${row.color ? 'uniform sampler2D uDetailColor; uniform float uDetailMean;' : ''}
${row.normal ? 'uniform sampler2D uDetailNormal;' : ''}
${row.arm ? 'uniform sampler2D uDetailArm;' : ''}
vec3 sphereWeights() {
  vec3 w = pow( abs( normalize( vSphereNormal ) ), vec3( 4.0 ) );
  return w / ( w.x + w.y + w.z );
}
vec4 sphereTri( sampler2D t, vec3 p, vec3 w ) {
  return texture2D( t, p.zy ) * w.x + texture2D( t, p.xz ) * w.y + texture2D( t, p.xy ) * w.z;
}
// (1 where a repeat of this octave spans enough pixels to read, 0 where it would glitter)
float sphereHold( vec3 p ) {
  float px = max( length( dFdx( p ) ), length( dFdy( p ) ) );
  return 1.0 - smoothstep( 0.03, 0.12, px );
}
`;

const octaves = (row) => Array.from({ length: row.octaves }, (_, i) => ({ k: i === 0 ? '1.0' : `${FINER.toFixed(1)}`, n: i }));

const colorBody = (row) => `
  {
    vec3 w = sphereWeights();
    ${octaves(row)
      .map(
        ({ k, n }) => `
    vec3 p${n} = vSphereAt / uSpherePanel * ${k};
    float h${n} = sphereHold( p${n} );
    float l${n} = dot( sphereTri( uDetailColor, p${n}, w ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
    diffuseColor.rgb *= mix( 1.0, l${n} / uDetailMean, h${n} * uSphereStrength );`,
      )
      .join('')}
  }
`;

const armBody = (row) => `
  {
    vec3 w = sphereWeights();
    vec3 p0 = vSphereAt / uSpherePanel;
    float h0 = sphereHold( p0 );
    vec3 arm = sphereTri( uDetailArm, p0, w ).rgb;
    roughnessFactor = mix( roughnessFactor, roughnessFactor * arm.g * 2.0, h0 );
    metalnessFactor = mix( metalnessFactor, arm.b, h0 * 0.5 );
    ${row.octaves > 1 ? `vec3 p1 = p0 * ${FINER.toFixed(1)}; roughnessFactor = mix( roughnessFactor, roughnessFactor * sphereTri( uDetailArm, p1, w ).g * 2.0, sphereHold( p1 ) * 0.5 );` : ''}
    roughnessFactor = clamp( roughnessFactor, 0.04, 1.0 );
  }
`;

// the detail normals on each plane put into the sphere's own space (whiteout-style), then into the view's
const normalBody = (row) => `
  {
    vec3 w = sphereWeights();
    vec3 N = normalize( vSphereNormal );
    vec3 bend = vec3( 0.0 );
    ${octaves(row)
      .map(
        ({ k, n }) => `
    vec3 q${n} = vSphereAt / uSpherePanel * ${k};
    float g${n} = sphereHold( q${n} );
    vec2 tx${n} = texture2D( uDetailNormal, q${n}.zy ).xy * 2.0 - 1.0;
    vec2 ty${n} = texture2D( uDetailNormal, q${n}.xz ).xy * 2.0 - 1.0;
    vec2 tz${n} = texture2D( uDetailNormal, q${n}.xy ).xy * 2.0 - 1.0;
    bend += g${n} * ( w.x * vec3( 0.0, tx${n}.y, tx${n}.x ) + w.y * vec3( ty${n}.x, 0.0, ty${n}.y ) + w.z * vec3( tz${n}.x, tz${n}.y, 0.0 ) );`,
      )
      .join('')}
    vec3 bent = normalize( N + bend * uSphereBend );
    mat3 toView = mat3( vSphereAxisX, vSphereAxisY, vSphereAxisZ );
    normal = normalize( normal + ( normalize( toView * bent ) - normalize( toView * N ) ) );
  }
`;

const mean = (texture) => texture?.userData?.mean ?? 0.5;

export class SphereDetailMaterial extends THREE.MeshStandardMaterial {
  constructor(params = {}) {
    const { detail = {}, radius = 1, panel = 0.01, level = 'high', strength = 0.6, bend = 1, ...rest } = params;
    super(rest);
    this.level = SPHERE_DETAIL[level] ? level : 'high';
    this.detail = { color: detail.color ?? null, normal: detail.normal ?? null, arm: detail.arm ?? null };
    this.radius = radius;
    this.uniformsDetail = {
      uSpherePanel: { value: panel },
      uSphereStrength: { value: strength },
      uSphereBend: { value: bend },
      uDetailColor: { value: this.detail.color },
      uDetailNormal: { value: this.detail.normal },
      uDetailArm: { value: this.detail.arm },
      uDetailMean: { value: mean(this.detail.color) },
    };
  }
  // what this material reads, its level's row narrowed to the maps it was handed
  get row() {
    const r = SPHERE_DETAIL[this.level];
    return { octaves: r.octaves, color: r.color && Boolean(this.detail.color), normal: r.normal && Boolean(this.detail.normal), arm: r.arm && Boolean(this.detail.arm) };
  }
  // panel and strength can be moved without a recompile
  set panel(v) {
    this.uniformsDetail.uSpherePanel.value = v;
  }
  get panel() {
    return this.uniformsDetail.uSpherePanel.value;
  }
  onBeforeCompile(shader) {
    const row = this.row;
    if (!row.octaves || !(row.color || row.normal || row.arm)) return; // (Low: the macro map alone)
    Object.assign(shader.uniforms, this.uniformsDetail);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_BODY}`);
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>${fragHead(row)}`);
    if (row.color) f = f.replace('#include <map_fragment>', `#include <map_fragment>${colorBody(row)}`);
    if (row.arm) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${armBody(row)}`);
    if (row.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${normalBody(row)}`);
    shader.fragmentShader = f;
  }
  customProgramCacheKey() {
    const r = this.row;
    return `sphere-detail-${r.octaves}-${+r.color}${+r.normal}${+r.arm}`;
  }
  copy(source) {
    super.copy(source);
    this.level = source.level ?? 'high';
    this.detail = { ...(source.detail ?? {}) };
    this.radius = source.radius ?? 1;
    this.uniformsDetail = Object.fromEntries(Object.entries(source.uniformsDetail ?? {}).map(([k, u]) => [k, { value: u.value }]));
    return this;
  }
}
