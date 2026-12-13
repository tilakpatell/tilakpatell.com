// Glass with rooms behind it. A curtain wall painted as a picture of panes is
// flat from every side: the same blue squares whether you stand at its foot
// or swing past its corner. Here each pane looks into a room instead, found
// by a ray from the eye through the pane into a box behind it (interior
// mapping, Joost van Dongen's, 2008: the way the big open cities fill their
// towers), so the rooms keep their depth as you move: a back wall, a ceiling
// with its lights on or off, a floor, the side walls, a row of desks, and
// blinds just behind the glass at whatever height someone left them. Over
// that the glass reflects the sky as the material always did (fresnel: the
// rooms fade to sky at a glancing look), each pane tilted a hair off true so
// the reflection breaks at its frame the way real panes do. The frames are
// drawn in: mullions between the panes, a transom at each storey and an
// opaque spandrel where the floor slab runs behind the glass.
//
// Walls only: the glass knows its storeys from the world's height and its
// panes from the material's u, in metres along the wall (the compound's
// prismWalls and meterBox both lay it so). A face that looks up or down is
// plain dark glass.
//
//   roomGlass(material, opts) → material   (the hooks, chained after any it has)
//   roomGlassShader({ vertexShader, fragmentShader }, opts) → { vertexShader, fragmentShader, swapped }
//     (pure: three's physical or standard shader in, the same with the rooms
//     in, and which hooks found their place)
//   glassOptions(opts) → the numbers, each to its range   (pure)
//
// opts (metres, and shares 0 to 1): pane (a pane's width), floor (a storey),
// spandrel (the slab's band at the top of a storey; 0 for none), base (the
// height a storey starts from), depth (how deep a room is), room (panes to a
// room), lit (the share of rooms with their lights on), day (the daylight in
// a room, as radiance), lamp (a lit room's), frame (half a mullion's width),
// tilt (a pane's lean off true), coat (how much of the sky the glass mirrors
// square on: plain glass is 0.04, a curtain wall's coated glass more, and it
// is what makes a far wall read as glass and not a grid of grey rooms), seed.

export const GLASS = Object.freeze({
  pane: 1.6,
  floor: 3.6,
  spandrel: 0.7,
  base: 0,
  depth: 7,
  room: 3,
  lit: 0.3,
  day: 0.2,
  lamp: 0.5,
  frame: 0.04,
  tilt: 0.014,
  coat: 0.1,
  seed: 1,
});

// [least, most] for each number
const RANGE = {
  pane: [0.4, 12],
  floor: [1.5, 12],
  spandrel: [0, 3],
  base: [-1000, 1000],
  depth: [1, 40],
  room: [1, 12],
  lit: [0, 1],
  day: [0, 2],
  lamp: [0, 2],
  frame: [0, 0.3],
  tilt: [0, 0.1],
  coat: [0.02, 0.6],
  seed: [0, 1000],
};

export function glassOptions(opts = {}) {
  const out = {};
  for (const key of Object.keys(GLASS)) {
    const v = Number(opts[key] ?? GLASS[key]);
    const [lo, hi] = RANGE[key];
    out[key] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : GLASS[key];
  }
  out.room = Math.round(out.room);
  // (a spandrel takes at most half the storey: the room is the rest)
  out.spandrel = Math.min(out.spandrel, out.floor / 2);
  return out;
}

// (the glass's metalness: three's mirror is its colour at that, and its
// diffuse what's left, so nearly whole leaves the coat and next to no paint)
const COAT_METAL = 0.94;

const f = (n) => {
  const s = Number(n).toFixed(4);
  return s.includes('.') ? s : `${s}.0`;
};

