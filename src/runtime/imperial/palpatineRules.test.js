import { describe, expect, it } from 'vitest';
import { createLedger } from '../../lib/npc/ledger';
import {
  CLOSE, CONNECT, DIM, HOLO, PALPATINE_PAD, beginTransmission, branchForKey, cameraPoseFor, chooseBranch,
  choicesOf, createTransmission, endTransmission, palpatineNear, readCallCount, recordCall, speakingOf,
  stepTransmission, toggleView, weightsOf,
} from './palpatineRules';

const run = (s, seconds, dt = 1 / 60) => {
  let out = s;
  for (let t = 0; t < seconds; t += dt) out = stepTransmission(out, dt);
  return out;
};
const battle = { who: 'vader', foesRemaining: 6, capitalsRemaining: 1, shieldsPct: 82, playerKills: 4, priorCalls: 0 };
const live = (ctx = battle) => run(beginTransmission(createTransmission(), ctx), CONNECT + 0.02);
const finish = (s) => run(s, 60);

describe('the Emperor’s pad', () => {
  it('stands where the bridge sets it, with its stand facing it squarely', () => {
    expect(PALPATINE_PAD.at).toEqual([-3.4, 0, -5.3]);
    expect(PALPATINE_PAD).toMatchObject({ radius: 0.85, reach: 2.15 });
    const { x, z, yaw } = PALPATINE_PAD.stand;
    expect([x, z]).toEqual([-2.35, -4.45]);
    const d = Math.hypot(-3.4 - x, -5.3 - z);
    expect(-Math.sin(yaw)).toBeCloseTo((-3.4 - x) / d, 10);
    expect(-Math.cos(yaw)).toBeCloseTo((-5.3 - z) / d, 10);
    expect(d).toBeLessThan(PALPATINE_PAD.reach);
  });
  it('is offered only on the bridge, within reach, to one facing it', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    expect(palpatineNear('bridge', x, z, yaw)).toBe('palpatine');
    expect(palpatineNear('corridor', x, z, yaw)).toBeNull();
    expect(palpatineNear('bridge', x, z, yaw + Math.PI)).toBeNull();
    expect(palpatineNear('bridge', 0, 5.48, 0)).toBeNull();
    expect(palpatineNear('bridge', -3.4, -5.3 + 2.1, 0)).toBe('palpatine');
    expect(palpatineNear('bridge', -3.4, -5.3 + 2.2, 0)).toBeNull();
    expect(palpatineNear('bridge', NaN, z, yaw)).toBeNull();
  });
});

