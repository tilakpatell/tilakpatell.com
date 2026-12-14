// Astra's geology.js earthquake source, arrival envelope and optical waveforms.
// Wave speeds use the body's physical km. Its gameplay chart has a smaller
// drawing radius, so convert direction to km before evaluating travel times.
import { plateGeology, tectonicStream } from './astraTectonics.js';
import { chartOf, frameAt } from './sphere.js';
import { ventRupture } from './astraVolcano.js';

export function quakeAt(spec, at, seed, plates = plateGeology(spec)) {
  if (!plates) return null;
  const { k, radiusKm, seed: worldSeed } = spec.astra;
  const chart = chartOf(spec.round.at, spec.round.radius);
  const n = chart.toDir(...at);
  const local = plates.sample(n);
  const r = tectonicStream(spec.id.toLowerCase() + '/' + worldSeed + '/quake/' + seed);
  const near = local.distance < Math.min(16, .06 * radiusKm);
  const volcanic = !near && ventRupture(spec, n, r);
  if (volcanic) {
    const depth = (2+2*r())*Math.min(1,radiusKm/120);
    return { chart, centre:volcanic, radiusKm, depth, magnitude:Math.round(28+10*r())/10,
      ice:false, offset:r()*2*Math.PI, type:'Volcano-tectonic' };
  }
  let centre = local.direction;
  const range = near ? local.distance : (2+12*r())*Math.min(1,radiusKm/160);
  const y = 2*r()-1, theta = r()*2*Math.PI, h = Math.sqrt(1-y*y);
  const x = h*Math.cos(theta), z = h*Math.sin(theta);
  const tangent = [n[1]*z-n[2]*y,n[2]*x-n[0]*z,n[0]*y-n[1]*x];
  const length = Math.hypot(...tangent);
  if (!near) {
    const axis = length > 1e-12 ? tangent.map(v => v/length) : frameAt(n).east;
    centre = n.map((value,i) => value*Math.cos(range/radiusKm) + axis[i]*Math.sin(range/radiusKm));
  }
  const ice = k === 6;
  const depth = (3 + 8*r()) * Math.min(1, radiusKm / 120) * (ice ? .64 : 1);
  const magnitude = Math.round(10*(4.65 + 1.35*r() + 1.25*local.activity + (near && local.type === 'Convergent' ? .32 : 0))) / 10;
  return { chart, centre, radiusKm, depth, magnitude, ice, offset: r()*2*Math.PI, type: near ? local.type : 'Intraplate' };
}

export function quakeWaves(source, at) {
  const n = source.chart.toDir(...at), c = source.centre;
  const range = 2*source.radiusKm*Math.asin(Math.min(1,.5*Math.hypot(n[0]-c[0],n[1]-c[1],n[2]-c[2])));
  const distance = Math.hypot(range, source.depth);
  const p = distance / (source.ice ? 3.85 : 6.1), s = distance / (source.ice ? 1.94 : 3.55);
  return { magnitude:source.magnitude, offset:source.offset, range, distance, p, s, duration:s+4.8+Math.max(0,source.magnitude-4)*2.75 };
}

const quiet = { pitch:0, yaw:0, roll:0, strength:0, phase:'Quiet' };
const waiting = { ...quiet, phase:'Waiting' };
const arrival = (t, decay) => t <= 0 ? 0 : (1-Math.exp(-t*8))**2*Math.exp(-t/decay);

export function sampleQuake(e,t) {
  if (t >= e.duration) return quiet;
  if (t < e.p) return waiting;
  const fade = Math.min(1, Math.max(0,(e.duration-t)/1.8));
  const attenuation = 10**(.32*(e.magnitude-5.4))*(12/(e.distance+5))**1.18*Math.exp(-e.distance/85);
  const gain = Math.tanh(1.14*attenuation)*fade*fade*(3-2*fade);
  const p = gain*.31*arrival(t-e.p,.83), s = gain*arrival(t-e.s,(e.duration-e.s)*.32);
  const w = 2*Math.PI*t, a = e.offset;
  return {
    pitch: .009*(p*Math.sin(8.3*w+a)+s*(.64*Math.sin(3.8*w)+.36*Math.sin(6.1*w+a))),
    yaw: .008*(s*(.67*Math.cos(3.05*w+a)+.33*Math.sin(5.7*w))+p*.18*Math.sin(7*w)),
    roll: .006*s*(.72*Math.sin(2.5*w+a)+.28*Math.cos(4.7*w)),
    strength: Math.min(1,p+s), phase:t<e.s?'P wave':t<e.s+2.35?'S wave':'Coda',
  };
}
