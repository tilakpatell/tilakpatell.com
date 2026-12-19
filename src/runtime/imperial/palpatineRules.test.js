import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLedger } from '../../lib/npc/ledger';
import { ANCHORS, DAIS, PIT, floorY, inPit, walkable } from './holocommPlan';
import { BRANCHES, readBattle, reply } from './palpatineLines';
import {
  BEAM_CLOSE, CLOSE, CONNECT, CROSSFADE, DIM, EMPEROR_CLIPS, FLICKER, HOLO, HOLO_FOOT, KNEEL, PALPATINE_KEYS, PALPATINE_PAD, SCAN,
  beginTransmission, branchForKey, cameraPoseFor, chooseBranch, choicesOf, createTransmission, emperorClipOf, endTransmission,
  flickerOf, palpatineNear, readCallCount, recordCall, speakingOf, stepTransmission, toggleView, weightsOf,
} from './palpatineRules';

const run = (s, seconds, dt = 1 / 60) => {
  let out = s;
  for (let t = 0; t < seconds; t += dt) out = stepTransmission(out, dt);
  return out;
};
const battle = { who: 'vader', foesRemaining: 6, capitalsRemaining: 1, shieldsPct: 82, playerKills: 4, priorCalls: 0 };
const live = (ctx = battle) => run(beginTransmission(createTransmission(), ctx), CONNECT + 0.02);
const finish = (s) => run(s, 60);

// the chamber's walls' inner faces, and how far a camera keeps from them
const WALL = 6;
const inChamber = ([x, y, z]) => Math.abs(x) < WALL - 0.3 && Math.abs(z) < WALL - 0.3 && y > PIT.y + 0.2 && y < 5.5;

