// The marches a Houdini brick is drawn with, by its family (houdiniShape.js's
// switch picks the bricks, this file how each is marched). Every family today
// takes brick.js's march; a family with a march of its own (a remnant's
// shell, a globule) adds a module beside brick.js and one row here.
//
// A march is { at, near, haze, glsl, steps }: `glsl` defines three functions,
// under the names `at`, `near` and `haze`, with these signatures, and nothing
// else that another march defines:
//   bool <near>(highp sampler3D shape, vec3 q)
//     whether anything is near enough at q (the brick's box, -1 to 1) to march finely for;
//   vec3 <haze>(highp sampler3D shape, vec3 star, vec4 tune, vec3 q, vec3 c0, vec3 c1, vec3 c2)
//     the light a unit of path gives off at q where nothing is near: the broad,
//     smooth glow round the form (the coarse steps take it once each);
//   void <at>(highp sampler3D shape, highp sampler3D tiles, highp sampler3D index, vec4 sparse, highp sampler3D rest,
//             vec3 star, vec4 tune, vec3 q, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out float dust, out vec3 glow)
//     the dust's opacity a radius at q and the light given off there; `tiles`,
//     `index` and `sparse` the brick's sparse fine tier where it has one
//     (houdiniShape.js's uShapeSparse: size, tile, store, and 1 when it is there),
//     `rest` how far the solve carried the gas (a 1-texel cube where the bake has none); `star`
//     toward the light (the brick's axes), `tune` the bake's look (meta.json's
//     `tune`, or the march's own), whose w is the brick's fill: its half width
//     against the cloud's radius, inverted.
// `steps` is the pieces a march step is cut into inside a brick, by level.
//
// Up to SHAPE_MOST bricks are drawn at once, each in its own texture; a
// cloud's brick is its instance's `aBrick` (index.js), and the shader picks
// the brick's texture and march by that number (nebShapeAt and the rest
// below, compiled only for the bricks the page asked for).
import { BRICK, BRICK_STEPS } from './brick.js';

export const BRICK_MARCH = Object.freeze({ at: 'nebBrickAt', near: 'nebBrickNear', haze: 'nebBrickHaze', glsl: BRICK, steps: BRICK_STEPS });

export const SHAPE_MARCHES = Object.freeze({ pillars: BRICK_MARCH, walls: BRICK_MARCH, shells: BRICK_MARCH, globules: BRICK_MARCH });

export const SHAPE_MOST = 4;

// How much of a cloud's own gas is left inside a brick's box (shaders.js):
// enough for its colour, too little for its wisps to lie over the columns.
export const SHAPE_OWN = 0.35;

// The shader's side: every march once, and for each brick k its uniforms and
// its branch, behind NEB_SHAPE_AT<k> (houdiniShape.js's shapeDefines names the
// march's functions there). With no brick, NEB_SHAPE is not defined and none
// of this is compiled.
export function shapeGlsl(marches = SHAPE_MARCHES, most = SHAPE_MOST) {
  const glsl = [...new Set(Object.values(marches).map((m) => m.glsl))].join('\n');
  const each = (body) => Array.from({ length: most }, (_, k) => `#ifdef NEB_SHAPE_AT${k}\n${body(k)}\n#endif`).join('\n');
  return /* glsl */ `
#ifdef NEB_SHAPE
const float NEB_SHAPE_OWN = ${SHAPE_OWN.toFixed(2)};
${glsl}
${each((k) => `uniform highp sampler3D uShape${k};\nuniform highp sampler3D uShapeTiles${k};\nuniform highp sampler3D uShapeIndex${k};\nuniform vec4 uShapeSparse${k};\nuniform highp sampler3D uShapeRest${k};\nuniform float uShapeReady${k};\nuniform vec3 uShapeStar${k};\nuniform vec4 uShapeTune${k};`)}
bool nebShapeReady(int b) {
${each((k) => `  if (b == ${k}) return uShapeReady${k} > .5;`)}
  return false;
}
float nebShapeFill(int b) {
${each((k) => `  if (b == ${k}) return uShapeTune${k}.w;`)}
  return 1.;
}
bool nebShapeNear(int b, vec3 q) {
${each((k) => `  if (b == ${k}) return NEB_SHAPE_NEAR${k}(uShape${k}, q);`)}
  return false;
}
vec3 nebShapeHaze(int b, vec3 q, vec3 c0, vec3 c1, vec3 c2) {
${each((k) => `  if (b == ${k}) return NEB_SHAPE_HAZE${k}(uShape${k}, uShapeStar${k}, uShapeTune${k}, q, c0, c1, c2);`)}
  return vec3(0.);
}
void nebShapeAt(int b, vec3 q, vec3 seed, vec3 c0, vec3 c1, vec3 c2, out float dust, out vec3 glow) {
  dust = 0.;
  glow = vec3(0.);
${each((k) => `  if (b == ${k}) { NEB_SHAPE_AT${k}(uShape${k}, uShapeTiles${k}, uShapeIndex${k}, uShapeSparse${k}, uShapeRest${k}, uShapeStar${k}, uShapeTune${k}, q, seed, c0, c1, c2, dust, glow); return; }`)}
}
#endif
`;
}

export const SHAPE_GLSL = shapeGlsl();
