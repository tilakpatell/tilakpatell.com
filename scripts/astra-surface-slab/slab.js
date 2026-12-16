// The test slab's ground: one square of land holding each thing the ground's layers must answer, so every
// layer is seen before the new planet engine draws (scripts/astra-surface-slab.mjs). Pure.
//   a stepped cliff (strata and bare bedrock) along x = 120, a scree apron at its foot, a gully with a flow
//   path down the middle of the low side, a sharp ridge across the far side, and hummocky flats between.
//   heightAt(x, z) → metres; fieldsAt(x, z, step) → { crest, flow } by the ground's own shape (groundfields)
import { crestOf, curveOf } from '../../src/astra/groundfields.js';

const n2 = (x, z) => Math.sin(x * 0.051 + Math.sin(z * 0.037) * 2.1) * Math.cos(z * 0.043 - Math.sin(x * 0.029) * 1.7);
const fbm = (x, z) => n2(x, z) * 3 + n2(x * 2.7 + 13, z * 2.7 - 7) * 1.1 + n2(x * 7.1 - 3, z * 7.1 + 5) * 0.35 + n2(x * 19.3, z * 19.3) * 0.12;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const SLAB = Object.freeze({ size: 800, cells: 400 });

export function heightAt(x, z) {
  // the cliff: three steps of 25 m, each face near vertical, its line wandering
  const line = 120 + 14 * n2(z * 0.6, 3);
  let cliff = 0;
  for (let k = 0; k < 3; k += 1) cliff += 25 * smooth(-3.5, 3.5, x - line - 45 * k);
  // the apron under it: talus piled against the foot
  const apron = 9 * Math.exp(-(((x - line + 14) / 14) ** 2)) * smooth(-60, 0, x - line);
  // the gully: a V cut along z = 0 on the low side, deeper downstream
  const gully = x < line ? -(6 + 0.02 * (line - x)) * Math.exp(-Math.abs(z) / 9) : 0;
  // the ridge: a sharp crest across the far side
  const ridge = 30 * Math.max(0, 1 - Math.abs(z + 250) / 70) ** 1.6;
  return cliff + apron + gully + ridge + fbm(x, z);
}

export function fieldsAt(x, z, step) {
  const reach = 4 * step, out = [0, 0, 0];
  curveOf(heightAt(x, z), heightAt(x + reach, z), heightAt(x - reach, z), heightAt(x, z + reach), heightAt(x, z - reach), reach, out);
  const line = 120 + 14 * n2(z * 0.6, 3);
  const flow = x < line ? Math.exp(-((z / 6) ** 2)) * smooth(0, 300, line - x) : 0;
  return { crest: crestOf(out[2], 6), flow };
}
