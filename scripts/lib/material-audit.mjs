// What scripts/material-audit.mjs makes of a material and a frame, with no
// browser in it, so each rule is tested beside.
//
//   kindOf({ name, emissive, transmission, metalness }) → paint | plaster | metal | glass | emitter | rubber | unknown
//     (by the material's own name, the words its files use; a lamp's core by its glow alone)
//   FLAG                    the bars a row is held to (docs/health/GRAPHICS.md's "Surfaces" and "Light")
//   flagsOf(row) → string[]  metal-paint: paint or plaster with an effective metalness over FLAG.metal
//                            flat-rough: one roughness over the whole surface (no map, no hook that varies it)
//                            no-env: nothing reflected, an intensity under FLAG.env, or an environment that is black
//                            dark-shade: the shade the probe and the environment give it under FLAG.shade, linear
//   shadeOf({ albedo, probeMin, envLevel, envDiffuse }) → linear: an albedo's shade lit by the probe at its
//                            dimmest axis (E/π) and the environment's diffuse (its mean radiance, where it lights
//                            diffuse at all: the finish's uSlEnvDiffuse)
//   frameLuma(withIt, without, { channels, moved }) → { pixels, share, mean, dark, clipped }: the pixels that
//                            changed when the subject was hidden, their mean linear luminance (Rec. 709), the share
//                            under FLAG.shade and the share clipped (every channel 250 or over)
//   worst(rows, n)           the rows with the most flags, then the most meshes drawn with them
//   toCsv(rows, columns)     RFC 4180: a value with a comma, a quote or a line break is quoted

export const FLAG = Object.freeze({ metal: 0.3, env: 0.05, shade: 0.02 });

const WORDS = [
  ['emitter', /\b(lamp|light|glow|emissive|neon|bulb|beacon|flame|plume|exhaust|thruster ?glow)\b/i],
  ['glass', /\b(glass|canopy|window|viewport|lens|visor|cockpit ?glass|transparent)\b/i],
  ['rubber', /\b(rubber|tyre|tire|seal|gasket|cable|hose)\b/i],
  ['plaster', /\b(plaster|concrete|stucco|ceramic|tile|stone)\b/i],
  ['paint', /\b(paint|painted|livery|hull|plating|plate|panel|armou?r|wall|deck|fuselage|wing|alloy|primer|coat)\b/i],
  ['metal', /\b(metal|steel|chrome|iron|alumin(i)?um|titanium|brass|copper|bare|gunmetal|barrel|nozzle|engine|pipe|bolt|rail|turret)\b/i],
];

export function kindOf({ name = '', emissive = 0, transmission = 0 } = {}) {
  const n = String(name).replace(/[_\-.]+/g, ' ');
  for (const [kind, re] of WORDS) if (re.test(n)) return kind;
  if (transmission > 0) return 'glass';
  if (emissive > 0.5) return 'emitter';
  return 'unknown';
}

export function flagsOf(row) {
  const out = [];
  const metal = (row.metalness ?? 0) * (row.metalnessMapMean ?? 1);
  if ((row.kind === 'paint' || row.kind === 'plaster') && metal > FLAG.metal) out.push('metal-paint');
  if (row.lit && row.kind !== 'emitter' && !row.roughnessMap && !row.roughHook) out.push('flat-rough');
  const black = row.envLevel != null && row.envLevel < 1e-4;
  if (row.lit && row.kind !== 'emitter' && (!row.env || (row.envIntensity ?? 0) < FLAG.env || black)) out.push('no-env');
  if (row.lit && row.kind !== 'emitter' && row.shade != null && row.shade < FLAG.shade) out.push('dark-shade');
  return out;
}

export function shadeOf({ albedo = 0.5, probeMin = 0, envLevel = 0, envDiffuse = 1 }) {
  return albedo * (Math.max(0, probeMin) / Math.PI + Math.max(0, envLevel) * envDiffuse);
}

const lin = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const LIN = Float64Array.from({ length: 256 }, (_, i) => lin(i));

export function frameLuma(withIt, without, { channels = 3, moved = 12 } = {}) {
  const n = Math.min(withIt.length, without.length) / channels;
  let pixels = 0,
    sum = 0,
    dark = 0,
    clipped = 0;
  for (let i = 0; i < n; i++) {
    const o = i * channels;
    const r = withIt[o],
      g = withIt[o + 1],
      b = withIt[o + 2];
    if (without && Math.abs(r - without[o]) + Math.abs(g - without[o + 1]) + Math.abs(b - without[o + 2]) < moved) continue;
    const y = 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];
    pixels++;
    sum += y;
    if (y < FLAG.shade) dark++;
    if (Math.min(r, g, b) >= 250) clipped++;
  }
  if (!pixels) return { pixels: 0, share: 0, mean: 0, dark: 0, clipped: 0 };
  return {
    pixels,
    share: pixels / n,
    mean: sum / pixels,
    dark: dark / pixels,
    clipped: clipped / pixels,
  };
}

export function worst(rows, n = 10) {
  return [...rows]
    .filter((r) => r.flags.length)
    .sort((a, b) => b.flags.length - a.flags.length || (b.meshes ?? 0) - (a.meshes ?? 0))
    .slice(0, n);
}

const cell = (v) => {
  if (v == null) return '';
  const s = Array.isArray(v) ? v.join(' ') : typeof v === 'number' ? String(Number(v.toFixed(4))) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(rows, columns) {
  return `${[columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\n')}\n`;
}
