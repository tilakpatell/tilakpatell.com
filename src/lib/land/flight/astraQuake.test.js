import { describe, expect, it } from 'vitest';
import { quakeAt, quakeWaves, sampleQuake } from './astraQuake.js';

const rock = { id: 'e:test', round: { at: [1,0,0], radius: 100000 }, astra: { k: 1, seed: 43, radiusKm: 4000, gravity: 9, temp: 286 } };
describe('Astra seismic waves', () => {
  it('anchors a nearby rupture to the actual plate boundary and shares it between pilots', () => {
    const plates = { sample: () => ({ type: 'Convergent', activity: .8, distance: 4,
      direction: [Math.cos(.001),0,Math.sin(.001)] }) };
    const q = quakeAt(rock,[0,0],75,plates);
    const repeat = quakeAt(rock,[0,0],75,plates);
    expect([q.centre,q.depth,q.magnitude,q.offset]).toEqual([repeat.centre,repeat.depth,repeat.magnitude,repeat.offset]);
    expect(q.type).toBe('Convergent');
    const w = quakeWaves(q, [0,0]);
    expect(w.range).toBeCloseTo(4);
    expect(w.s).toBeGreaterThan(w.p);
    expect(sampleQuake(w, w.p - .001).phase).toBe('Waiting');
    expect(sampleQuake(w, w.p + .13).phase).toBe('P wave');
    expect(sampleQuake(w, w.s + .13).phase).toBe('S wave');
    expect(sampleQuake(w, w.s + 2.5).phase).toBe('Coda');
    expect(sampleQuake(w, w.duration)).toMatchObject({ phase:'Quiet', strength:0 });
    expect(quakeWaves(q,[3000,0]).p).not.toBe(w.p);
  });
  it('propagates more slowly through ice and handles solid interiors away from a boundary', () => {
    const interior = { sample: () => ({ type:'Transform', activity:.04, distance:900 }) };
    const q = quakeAt(rock,[24,70],56,interior);
    expect(q.type).toBe('Intraplate');
    const w = quakeWaves(q, [24,70]);
    expect(w.range).toBeGreaterThanOrEqual(2);
    expect(w.range).toBeLessThanOrEqual(14);
    expect(quakeWaves({ ...q, ice:true },[24,70]).p).toBeGreaterThan(w.p);
    expect(quakeAt({ id:'hoth' },[0,0],1)).toBeNull();
  });

  it('places small, shallow volcanic ruptures inside the same primary vent as the terrain', () => {
    const lava = { ...rock, water:{ kind:'lava' }, round:{ ...rock.round, at:[Math.cos(5*Math.PI/6),0,Math.sin(5*Math.PI/6)] } };
    const plates = { sample: () => ({ activity:.05, distance:1000 }) };
    const q = quakeAt(lava,[0,0],71,plates);
    expect(q.type).toBe('Volcano-tectonic');
    expect(q.depth).toBeGreaterThanOrEqual(2);
    expect(q.depth).toBeLessThanOrEqual(4);
    expect(q.magnitude).toBeGreaterThanOrEqual(2.8);
    expect(q.magnitude).toBeLessThanOrEqual(3.8);
  });
});
