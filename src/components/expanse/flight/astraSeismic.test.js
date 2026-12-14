import { afterEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import { seismicPlay } from './astraSeismic';
import { eventNow, setEvent } from './eventNews';
import { quakeAt, quakeWaves } from '../../../lib/land/flight/astraQuake';
import { eventsFor } from '../../../lib/land/flight/eventTables';
import { planetSpecOf } from './planets';

const spec = planetSpecOf('e:2,-1:801:1');
const ev = { id:'1:quake:0,0', kind:'quake', at:[0,0], seed:33, t0:0, ttl:30 };
afterEach(() => setEvent(null));

describe('seismic flight', () => {
  it('offers the event on solid plate worlds and preserves an authored quake', () => {
    expect(eventsFor(spec).find(e=>e.kind==='quake')?.play).toBe('seismic');
    expect(eventsFor(planetSpecOf('pluto')).find(e=>e.kind==='quake')?.play).toBe('quake');
    expect(eventsFor({ ...spec, round:null }).some(e=>e.play==='seismic')).toBe(false);
  });
  it('shakes the optical frame during shear arrival while leaving the ship and collision untouched', () => {
    const camera = new PerspectiveCamera(), pilot = Object.freeze({ x:0, y:0, z:0 });
    const waves = quakeWaves(quakeAt(spec, ev.at, ev.seed), [0,0]);
    setEvent(ev);
    const play = seismicPlay(ev, { spec, field:{ heightAt:()=>0 }, camera });
    const q = camera.quaternion.clone();
    play.step(pilot,[0,0,0],.016,waves.p-.01);
    expect(camera.quaternion.equals(q)).toBe(true);
    play.step(pilot,[0,0,0],.016,waves.s+.2);
    expect(camera.quaternion.angleTo(q)).toBeGreaterThan(.0001);
    expect(eventNow().reading.phase).toBe('S wave');
    expect(eventNow().reading.trace.trim().split(' ')).toHaveLength(96);
    camera.quaternion.copy(q);
    play.step({ ...pilot, y:1000 },[0,0,0],.016,waves.s+.4);
    expect(camera.quaternion.angleTo(q)).toBeLessThan(.000001);
  });
  it('keeps the wave reading without a moving trace or camera in reduced motion', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches:true }) });
    try {
      const camera = new PerspectiveCamera(), q = camera.quaternion.clone();
      const waves = quakeWaves(quakeAt(spec, ev.at, ev.seed), [0,0]);
      setEvent(ev);
      seismicPlay(ev, { spec, field:{heightAt:()=>0}, camera }).step({x:0,y:0,z:0},[],0,waves.s+.2);
      expect(eventNow().reading).toMatchObject({phase:'S wave',trace:''});
      expect(camera.quaternion.equals(q)).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
});