describe('the Emperor’s pad', () => {
  it('is plain data, the holocomm chamber’s: the dais in its pit, the hologram on its aperture, the mark before it', () => {
    expect(PALPATINE_PAD.at).toEqual([DAIS.at[0], PIT.y, DAIS.at[1]]);
    expect(PALPATINE_PAD).toMatchObject({ mount: ANCHORS.emitter_mount[1], floor: -0.9, stand: { yaw: -Math.PI / 2 } });
    // (the export's mark, set back 0.44 m along his facing: his stride clear of the plinth)
    expect(PALPATINE_PAD.stand.x).toBeCloseTo(-1.24, 9);
    expect(PALPATINE_PAD.stand.z).toBeCloseTo(0, 9);
    expect(PALPATINE_PAD.mount).toBeCloseTo(-0.58, 5);
    expect(HOLO_FOOT).toBeCloseTo(PALPATINE_PAD.mount, 5);
    expect(HOLO.height).toBe(3.4);
    expect(Object.isFrozen(PALPATINE_PAD) && Object.isFrozen(PALPATINE_PAD.stand)).toBe(true);
    expect(JSON.parse(JSON.stringify(PALPATINE_PAD))).toEqual({ ...PALPATINE_PAD, at: [...PALPATINE_PAD.at], stand: { ...PALPATINE_PAD.stand } });
  });
  it('kneels Vader wholly on the pit’s floor, clear of the dais’s plinth and the stair', () => {
    const { x, z } = PALPATINE_PAD.stand;
    expect(floorY(x, z)).toBe(PIT.y);
    // (his leading foot, KNEEL.forward ahead of him, lands short of the plinth: set back from the mark)
    expect(Math.hypot(x - DAIS.at[0], z - DAIS.at[1]) - DAIS.radius).toBeGreaterThanOrEqual(KNEEL.forward - 1e-9);
    expect(x).toBeLessThan(ANCHORS.kneel_mark.at[0]);
    expect(PALPATINE_PAD.stand.yaw).toBe(ANCHORS.kneel_mark.yaw);
    // (his trailing toe and his sides, behind and beside the mark, on the walked floor)
    for (let a = Math.PI / 2; a <= (3 * Math.PI) / 2; a += Math.PI / 32) {
      const foot = [x + Math.cos(a) * KNEEL.reach, z + Math.sin(a) * KNEEL.reach];
      expect(walkable(...foot), `${foot}`).toBe(true);
      expect(floorY(...foot)).toBe(PIT.y);
    }
  });
  it('stands both of the kneel’s cameras in the chamber, and every place the camera passes on its way there', () => {
    const third = cameraPoseFor(live(), 'vader').position;
    const first = cameraPoseFor(toggleView(live()), 'vader').position;
    for (const p of [third, first]) expect(inChamber(p), `${p}`).toBe(true);
    for (let t = 0; t <= CONNECT; t += 0.1) {
      const p = cameraPoseFor(run(beginTransmission(createTransmission(), battle), t), 'vader').position;
      expect(inChamber(p), `${p}`).toBe(true);
    }
  });
  it('kneels on his four recorded clips, the enter and the rise as long as the call’s connect and close', () => {
    expect(KNEEL).toMatchObject({ stand: 'vader_stand_idle', enter: 'vader_kneel_enter', hold: 'vader_kneel_hold', rise: 'vader_kneel_rise' });
    expect(CONNECT).toBe(KNEEL.enterSeconds);
    expect(CONNECT).toBeCloseTo(1.63, 5);
    expect(CLOSE).toBe(KNEEL.riseSeconds);
    expect(CLOSE).toBeCloseTo(1.53, 5);
    expect(BEAM_CLOSE).toBeLessThan(CLOSE);
    expect(EMPEROR_CLIPS).toEqual({ idle: 'palpatine_holo_idle', speak: 'palpatine_holo_speak', command: 'palpatine_holo_command' });
    expect(CROSSFADE).toBe(0.35);
  });
  it('faces its mark squarely toward the dais', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    const [ax, , az] = PALPATINE_PAD.at;
    const d = Math.hypot(ax - x, az - z);
    expect(-Math.sin(yaw)).toBeCloseTo((ax - x) / d, 10);
    expect(-Math.cos(yaw)).toBeCloseTo((az - z) / d, 10);
    expect(d).toBeLessThan(PALPATINE_PAD.reach);
  });
  it('is offered only in the chamber’s pit, within reach, to one facing the dais', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    expect(palpatineNear('holocomm', x, z, yaw, true)).toBe('palpatine');
    expect(palpatineNear('bridge', x, z, yaw, true)).toBeNull();
    expect(palpatineNear('holocomm', x, z, yaw + Math.PI, true)).toBeNull();
    // (from the landing or the stair: never)
    expect(inPit(-4.5, 0)).toBe(false);
    expect(palpatineNear('holocomm', -4.5, 0, yaw, true)).toBeNull();
    expect(palpatineNear('holocomm', -2.6, 0, yaw, true)).toBeNull();
    // (round the dais to the north, facing it; and out of reach in the pit's far corner)
    expect(palpatineNear('holocomm', 1.2, -3.2, Math.PI, true)).toBe('palpatine');
    expect(palpatineNear('holocomm', 4.6, 4.6, Math.PI / 4, true)).toBeNull();
    expect(palpatineNear('holocomm', NaN, z, yaw, true)).toBeNull();
  });
  it('is never offered without the Emperor’s figure there to answer', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    expect(palpatineNear('holocomm', x, z, yaw)).toBeNull();
    expect(palpatineNear('holocomm', x, z, yaw, false)).toBeNull();
    expect(palpatineNear('holocomm', x, z, yaw, 1)).toBeNull();
  });
  it('lays its keys out as data and binds none', () => {
    expect(PALPATINE_KEYS.choices.vader.map((c) => `${c.key}/${c.alt}`)).toEqual(['G/1', 'R/2', 'F/3', 'Q/4', 'E/Esc']);
    expect(PALPATINE_KEYS.choices.piett.map((c) => c.id)).toEqual(BRANCHES.piett.map((c) => c.id));
    expect(PALPATINE_KEYS).toMatchObject({ view: 'C', end: 'Escape' });
    expect(JSON.parse(JSON.stringify(PALPATINE_KEYS))).toEqual(PALPATINE_KEYS);
    for (const f of ['palpatineRules.js', 'palpatineHolo.js', 'palpatineLines.js']) {
      expect(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'), f).not.toMatch(/addEventListener|onkeydown|keydown/);
    }
  });
});

