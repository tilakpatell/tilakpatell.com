import { Euler, Quaternion } from 'three';
import { prefersReducedMotion } from '../../../lib/hooks';
import { quakeAt, quakeWaves, sampleQuake } from '../../../lib/land/flight/astraQuake';
import { setSeismogram } from './eventNews';

export function seismicPlay(ev, ctx) {
  const source = quakeAt(ctx.spec, ev.at, ev.seed);
  const euler = new Euler(), rotation = new Quaternion();
  let last = -1;
  return {
    step(ship, at, dt, age) {
      if (!source) return;
      const pilot = ctx.observer?.() ?? ship;
      const waves = quakeWaves(source, [pilot.x, pilot.z]);
      const wave = sampleQuake(waves, age);
      const reduced = prefersReducedMotion();
      if (wave.strength && !reduced) {
        const height = Math.max(0, pilot.y - ctx.field.heightAt(pilot.x, pilot.z));
        const fade = Math.exp(-height*.036);
        euler.set(fade*wave.pitch, fade*wave.yaw, fade*wave.roll);
        // The camera has already been placed for this frame. Flight velocity,
        // navigation, landing contact and the shared ship pose stay physical.
        ctx.camera.quaternion.multiply(rotation.setFromEuler(euler));
      }
      if (age-last < .1) return;
      last = age;
      let trace = '';
      if (!reduced && wave.phase !== 'Quiet') {
        for (let i=0;i<96;i++) {
          const q = sampleQuake(waves, age+(i-95)*.035);
          trace += i+','+(14-1200*(q.pitch+.47*q.yaw)).toFixed(1)+' ';
        }
      }
      setSeismogram(ev.id, { magnitude:source.magnitude, type:source.type, phase:wave.phase, trace, p:waves.p, s:waves.s });
    },
    dispose() {},
  };
}
