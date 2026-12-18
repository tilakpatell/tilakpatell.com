import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { readAnim, sampleAnim } from '../../../lib/three/sevenFormsAnim';
import { createPose, turnBetween } from '../../../lib/three/inertialize';
import { MOVES } from '../../../lib/combat/sevenForms';
import { bonesOf, createPoser } from './duelPoser';

const anim = readAnim(readFileSync('public/models/seven-forms/vader.anim'));
const fighter = (over = {}) => ({ state: 'idle', act: null, dodgeT: 0, ...over });
const angle = (a, b, i) => Math.hypot(...turnBetween(a.q, i * 4, b.q, i * 4));
const worst = (a, b) => Math.max(...anim.bones.map((_, i) => angle(a, b, i)));
const copy = (p) => ({ q: Float32Array.from(p.q), hip: Float32Array.from(p.hip) });

describe('a fighter posed by the fight, on the game’s own clips', () => {
  it('stands at ease on the game’s own stand when nothing moves it', () => {
    const poser = createPoser(anim);
    const p = poser.pose(fighter(), 0, { along: 0, across: 0 }, 0);
    expect(poser.source().clip).toBe('feet');
    const stand = sampleAnim(anim, anim.clips.Sword_Parry, 0, createPose(anim.bones.length));
    expect(worst(p, stand)).toBeLessThan(1e-4);
  });

  it('plays a strike on its move’s clip at the fight’s own clip time, once the change has settled', () => {
    const poser = createPoser(anim);
    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) poser.pose(fighter(), i * dt, undefined, dt);
    const m = MOVES.W2A;
    let t = m.t0;
    let p;
    for (let i = 0; i < 40; i++) {
      t += dt * m.rate;
      p = poser.pose(fighter({ state: 'attack', act: { id: 'W2A', t } }), 0, undefined, dt);
    }
    expect(poser.source()).toMatchObject({ key: 'strike:W2A', clip: m.clip });
    const raw = sampleAnim(anim, anim.clips[m.clip], t, createPose(anim.bones.length));
    expect(worst(p, raw)).toBeLessThan(0.01);
  });

  it('goes into a strike with no pop: no bone jumps in a frame as a cut to the clip would', () => {
    const poser = createPoser(anim);
    const dt = 1 / 60;
    let last;
    for (let i = 0; i < 30; i++) last = copy(poser.pose(fighter(), i * dt, undefined, dt));
    const m = MOVES.HH;
    const cut = sampleAnim(anim, anim.clips[m.clip], m.t0, createPose(anim.bones.length));
    const jump = worst(last, cut);
    let most = 0;
    let t = m.t0;
    for (let i = 0; i < 20; i++) {
      t += dt * m.rate;
      const p = poser.pose(fighter({ state: 'attack', act: { id: 'HH', t } }), 0, undefined, dt);
      most = Math.max(most, worst(p, last));
      last = copy(p);
    }
    expect(jump).toBeGreaterThan(0.3);
    expect(most).toBeLessThan(jump / 3);
  });

  it('holds the guard on the upper body and leaves the legs to the walk', () => {
    const poser = createPoser(anim);
    const { upper, legs } = bonesOf(anim);
    expect(upper.length).toBe(13);
    expect(legs.length).toBe(8);
    const dt = 1 / 60;
    let p;
    for (let i = 0; i < 90; i++) p = copy(poser.pose(fighter({ state: 'block' }), i * dt, { along: 1.1, across: 0 }, dt));
    const guard = sampleAnim(anim, anim.clips.Sword_Parry, 0.32, createPose(anim.bones.length));
    for (const i of upper) expect(angle(p, guard, i)).toBeLessThan(0.01);
    // (the legs are mid-stride, not the guard's)
    expect(Math.max(...legs.map((i) => angle(p, guard, i)))).toBeGreaterThan(0.05);
  });
});