describe('a transmission', () => {
  it('starts idle with the bridge fully lit and nothing drawn', () => {
    const s = createTransmission();
    expect(s.phase).toBe('idle');
    expect(s.weights).toMatchObject({ beamAlpha: 0, holoScaleY: 0, lightDim: 1, kneelProgress: 0 });
  });
  it('spins up over Vader’s kneel, dimming the lamps to 0.35 and kneeling him, then holds', () => {
    let s = beginTransmission(createTransmission(), battle);
    expect(s.phase).toBe('connecting');
    s = run(s, CONNECT / 2);
    expect(s.weights.lightDim).toBeLessThan(1);
    expect(s.weights.lightDim).toBeGreaterThan(DIM);
    expect(s.weights.kneelProgress).toBeGreaterThan(0);
    expect(s.weights.kneelProgress).toBeLessThan(1);
    expect(s.weights.interference).toBeGreaterThan(0.3);
    s = run(s, CONNECT / 2 + 0.05);
    expect(s.phase).toBe('active');
    expect(s.weights).toMatchObject({ beamAlpha: 1, holoScaleY: 1, lightDim: DIM, kneelProgress: 1, framing: 1 });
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
  it('collapses at once when ended, the beam gone in 0.8 s and Vader risen by the close’s end', () => {
    let s = endTransmission(live());
    expect(s.phase).toBe('closing');
    s = run(s, BEAM_CLOSE + 0.02);
    expect(s.weights.holoScaleY).toBe(0);
    expect(s.weights.beamAlpha).toBe(0);
    expect(s.weights.lightDim).toBe(1);
    expect(s.weights.kneelProgress).toBeGreaterThan(0);
    s = run(s, CLOSE / 2 - BEAM_CLOSE - 0.02);
    expect(s.phase).toBe('closing');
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
  it('authorises a broadside when the shields hold, and only says no when they fail', () => {
    expect(chooseBranch(live(), 'R').orders.broadside).toBe(true);
    expect(chooseBranch(live({ ...battle, shieldsPct: 20 }), 'R').orders).toEqual({});
  });
  it('grants Vader his TIE once their capital ships fall, and never locks it while they stand', () => {
    const wait = chooseBranch(live({ ...battle, capitalsRemaining: 3 }), 'Q');
    expect(wait.orders).toEqual({});
    expect(wait.exchange.some((l) => l.by === 'emperor' && /go, if you must/.test(l.text))).toBe(true);
    expect(chooseBranch(live({ ...battle, capitalsRemaining: 1 }), 'Q').orders.launch).toBe(true);
  });
  it('only ever adds an order: no answer, in any battle, takes anything away', () => {
    const phases = ['calm', 'engaged', 'pressed', 'won'];
    for (const who of ['vader', 'piett']) {
      for (const battlePhase of phases) {
        for (const capitalsRemaining of [0, 1, 3]) {
          const b = readBattle({ battlePhase, capitalsRemaining, foesRemaining: battlePhase === 'won' ? 0 : 5, shieldsPct: battlePhase === 'pressed' ? 20 : 90, playerKills: 2 });
          for (const c of BRANCHES[who].filter((x) => x.id !== 'end')) {
            for (const v of Object.values(reply(who, c.id, b).orders)) expect(v === true || (typeof v === 'string' && v.length > 0), `${who} ${c.id} ${battlePhase}`).toBe(true);
          }
        }
      }
    }
    // a grant kept through the rest of the call
    let s = chooseBranch(live({ ...battle, capitalsRemaining: 1 }), 'Q');
    s = chooseBranch(s, 'R', { ...battle, shieldsPct: 10 });
    expect(s.orders).toEqual({ launch: true });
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
  it('remarks on how often he has been called, in a line that can be recorded once', () => {
    const s = live({ ...battle, priorCalls: 4 });
    expect(s.exchange.some((l) => l.id === 'emp.vader.often')).toBe(true);
  });
});

describe('the camera', () => {
  it('eases from the chamber’s wide view to its low one behind Vader as he kneels, and holds it', () => {
    const start = cameraPoseFor(beginTransmission(createTransmission(), battle), 'vader');
    expect(start.mode).toBe('third-person-kneel');
    start.position.forEach((v, i) => expect(v).toBeCloseTo(ANCHORS.cam_wide.at[i], 5));
    const pose = cameraPoseFor(live(), 'vader');
    pose.position.forEach((v, i) => expect(v).toBeCloseTo(ANCHORS.cam_kneel.at[i], 5));
    expect(pose.fov).toBe(44);
    // (low, behind the mark, looking up at the figure towering over the dais)
    expect(pose.position[0]).toBeLessThan(PALPATINE_PAD.stand.x);
    expect(pose.target[1]).toBeGreaterThan(pose.position[1]);
    expect(pose.target[1]).toBeLessThan(HOLO_FOOT + HOLO.height);
    expect(pose.target[0]).toBeCloseTo(PALPATINE_PAD.at[0], 5);
    expect(cameraPoseFor(run(live(), 5), 'vader').position).toEqual(pose.position);
  });
  it('kneels through his own eyes on C, and stands Piett to attention on the mark', () => {
    const first = cameraPoseFor(toggleView(live()), 'vader');
    expect(first.mode).toBe('first-person-kneel');
    expect(first.position[1]).toBeCloseTo(PIT.y + 1.18, 5);
    expect(toggleView(toggleView(live())).view).toBe('third');
    const piett = cameraPoseFor(live({ ...battle, who: 'piett' }), 'piett');
    expect(piett).toMatchObject({ mode: 'attention', fov: 50 });
    expect(piett.position[1]).toBeCloseTo(PIT.y + 1.62, 2);
  });
  it('starts through his eyes where he stands on the mark, so the cut is a move and not a jump', () => {
    const pose = cameraPoseFor(toggleView(createTransmission()), 'vader');
    expect(pose.position[0]).toBe(PALPATINE_PAD.stand.x);
    expect(pose.position[1]).toBeCloseTo(PIT.y + 1.89, 5);
    expect(weightsOf(createTransmission()).kneelProgress).toBe(0);
  });
});

describe('the Emperor’s clips under the lines', () => {
  it('idles as the beam comes up and while another speaks, and speaks his own lines', () => {
    expect(emperorClipOf(createTransmission())).toBe('idle');
    expect(emperorClipOf(beginTransmission(createTransmission(), battle))).toBe('idle');
    let s = live();
    const seen = new Set();
    for (let t = 0; t < 20 && speakingOf(s); t += 0.1) {
      const line = speakingOf(s);
      const clip = emperorClipOf(s);
      seen.add(clip);
      if (line.by !== 'emperor' || line.progress >= 1) expect(clip).toBe('idle');
      else expect(clip).toBe(s.granted ? 'command' : 'speak');
      s = run(s, 0.1);
    }
    expect(seen.has('speak')).toBe(true);
  });
  it('commands through an answer that grants an order, and speaks through one that grants none', () => {
    const at = (s) => {
      for (let t = 0; t < 30; t += 0.05) {
        const line = speakingOf(s);
        if (line?.by === 'emperor' && line.progress < 1) return emperorClipOf(s);
        s = run(s, 0.05);
      }
      return null;
    };
    const granting = { ...battle, shieldsPct: 95 };
    const asked = BRANCHES.vader.map((c) => chooseBranch(live(granting), c.id)).filter((x) => x.phase === 'active' && !x.leaving);
    const gave = asked.find((x) => x.granted);
    const refused = asked.find((x) => !x.granted);
    expect(gave, 'some answer grants an order').toBeTruthy();
    expect(at(gave)).toBe('command');
    if (refused) expect(at(refused)).toBe('speak');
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

describe('the flicker, the scan lines and less motion', () => {
  it('flickers slower than three flashes a second, by no more than a tenth and a bit of the light', () => {
    expect(FLICKER.hz).toBeLessThanOrEqual(2);
    expect(FLICKER.depth).toBeLessThanOrEqual(0.12);
    expect(SCAN.hz).toBeLessThan(3);
    let lo = 1;
    let hi = 0;
    const peaks = [];
    const dt = 1 / 240;
    for (let t = dt; t < 60; t += dt) {
      const f = flickerOf(t);
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
      if (f > flickerOf(t - dt) && f >= flickerOf(t + dt)) peaks.push(t);
    }
    expect(hi - lo).toBeLessThanOrEqual(FLICKER.depth + 1e-9);
    expect(hi).toBeLessThanOrEqual(1);
    // never three bright peaks in any one second
    for (let i = 0; i + 2 < peaks.length; i++) expect(peaks[i + 2] - peaks[i]).toBeGreaterThan(1);
  });
  it('is the one flicker the drawing reads, through a whole call', () => {
    let s = beginTransmission(createTransmission(), battle);
    for (let i = 0; i < 300; i++) {
      s = stepTransmission(s, 1 / 30);
      expect(s.weights.flicker).toBeGreaterThanOrEqual(1 - FLICKER.depth - 1e-9);
      expect(s.weights.flicker).toBeLessThanOrEqual(1);
    }
    expect(weightsOf(createTransmission()).flicker).toBe(1);
  });
  it('holds the beam, the figure and the lamp steady for a visitor who asks for less motion', () => {
    let s = beginTransmission(createTransmission({ still: true }), battle);
    expect(s.still).toBe(true);
    expect(beginTransmission(createTransmission(), { ...battle, still: true }).still).toBe(true);
    for (let i = 0; i < 600; i++) {
      s = stepTransmission(s, 1 / 30);
      expect(s.weights).toMatchObject({ flicker: 1, jitter: 0, scanRate: 0 });
    }
    expect(s.phase).toBe('active');
    s = run(endTransmission(s), CLOSE + 0.1);
    expect(s.still).toBe(true);
  });
});
