// An engine's glow and its light, drawn on the ship's own model: the shader
// every ship's engines share (engineBank.js puts it on a ship). The owner,
// 2026-12-15: “it should have proper lighting in the exhaust directly mapped
// to the model area, not just a round light”. No card, disc, sprite or cone:
// the light is worked out on the model's own faces, in the ship's own frame.
//
// Two things, taught to a lit material (three's standard one) on top of
// whatever else it has been taught (the livery, the house look, the finish):
//
//   The glow. A face inside a nozzle (its place in the bell, nozzleFaces.js's
//   rho and down, worked out a pixel at a time) that looks at the nozzle's
//   axis or out of its mouth gives off the engine's light: hottest at the
//   throat's middle, falling across the throat to its rim, falling again up
//   the bell's wall to a dark lip. HDR: the throat is over the film's white
//   and blooms, tightly; the wall and the lip are under it. Its colour is the
//   drive's at the rim, taken toward white at the throat. The wall near the
//   throat also takes a dull heat (the metal's own, a blackbody's), which
//   stays a while after the engine is shut down.
//
//   The light. Each nozzle is a light of its own, in the middle of its mouth:
//   the hull's faces take it through the material's own response (three's
//   RE_Direct: its colour, roughness and metal), falling off as a disc's
//   does (1 / (d² + r²)), windowed to nothing at its reach, strongest down
//   the nozzle's axis and still there abeam (the haze at the mouth lights
//   the stern plates round it). A face inside the nozzle takes none: its
//   light is the glow.
//
// Everything is in the bank's frame (the model's own: for the Imperial hulls
// the file's metres), carried to each pixel as a position and a turn, so a
// copy, an instance or a ship a million units from the map's middle is lit
// alike and no matrix is sent a frame.
//
// MOST: the most nozzles a ship may have
// GLOW: { core, wall, facing, white, heat }: the glow's shape (the throat's falloff across it, the
//   wall's up the bell, the wall's share of the throat's radiance, from what share of the depth a face is the
//   throat's, how squarely a face must look into the bell, how white the throat's middle is,
//   the hot metal's share)
// glowAt(rho, deep, { throat, lip }) → the glow's radiance at a place in the bell (the GLSL's sum, as numbers)
// lightAt({ d, r, reach, along }) → the light's share at a distance d from the mouth's middle (r the
//   mouth's radius, `along` the cosine between the nozzle's axis and the way to the point)
// bankShader({ vertexShader, fragmentShader }) → both with the glow and the light put in (pure strings)
// teachNozzles(material, uniforms, n) → whether it was taught (once each)
// BANK_TIME: the one clock every bank's flicker reads

export const MOST = 32;
export const GLOW = Object.freeze({ core: 5, wall: 1.6, side: 0.18, plate: 0.85, facing: 0.25, white: 0.15, heat: 0.05, bars: 0.4 }); // (white: only a hint of white at the throat's very middle: a hot light keeps its hue, the owner’s graphics standard; bars: how much of a grille's own picture its light keeps, nozzleGlow's slots)
export const BANK_TIME = { value: 0 };

const sat = (v) => Math.max(0, Math.min(1, v));

// The throat is the bell's far end (from `plate` of its depth down): white-hot at its very middle, falling fast
// across it to the drive's own colour, and never under the wall's share at its rim. The wall is lit by the whole
// throat, `side` of its radiance whatever its radius, falling up the bell to the lip. Which a face is goes by
// where it is, not by its normal: a ribbed liner's normals swing, and by them it took the throat's light and the
// wall's in turn, in rings.
export function glowAt(rho, deep, { throat, lip }) {
  const core = Math.exp(-GLOW.core * rho * rho);
  const wall = sat(deep) ** GLOW.wall;
  const t = sat((sat(deep) - GLOW.plate) / (1 - GLOW.plate));
  const plate = t * t * (3 - 2 * t);
  const across = GLOW.side + (1 - GLOW.side) * core * plate;
  return throat * across * wall + lip * (1 - wall) * sat(1.2 - rho * 0.2);
}