describe('a transmission', () => {
  it('starts idle with the bridge fully lit and nothing drawn', () => {
    const s = createTransmission();
    expect(s.phase).toBe('idle');
    expect(s.weights).toMatchObject({ beamAlpha: 0, holoScaleY: 0, lightDim: 1, kneelProgress: 0 });
  });
  it('spins up over 1.1 s, dimming the lamps to 0.35 and kneeling Vader, then holds', () => {
    let s = beginTransmission(createTransmission(), battle);
    expect(s.phase).toBe('connecting');
    s = run(s, 0.55);
    expect(s.weights.lightDim).toBeLessThan(1);
    expect(s.weights.lightDim).toBeGreaterThan(DIM);
    expect(s.weights.kneelProgress).toBeGreaterThan(0);
    expect(s.weights.kneelProgress).toBeLessThan(1);
    expect(s.weights.interference).toBeGreaterThan(0.3);
    s = run(s, 0.6);
    expect(s.phase).toBe('active');
    expect(s.weights).toMatchObject({ beamAlpha: 1, holoScaleY: 1, lightDim: DIM, kneelProgress: 1 });
  });
  it('lands the figure past full height before it settles, never further than 6%', () => {
    let s = beginTransmission(createTransmission(), battle);
    let top = 0;
    for (let t = 0; t < CONNECT; t += 1 / 120) {
      s = stepTransmission(s, 1 / 120);
      top = Math.max(top, s.weights.holoScaleY);
      expect(s.weights.holoScaleY).toBeGreaterThanOrEqual(0);
    }
    expect(top).toBeGreaterThan(1);
    expect(top).toBeLessThan(1.06);
  });
  it('keeps every weight between nought and one through a whole call', () => {
    let s = beginTransmission(createTransmission(), battle);
    const keys = ['beamAlpha', 'interference', 'lightDim', 'kneelProgress', 'attention', 'speechProgress', 'nodWeight', 'gestureWeight'];
    for (let i = 0; i < 2000 && s.phase !== 'idle'; i++) {
      if (s.phase === 'active' && i === 300) s = chooseBranch(s, 'end');
      s = stepTransmission(s, 1 / 30);
      for (const k of keys) {
        expect(s.weights[k]).toBeGreaterThanOrEqual(0);
        expect(s.weights[k]).toBeLessThanOrEqual(1);
      }
    }
    expect(s.phase).toBe('idle');
  });
  it('stands Piett to attention instead of kneeling', () => {
    const s = live({ ...battle, who: 'piett' });
    expect(s.weights.kneelProgress).toBe(0);
    expect(s.weights.attention).toBe(1);
  });
  it('plays the opening line by line, the Emperor gesturing and nodding as he speaks', () => {
    let s = live();
    expect(speakingOf(s)).toMatchObject({ index: 0, by: 'vader' });
    expect(s.exchange[0].text).toBe('What is thy bidding, my master?');
    let gestured = 0;
    let nodded = 0;
    for (let i = 0; i < 900; i++) {
      s = stepTransmission(s, 1 / 60);
      gestured = Math.max(gestured, s.weights.gestureWeight);
      nodded = Math.max(nodded, s.weights.nodWeight);
    }
    expect(gestured).toBeGreaterThan(0.5);
    expect(nodded).toBeGreaterThan(0.5);
    expect(s.weights.speechProgress).toBe(1);
  });
  it('offers each of the five choices once, the end always', () => {
    let s = live();
    expect(choicesOf(s).map((c) => `${c.key}/${c.alt}`)).toEqual(['G/1', 'R/2', 'F/3', 'Q/4', 'E/Esc']);
    s = chooseBranch(s, 'G');
    expect(s.used).toEqual(['report']);
    expect(chooseBranch(s, '1')).toBe(s);
    s = chooseBranch(s, '2');
    s = chooseBranch(s, 'flagship');
    s = chooseBranch(s, 'q');
    expect(choicesOf(s).map((c) => c.id)).toEqual(['end']);
    expect(s.turn).toBe(4);
  });
  it('reads keys as the bridge sends them', () => {
    expect(branchForKey('vader', 'Escape').id).toBe('end');
    expect(branchForKey('piett', 'f').id).toBe('vader');
    expect(branchForKey('vader', 'Z')).toBeNull();
  });
  it('says goodbye on E and only then collapses, restoring the lamps', () => {
    let s = chooseBranch(live(), 'E');
    expect(s.leaving).toBe(true);
    expect(s.exchange.at(-1).by).toBe('emperor');
    expect(choicesOf(s)).toEqual([]);
    s = run(s, 1);
    expect(s.phase).toBe('active');
    s = finish(s);
    expect(s.phase).toBe('idle');
    expect(s.weights.lightDim).toBe(1);
  });
  it('collapses at once when ended, over 0.8 s, from wherever the beam stood', () => {
    let s = endTransmission(live());
    expect(s.phase).toBe('closing');
    s = run(s, CLOSE / 2);
    expect(s.weights.holoScaleY).toBeLessThan(1);
    expect(s.weights.lightDim).toBeGreaterThan(DIM);
    s = run(s, CLOSE / 2 + 0.05);
    expect(s.phase).toBe('idle');
    const early = endTransmission(run(beginTransmission(createTransmission(), battle), 0.1));
    expect(early.t).toBeGreaterThan(CLOSE * 0.8);
    expect(endTransmission(createTransmission()).phase).toBe('idle');
  });
  it('ignores a second call while one is open, and choices while none is', () => {
    const s = live();
    expect(beginTransmission(s, battle)).toBe(s);
    const idle = createTransmission();
    expect(chooseBranch(idle, 'G')).toBe(idle);
  });
});