export function roomGlassShader({ vertexShader, fragmentShader }, opts = {}) {
  const o = glassOptions(opts);
  const swapped = { varyings: false, normal: false, position: false, uv: false, rooms: false, tilt: false, light: false };
  const put = (src, anchor, code, key, before = false) => {
    if (!src.includes(anchor)) return src;
    swapped[key] = true;
    return src.replace(anchor, before ? `${code}\n${anchor}` : `${anchor}\n${code}`);
  };

  let vs = vertexShader;
  vs = put(vs, '#include <common>', 'varying vec3 vRgPos;\nvarying vec3 vRgN;\nvarying float vRgU;', 'varyings');
  vs = put(vs, '#include <uv_vertex>', 'vRgU = uv.x;', 'uv');
  vs = put(
    vs,
    '#include <defaultnormal_vertex>',
    `{
      vec3 rn = objectNormal;
      #ifdef USE_INSTANCING
        rn = mat3(instanceMatrix) * rn;
      #endif
      vRgN = normalize(mat3(modelMatrix) * rn);
    }`,
    'normal',
  );
  vs = put(
    vs,
    '#include <worldpos_vertex>',
    `{
      vec4 rp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        rp = instanceMatrix * rp;
      #endif
      vRgPos = (modelMatrix * rp).xyz;
    }`,
    'position',
  );

  const RW = o.pane * o.room;
  const CH = o.floor - o.spandrel;
  // the desks: a row of them across the room, tops at 0.75 m, from a third of
  // the way in to over half (in metres from the glass)
  const D0 = Math.min(o.depth * 0.3, 2.4);
  const D1 = Math.min(o.depth * 0.6, D0 + 1.8);
  const pars = `varying vec3 vRgPos;
varying vec3 vRgN;
varying float vRgU;
vec3 rgLight;
float rgHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}`;
  let fs = put(fragmentShader, '#include <common>', pars, 'varyings');

  // the rooms, after the material's colour, roughness and metalness are
  // known: the glass itself takes almost no light (what it shows is the room
  // and the sky), a frame takes it as brushed aluminium
  const rooms = `vec3 rgTilt = vec3(0.0);
rgLight = vec3(0.0);
// the glass: next to no diffuse light, and a coating that mirrors \`coat\` of
// the sky square on, tinted halfway to the material's colour. Three makes a
// metal's mirror from its colour, so the colour is the coat's and the
// metalness nearly whole: what's left of it is the diffuse, a hundredth.
vec3 rgCoat = mix(vec3(1.0), diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-3), 0.5) * ${f((o.coat - 0.04 * (1 - COAT_METAL)) / COAT_METAL)};
{
  vec3 rN = normalize(vRgN);
  if (abs(rN.y) < 0.5) {
    vec3 rUp = vec3(0.0, 1.0, 0.0);
    vec3 rT = normalize(cross(rUp, rN));
    // (which way along the wall u grows, from how it changes across the pixel)
    vec3 dpx = dFdx(vRgPos);
    vec3 dpy = dFdy(vRgPos);
    float dux = dFdx(vRgU);
    float duy = dFdy(vRgU);
    float side = abs(dux) > abs(duy) ? dot(rT, dpx) * dux : dot(rT, dpy) * duy;
    if (side < 0.0) rT = -rT;
    float u = vRgU;
    float y = vRgPos.y - ${f(o.base)};
    vec2 cell = vec2(u / ${f(o.pane)}, y / ${f(o.floor)});
    vec2 id = floor(cell);
    vec2 fc = fract(cell);
    float yIn = fc.y * ${f(o.floor)};
    // the frame: mullions at each pane's sides, a transom at the storey's
    // foot and at the spandrel; a line under a pixel is the share it covers
    vec2 fw = max(fwidth(cell) * vec2(${f(o.pane)}, ${f(o.floor)}), vec2(1e-4));
    float ex = min(fc.x, 1.0 - fc.x) * ${f(o.pane)};
    float ey = min(fc.y, 1.0 - fc.y) * ${f(o.floor)};
    ${o.spandrel > 0 ? `ey = min(ey, abs(yIn - ${f(CH)}));` : ''}
    float mw = ${f(o.frame)};
    float lineV = 1.0 - smoothstep(mw - fw.x, mw + fw.x, ex);
    float lineH = 1.0 - smoothstep(mw * 1.5 - fw.y, mw * 1.5 + fw.y, ey);
    lineV = mix(lineV, min(1.0, 2.0 * mw / ${f(o.pane)}), clamp(fw.x / mw - 0.5, 0.0, 1.0));
    lineH = mix(lineH, min(1.0, 3.0 * mw / ${f(o.floor)}), clamp(fw.y / mw - 0.5, 0.0, 1.0));
    float rFrame = mw > 0.0 ? max(lineV, lineH) : 0.0;

    // the ray from the eye, in the room's own frame: x along the wall, y up, z in
    vec3 V = normalize(vRgPos - cameraPosition);
    vec3 d = vec3(dot(V, rT), V.y, -dot(V, rN));
    d.z = max(d.z, 1e-3);
    float ix = floor(u / ${f(RW)});
    vec3 p = vec3(u - ix * ${f(RW)}, yIn, 0.0);
    vec3 rid = vec3(ix, id.y, ${f(o.seed)});
    float h1 = rgHash(rid);
    float h2 = rgHash(rid + 17.31);
    float h3 = rgHash(rid + 41.73);
    float h4 = rgHash(vec3(id, ${f(o.seed)} + 3.17));
    float tx = d.x > 1e-4 ? (${f(RW)} - p.x) / d.x : (d.x < -1e-4 ? -p.x / d.x : 1e6);
    float ty = d.y > 1e-4 ? (${f(CH)} - p.y) / d.y : (d.y < -1e-4 ? -p.y / d.y : 1e6);
    float tz = ${f(o.depth)} / d.z;
    float t = min(min(tx, ty), tz);
    vec3 hit = p + d * t;
    float lamp = h3 < ${f(o.lit)} ? ${f(o.lamp)} : 0.0;
    // the walls: off-white, pale grey, now and then a coloured one at the back
    vec3 wall = mix(vec3(0.80, 0.77, 0.71), vec3(0.64, 0.67, 0.70), step(0.55, h1));
    vec3 back = h1 < 0.14 ? vec3(0.20, 0.29, 0.42) : (h1 > 0.9 ? vec3(0.46, 0.32, 0.22) : wall);
    vec3 col;
    float glow = 0.0;
    float ceil = 0.0;
    if (t == tz) {
      // the back wall, its foot dark with whatever stands against it
      col = back * mix(0.5, 1.0, smoothstep(0.85, 0.95, hit.y));
    } else if (t == ty) {
      if (d.y > 0.0) {
        // (a ceiling has the window's light only from the side and what the
        // floor sends up: seen from under a band of windows it was the
        // brightest thing on the wall, a cream strip over a shaded one)
        col = vec3(0.62, 0.62, 0.6);
        ceil = 1.0;
        // ceiling panels, lit where the room is
        vec2 cp = fract(vec2(hit.x / 1.6, hit.z / 2.4));
        float panel = step(0.3, cp.x) * step(cp.x, 0.7) * step(0.35, cp.y) * step(cp.y, 0.65);
        glow = panel * step(0.001, lamp);
      } else {
        col = mix(vec3(0.16, 0.17, 0.19), vec3(0.26, 0.22, 0.18), step(0.6, h2));
      }
    } else {
      col = wall * 0.86;
    }
    // a row of desks, in most rooms: their tops, and their fronts toward the glass
    if (h2 < 0.72) {
      float tTop = d.y < -1e-4 && p.y > 0.75 ? (p.y - 0.75) / -d.y : 1e6;
      float zTop = p.z + d.z * tTop;
      if (tTop < t && zTop > ${f(D0)} && zTop < ${f(D1)}) {
        col = vec3(0.62, 0.58, 0.52);
        t = tTop;
        hit = p + d * t;
        glow = 0.0;
        ceil = 0.0;
      }
      float tFront = ${f(D0)} / d.z;
      float yFront = p.y + d.y * tFront;
      if (tFront < t && yFront > 0.0 && yFront < 0.75) {
        col = vec3(0.12, 0.12, 0.13);
        t = tFront;
        hit = p + d * t;
        glow = 0.0;
        ceil = 0.0;
      }
    }
    // the light in the room: daylight from the glass, falling off into it,
    // and the room's own lamps, warm
    float deep = clamp(hit.z / ${f(o.depth)}, 0.0, 1.0);
    vec3 light = vec3(0.94, 0.98, 1.04) * ${f(o.day)} * mix(1.0, 0.32, deep) + vec3(1.0, 0.86, 0.68) * lamp * mix(0.75, 1.0, deep);
    vec3 room = col * light * mix(1.0, 0.55, ceil) + vec3(1.0, 0.9, 0.76) * glow * (${f(o.lamp)} * 1.5);
    // blinds a hand's width behind the glass, down as far as someone left them
    float drop = h4 < 0.5 ? 0.0 : (h4 < 0.74 ? 0.3 : (h4 < 0.92 ? 0.62 : 1.0));
    float yB = p.y + d.y * (0.12 / d.z);
    if (drop > 0.0 && yB > ${f(CH)} * (1.0 - drop) && yB < ${f(CH)}) {
      float slat = 0.72 + 0.28 * smoothstep(0.25, 0.55, fract(yB * 14.0));
      // (the day comes through them, so they're brighter than the room, but
      // not so much that a wall is a patchwork of them)
      room = vec3(0.82, 0.8, 0.76) * slat * (${f(o.day)} * 0.95 + lamp * 0.3);
    }
    // far off, a pane is a few pixels: its room is the rooms' average there,
    // not a flicker between one and the next as the view moves
    float far = smoothstep(0.05, 0.22, max(fw.x / ${f(o.pane)}, fw.y / ${f(o.floor)}));
    // (about a fifth of the glass is blind, the rest room)
    room = mix(room, vec3(0.93, 0.95, 1.0) * ${f(o.day * 0.5)} + vec3(1.0, 0.88, 0.72) * ${f(o.lit * o.lamp * 0.5)}, far);
    ${o.spandrel > 0 ? `if (yIn > ${f(CH)}) room = vec3(0.004, 0.005, 0.006); // the spandrel: back-painted, opaque` : ''}
    // what the glass lets through: tinted, and less of it at a glancing look
    room *= vec3(0.78, 0.86, 0.88) * (1.0 - pow(1.0 - d.z, 5.0));
    rgLight = room * (1.0 - rFrame) * (1.0 - ${f(o.coat)});
    // (the frames a darker anodised grey: silver ones mirrored the same sky
    // as the glass and vanished into it, and the panes with them)
    diffuseColor.rgb = mix(rgCoat, vec3(0.3, 0.31, 0.33), rFrame);
    metalnessFactor = mix(${f(COAT_METAL)}, 0.7, rFrame);
    roughnessFactor = mix(roughnessFactor, 0.45, rFrame);
    // each pane a hair off true
    rgTilt = (rT * (h4 - 0.5) + rUp * (rgHash(vec3(id, ${f(o.seed)} + 9.7)) - 0.5)) * ${f(o.tilt * 2)} * (1.0 - rFrame);
  } else {
    diffuseColor.rgb = rgCoat;
    metalnessFactor = ${f(COAT_METAL)};
  }
}`;
  fs = put(fs, '#include <metalnessmap_fragment>', rooms, 'rooms');
  fs = put(fs, '#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rgTilt, 0.0)).xyz);', 'tilt');
  fs = put(fs, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += rgLight;', 'light');
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

export function roomGlass(material, opts = {}) {
  const o = glassOptions(opts);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r);
    const out = roomGlassShader(sh, o);
    sh.vertexShader = out.vertexShader;
    sh.fragmentShader = out.fragmentShader;
  };
  const key = material.customProgramCacheKey;
  const mine = Object.values(o).join(',');
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|roomGlass:${mine}`;
  material.userData.roomGlass = o;
  material.needsUpdate = true;
  return material;
}