// (a disc's light, windowed: three's own window for a punctual light, so it is nought at its reach)
export function lightAt({ d, r, reach, along }) {
  const w = sat(1 - (d / reach) ** 4);
  const lobe = 0.4 + 0.6 * sat(along);
  return ((r * r) / (d * d + 0.25 * r * r)) * w * w * lobe;
}

const VERT_PARS = /* glsl */ `
uniform mat4 uBankFromModel;
uniform mat3 uBankToModel;
varying vec3 vBankPos;
varying vec3 vBankNormal;
varying mat3 vBankToView;
`;
const VERT = /* glsl */ `
{
  // (BANK_PARTS: a part the model itself draws many of, each instance somewhere on the ship; without it an
  // instance is a whole ship, and the bank's frame goes with it)
  vec4 bankAt = vec4(transformed, 1.0);
  vec3 bankN = objectNormal;
  mat4 bankMv = modelViewMatrix;
  #ifdef USE_INSTANCING
    #ifdef BANK_PARTS
      bankAt = instanceMatrix * bankAt;
      bankN = mat3(instanceMatrix) * bankN;
    #else
      bankMv = bankMv * instanceMatrix;
    #endif
  #endif
  vBankPos = (uBankFromModel * bankAt).xyz;
  vBankNormal = normalize(mat3(uBankFromModel) * bankN);
  vBankToView = mat3(bankMv) * uBankToModel;
}
`;
const FRAG_PARS = /* glsl */ `
uniform vec4 uBankAt[BANK_N];   // the mouth's middle, and its radius
uniform vec4 uBankAft[BANK_N];  // the way its exhaust leaves, and how deep its throat is (radii)
uniform vec4 uBankSide[BANK_N]; // a slot: the way it runs, and its half-length (0: a round nozzle)
uniform vec3 uBankColour;       // the drive's colour at the rim, as light
uniform vec4 uBankGlow;         // the throat's radiance now, the lip's, the hot metal's, the flicker's depth
uniform vec4 uBankLight;        // the light's strength now, its reach (radii), the flicker's rate, 0
uniform float uBankDim[BANK_N]; // what is left of each nozzle, 0…1 (engineBank.js's dim): under a half it stutters, at 0 it is dark
uniform float uBankTime;
uniform float uBankLayer;       // 1 on the model's own engine layer: every face of it is the nozzle's inside, whichever way its normal was left
varying vec3 vBankPos;
varying vec3 vBankNormal;
varying mat3 vBankToView;
float bankHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453123); }
float bankNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(bankHash(i), bankHash(i + 1.0), u) * 2.0 - 1.0;
}
// (turbulence, as lib/flight/exhaustSpec.js's flicker: octaves that share no period)
float bankFlicker(float seed) {
  float t = uBankTime * uBankLight.z + seed * 17.13;
  float base = 1.0 + uBankGlow.w * clamp(0.55 * bankNoise(t) + 0.3 * bankNoise(t * 1.41421) + 0.15 * bankNoise(t * 3.14159), -1.0, 1.0);
  // a damaged nozzle (uBankDim): as bright as what is left of it, and under a half it stutters, catching and
  // dropping out a few times a second, the more often the worse it is
  float left = uBankDim[int(seed)];
  float stutter = 1.0 - smoothstep(0.0, 0.5, left);
  float miss = smoothstep(0.1, 0.4, bankNoise(uBankTime * (6.0 + 9.0 * stutter) + seed * 3.7) + 0.6 - stutter);
  return base * left * mix(1.0, 0.15 + 0.85 * miss, stutter);
}
`;
// (after the material's own emissive: the glow of every nozzle this face is inside)
const FRAG_GLOW = /* glsl */ `
float bankInside = 0.0;
// (the model's own engine layer: its flat emissive, left on the material as exported, gives way here to the glow,
// which keeps the picture the file painted on it: a grille's bars, a turbine's vanes)
vec3 bankPicture = vec3(1.0);
#ifdef USE_EMISSIVEMAP
  bankPicture = mix(vec3(1.0), emissiveColor.rgb, uBankLayer);
#endif
totalEmissiveRadiance *= 1.0 - uBankLayer;
{
  #ifdef FLAT_SHADED
    vec3 bankN = normalize(cross(dFdx(vBankPos), dFdy(vBankPos)));
  #else
    vec3 bankN = normalize(vBankNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  #endif
  for (int i = 0; i < BANK_N; i++) {
    vec3 d = vBankPos - uBankAt[i].xyz;
    vec3 aft = uBankAft[i].xyz;
    float r = uBankAt[i].w;
    float depth = uBankAft[i].w;
    float along = dot(d, aft);
    vec3 across = d - along * aft;
    float wide = uBankSide[i].w;
    if (wide > 0.0) {
      float u = dot(across, uBankSide[i].xyz);
      if (abs(u) > wide * ${(1.02).toFixed(2)}) continue;
      across -= u * uBankSide[i].xyz; // (a slot's radius is across it alone)
      // (a slot is a grille: its light is the file's own strip, not the frame in front of it, which the strip lights)
      if (uBankLayer < 0.5) continue;
    }
    float rho = length(across) / r;
    float down = -along / r;
    if (rho > ${(1.06).toFixed(2)} || down < ${(-0.12).toFixed(2)} || down > depth + ${(0.25).toFixed(2)}) continue;
    // an inner face: it looks at the axis, or out of the mouth
    float facing = max(dot(bankN, aft), -dot(bankN, across / max(rho * r, 1e-6)));
    float inner = max(uBankLayer, smoothstep(0.0, ${GLOW.facing.toFixed(2)}, facing));
    // (well inside the mouth and down the bell, a face is the nozzle's inside whichever way it looks: a lighter cut
    // of a model closes its can with a few flat faces, and by their normals most of them stayed dark)
    inner = max(inner, step(rho, 0.92) * step(0.05, down));
    if (inner <= 0.0) continue;
    bankInside = max(bankInside, inner);
    float deep = clamp(down / max(depth, 1e-3), 0.0, 1.0);
    float core = exp(-${GLOW.core.toFixed(2)} * rho * rho);
    float wall = pow(deep, ${GLOW.wall.toFixed(2)});
    float flick = bankFlicker(float(i));
    // (the gas in the throat is never quite even: a slow, fine mottle across it, a few per cent)
    float mottle = 1.0 + 0.04 * bankNoise(uBankTime * 2.3 + float(i) * 5.0 + rho * 2.0);
    // (the throat, the bell's far end: white-hot at its very middle, falling fast to the drive's colour, never under
    // the wall's share; the wall lit by the whole throat. By where the face is, not its normal: a ribbed liner's
    // normals swing, and by them it glowed in rings)
    float spread = ${GLOW.side.toFixed(2)} + ${(1 - GLOW.side).toFixed(2)} * core * smoothstep(${GLOW.plate.toFixed(2)}, 1.0, deep);
    vec3 hot = mix(uBankColour, vec3(1.0), ${GLOW.white.toFixed(2)} * core * core * smoothstep(${GLOW.plate.toFixed(2)}, 1.0, deep));
    float lip = uBankGlow.y * (1.0 - wall) * clamp(1.2 - rho * 0.2, 0.0, 1.0);
    // (a slot is a grille: the light fills behind its bars and shows between and through them, one bar of light along
    // the strip, the file's own bars still drawn over it. Multiplied by the file's picture outright, each bar cut the
    // light to black and the Falcon's grille read as thirteen separate rectangles, the owner's RTX 5090, 2026-12-16)
    vec3 picture = wide > 0.0 ? mix(vec3(1.0), bankPicture, ${GLOW.bars.toFixed(2)}) : bankPicture;
    totalEmissiveRadiance += inner * flick * picture * (hot * uBankGlow.x * spread * wall * mottle + uBankColour * lip);
    if (wide > 0.0) break; // (slots lie end to end: a face is one's)
    // the metal's own heat up the wall from the throat: a dull orange (a blackbody near 1,100 K)
    totalEmissiveRadiance += inner * vec3(1.0, 0.31, 0.06) * uBankGlow.z * wall * (1.0 - core * 0.6);
  }
}
`;
// (with the scene's lights, just after them: each nozzle's on this face, through the material's own response.
// Before lights_fragment_maps, not after lights_fragment_begin: the space light's finish writes that chunk out whole)
const FRAG_LIGHT = /* glsl */ `
if (uBankLight.x > 0.0 && bankInside < 0.5) {
  IncidentLight bankLight;
  for (int i = 0; i < BANK_N; i++) {
    vec3 to = uBankAt[i].xyz - vBankPos;
    float r = uBankSide[i].w > 0.0 ? sqrt(uBankAt[i].w * uBankSide[i].w) : uBankAt[i].w; // (a slot's section lights as a disc of its own area)
    float reach = uBankLight.y * r;
    float d2 = dot(to, to);
    if (d2 > reach * reach) continue;
    float d = sqrt(d2);
    float w = clamp(1.0 - pow(d / reach, 4.0), 0.0, 1.0);
    float lobe = 0.4 + 0.6 * clamp(-dot(to, uBankAft[i].xyz) / max(d, 1e-6), 0.0, 1.0);
    bankLight.color = uBankColour * (uBankLight.x * bankFlicker(float(i)) * lobe * w * w * r * r / (d2 + 0.25 * r * r));
    bankLight.direction = normalize(vBankToView * to);
    bankLight.visible = true;
    RE_Direct(bankLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
`;