describe('the Emperor reads the battle', () => {
  it('authorises a broadside when the shields hold and refuses it when they fail', () => {
    expect(chooseBranch(live(), 'R').orders.broadside).toBe(true);
    expect(chooseBranch(live({ ...battle, shieldsPct: 20 }), 'R').orders.broadside).toBe(false);
  });
  it('keeps Vader on the bridge while capital ships stand, and lets him fly once they fall', () => {
    expect(chooseBranch(live({ ...battle, capitalsRemaining: 3 }), 'Q').orders.launch).toBe(false);
    expect(chooseBranch(live({ ...battle, capitalsRemaining: 1 }), 'Q').orders.launch).toBe(true);
  });
  it('reads the battle afresh when the bridge hands it a new one', () => {
    const s = chooseBranch(live(), 'G', { ...battle, foesRemaining: 0, playerKills: 9 });
    expect(s.battle.phase).toBe('won');
    expect(s.exchange[0].text).toContain('Nine');
  });
  it('warns Piett not to fail Lord Vader', () => {
    const s = chooseBranch(live({ ...battle, who: 'piett' }), 'F');
    expect(s.exchange.some((l) => l.by === 'emperor' && /Do not fail him/.test(l.text))).toBe(true);
  });
  it('remarks on how often he has been called', () => {
    const s = live({ ...battle, priorCalls: 4 });
    expect(s.exchange.some((l) => /Four times/.test(l.text))).toBe(true);
  });
});

describe('the camera', () => {
  it('frames Vader’s kneel from over his shoulder, the hologram towering ahead', () => {
    const pose = cameraPoseFor(live(), 'vader');
    expect(pose.mode).toBe('third-person-kneel');
    expect(pose.fov).toBe(42);
    const { stand } = PALPATINE_PAD;
    const toPad = Math.hypot(PALPATINE_PAD.at[0] - stand.x, PALPATINE_PAD.at[2] - stand.z);
    const back = Math.hypot(PALPATINE_PAD.at[0] - pose.position[0], PALPATINE_PAD.at[2] - pose.position[2]);
    expect(back).toBeGreaterThan(toPad + 1);
    expect(pose.target[1]).toBeGreaterThan(pose.position[1]);
    expect(pose.target[1]).toBeLessThan(HOLO.base + HOLO.height);
  });
  it('kneels through his own eyes on C, and stands Piett to attention', () => {
    const first = cameraPoseFor(toggleView(live()), 'vader');
    expect(first.mode).toBe('first-person-kneel');
    expect(first.position[1]).toBeLessThan(1.3);
    expect(toggleView(toggleView(live())).view).toBe('third');
    const piett = cameraPoseFor(live({ ...battle, who: 'piett' }), 'piett');
    expect(piett).toMatchObject({ mode: 'attention', fov: 50 });
    expect(piett.position[1]).toBeCloseTo(1.62, 2);
  });
  it('starts from where Vader stood, so the cut is a move and not a jump', () => {
    const pose = cameraPoseFor(createTransmission(), 'vader');
    expect(pose.position).toEqual([PALPATINE_PAD.stand.x, 1.89, PALPATINE_PAD.stand.z]);
    expect(weightsOf(createTransmission()).kneelProgress).toBe(0);
  });
});

describe('the living cast remembers each call', () => {
  const memory = () => {
    const kept = new Map();
    return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  };
  it('counts calls on the Emperor’s record, and keeps them across a save', () => {
    const storage = memory();
    const ledger = createLedger({ storage, universe: 'tilakverse', now: () => 1000 });
    expect(readCallCount(ledger)).toBe(0);
    recordCall(ledger, live());
    recordCall(ledger, live({ ...battle, who: 'piett' }));
    expect(readCallCount(ledger)).toBe(2);
    ledger.flush();
    expect(readCallCount(createLedger({ storage, universe: 'tilakverse', now: () => 2000 }))).toBe(2);
  });
  it('survives having no ledger', () => {
    expect(recordCall(null, live())).toBeNull();
    expect(readCallCount(undefined)).toBe(0);
  });
});
