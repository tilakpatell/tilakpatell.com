import { expect, it } from 'vitest';
import { surfaceClimate, weatherStep, visibility, localClimate, overcastLow, OVERCAST } from './weathering';

const weather = { temp: 25, humidity: .83, precipitation: 1, wind: 10, cloud: 1, kind: 'rain', strength: 1 };
function step(s, seconds, sample = weather, hz = 30) {
  for (let i=0; i<seconds*hz; i++) weatherStep(s, sample, 1/hz);
}

it('saturates before shedding water and dries gradually, with a consistent time scale at 30 and 120 Hz', () => {
  const s = surfaceClimate(), fast = surfaceClimate();
  step(s, .5);
  expect(s.wet).toBeGreaterThan(.08);
  expect(s.runoff).toBe(0);
  step(s, 15.5);
  step(fast, 16, weather, 120);
  expect(s.runoff).toBeGreaterThan(.9);
  expect(fast.wet).toBeCloseTo(s.wet, 3);
  expect(fast.runoff).toBeCloseTo(s.runoff, 2);
  step(s, 90, { ...weather, kind: 'none', humidity: .18, precipitation: 0 });
  expect(s.runoff).toBeLessThan(.01);
  expect(s.wet).toBeLessThan(.18);
});
it('stores snow below freezing and releases water on thaw', () => {
  const s = surfaceClimate();
  step(s, 45, { ...weather, temp: -11, kind: 'snow' });
  expect(s.wet).toBe(0);
  expect(s.snow).toBeGreaterThan(.9);
  step(s, 25, { ...weather, precipitation: 0 });
  expect(s.snow).toBeLessThan(.4);
  expect(s.runoff).toBeGreaterThan(.1);
});
it('keeps dust out of the vacuum and visibility inside streamed terrain', () => {
  expect(visibility({ astra: { air: 0 } }, .5, 38000, true)).toEqual({near: 28120, far:38000});
  expect(localClimate({astra:{ air: 0 }})).toBeNull();
  expect(visibility({sky:{haze:0}}, 1, 30000, true).far).toBe(30000);
  expect(visibility({fog:{near:100,far:12000}}, 1, 22200, false)).toEqual({near:100,far:12000});
});
it('darkens sky, shadows and fog together, leaving an event in charge of the lights', () => {
  const horizon = [.5,.7,.3];
  const uLow = {value:{toArray:()=>[...horizon], fromArray(a){ horizon.splice(0,3,...a); return this; }}};
  const sky = {material:{uniforms:{uCloud:{value:{x:.2,z:.45}},uSun:{value:{y:1}},uLow}}};
  const fog = {near:1300, far:21000}, sun = {intensity:2}, look = {astra:{air:.02}, clouds:{cover:.2}};
  const apply = localClimate(look, sky, fog, sun);
  apply(weather, 3, true);
  expect(sun.intensity).toBe(2);
  expect(fog.far).toBe(21000);
  apply(weather, 4, false);
  expect(sun.intensity).toBeLessThan(1.6);
  expect(fog.far).toBeLessThan(10000);
  expect(look.clouds.cover).toBeGreaterThan(.8);
  expect(look.clouds.cover).toEqual(sky.material.uniforms.uCloud.value.x);
  // (and the horizon under the deck: greyer and darker, once the event lets go)
  expect(horizon[1]).toBeLessThan(.7);  // the hour moves: the weather is laid over the new hour's light at once, never a clear day's
  horizon.splice(0, 3, .2, .1, .1);
  apply.rebase({ near: 800, far: 9000, light: 1, glare: .5 });
  expect(sun.intensity).toBeLessThan(1);
  expect(sun.intensity).toBeGreaterThan(.2);
  expect(sky.material.uniforms.uSun.value.y).toBeLessThan(.5);
  expect(horizon[0]).toBeLessThan(.2);
  const farNow = fog.far;
  apply({ ...weather, kind: 'none', precipitation: 0, cloud: 0, humidity: .1 }, 60, false);
  // (and clears to the new hour's reach, not the old one's)
  expect(fog.far).toBeGreaterThan(farNow);
  expect(fog.far).toBeLessThanOrEqual(9000);
});


it('greys and darkens the horizon under a deck, never a clear one, and keeps its hue’s order', () => {
  const low = [.5, .7, .3];
  expect(overcastLow(low, 0)).toEqual(low);
  expect(overcastLow(low, OVERCAST.from)).toEqual(low);
  const closed = overcastLow(low, 1);
  closed.forEach((v, i) => {
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(low[i]);
  });
  // (greyer: the channels nearer each other, the brightest still the brightest)
  expect(closed[1] - closed[2]).toBeLessThan(low[1] - low[2]);
  expect(closed[1]).toBeGreaterThan(closed[0]);
  expect(closed[0]).toBeGreaterThan(closed[2]);
  // never darker for less cloud
  let last = low;
  for (let c = 0; c <= 1.001; c += .05) {
    const now = overcastLow(low, c);
    now.forEach((v, i) => expect(v).toBeLessThanOrEqual(last[i] + 1e-12));
    last = now;
  }
});