// (`n`, `parts`: written into the shader itself, not left as the material's defines: MeshStandardMaterial's copy
// puts its defines back as they were made, and a copy's shader then had no count)
export function bankShader({ vertexShader, fragmentShader }, { n = 1, parts = false } = {}) {
  const head = `#define BANK_N ${Math.max(1, Math.min(MOST, Math.round(n)))}\n${parts ? '#define BANK_PARTS\n' : ''}`;
  const vs = vertexShader.replace('#include <common>', `#include <common>\n${head}${VERT_PARS}`).replace('#include <project_vertex>', `#include <project_vertex>\n${VERT}`);
  const fs = fragmentShader
    .replace('#include <common>', `#include <common>\n${head}${FRAG_PARS}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_GLOW}`)
    .replace('#include <lights_fragment_maps>', `${FRAG_LIGHT}\n#include <lights_fragment_maps>`);
  return { vertexShader: vs, fragmentShader: fs, swapped: vs !== vertexShader && fs !== fragmentShader && fs.includes('bankInside < 0.5') && fs.includes('float bankInside') };
}

const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.isShaderMaterial);

// `uniforms`: the bank's own (uBankAt, uBankAft, uBankColour, uBankGlow, uBankLight), shared by every material
// of one ship; `frame`: { uBankFromModel, uBankToModel }, this material's meshes' place in the bank
export function teachNozzles(material, uniforms, n, frame, { parts = false } = {}) {
  if (!LIT(material) || material.userData.engineBank) return false;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  const keyOwn = Object.hasOwn(material, 'customProgramCacheKey');
  const beforeOwn = Object.hasOwn(material, 'onBeforeCompile');
  const count = Math.max(1, Math.min(MOST, n));
  const taught = { uniforms, frame, count, parts, before: beforeOwn ? before : null, key: keyOwn ? key : null };
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    // (read off the material as it is drawn, not kept from the teaching: a copy has its own bank's, engineBank.js's
    // copy. A copy another teacher made, the livery's, carries this hook and not the mark: it is lit as the
    // material it was copied from, and if it is then taught again the shader is written once, the later uniforms kept)
    const mine = this.userData.engineBank ?? taught;
    Object.assign(sh.uniforms, mine.uniforms, mine.frame, { uBankTime: BANK_TIME, uBankLayer: { value: this.userData.engineLayer ? 1 : 0 } });
    if (sh.fragmentShader.includes('uniform vec4 uBankGlow;')) return;
    const out = bankShader(sh, { n: mine.count, parts: mine.parts });
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}|bank${count}${parts ? 'p' : ''}`;
  };
  // (not enumerable: Material.copy carries userData through JSON, and a copy isn't taught)
  Object.defineProperty(material.userData, 'engineBank', { value: taught, enumerable: false, configurable: true });
  material.needsUpdate = true;
  return true;
}

export const taughtNozzles = (material) => material?.userData?.engineBank ?? null;
