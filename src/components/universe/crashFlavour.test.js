import { describe, expect, it } from 'vitest';
import { ATLAS, CELL, CELLS, CHUNK_PROPS, COUNT, FLAVOURS, MOTION, bodyFlavour, cellRect, drift, flavourOf, ringFlavour } from './crashFlavour';
import { BODIES } from './layout';
import { byId } from './universes';

const HEX = /^#[0-9a-f]{6}$/i;
const valid = (fl) => {
  expect(fl.solid || fl.glow).toBeTruthy();
  for (const k of [fl.solid, fl.glow].filter(Boolean)) expect(CELLS).toContain(MOTION[k]?.cell ?? k);
  if (fl.solid) expect(fl.tints.solid.length).toBeGreaterThan(0);
  if (fl.glow) expect(fl.tints.glow.length).toBeGreaterThan(0);
  for (const t of [...fl.tints.solid, ...fl.tints.glow]) expect(t).toMatch(HEX);
  expect(fl.count.solid).toBeLessThanOrEqual(COUNT.solid);
  expect(fl.count.glow).toBeLessThanOrEqual(COUNT.glow);
  // (a glowing kind is drawn as light, a solid one lit: each in its own pool)
  if (fl.solid) expect(MOTION[fl.solid].glow).toBe(false);
  if (fl.glow) expect(MOTION[fl.glow].glow).toBe(true);
};

describe('the sheet', () => {
  it('has a cell for every kind, each its own, inside the sheet', () => {
    expect(CELLS).toHaveLength(ATLAS.cols * ATLAS.rows);
    const seen = new Set();
    for (const k of CELLS) {
      const r = cellRect(k);
      expect(r.u1 - r.u0).toBeCloseTo(1 / ATLAS.cols, 12);
      expect(r.v1 - r.v0).toBeCloseTo(1 / ATLAS.rows, 12);
      for (const v of [r.u0, r.u1, r.v0, r.v1]) expect(v >= 0 && v <= 1).toBe(true);
      seen.add(`${r.u0},${r.v0}`);
    }
    expect(seen.size).toBe(CELLS.length);
    // (the first row is the top of the texture)
    expect(cellRect('paper').v1).toBe(1);
    expect(CELL.glass).toBe(15);
  });

  it('moves every kind by numbers that make sense', () => {
    for (const k of CELLS) {
      const mo = MOTION[k];
      expect(mo).toBeTruthy();
      for (const [a, b] of [mo.spin, mo.size, mo.life, mo.speed]) expect(b).toBeGreaterThanOrEqual(a);
      expect(mo.drag).toBeGreaterThan(0);
      expect(mo.fall).toBeGreaterThanOrEqual(0);
    }
    // (embers rise off the fire; paper and feathers hang longer than rock)
    expect(MOTION.ember.rise).toBeGreaterThan(MOTION.ember.fall);
    expect(MOTION.paper.life[1]).toBeGreaterThan(MOTION.rubble.life[1]);
    expect(MOTION.feather.flutter).toBeGreaterThan(0);
  });

  it('draws a model kind from a cell of the sheet till its model comes', () => {
    for (const [k, mo] of Object.entries(MOTION)) {
      expect(CELLS).toContain(mo.cell ?? k);
      if (mo.prop) expect(CHUNK_PROPS).toContain(mo.prop);
    }
    // (the Meshy models made for these: scripts/meshy-universe.mjs)
    for (const p of ['note', 'doubloon', 'energon', 'blueshard', 'gem', 'concrete']) expect(CHUNK_PROPS).toContain(p);
    // (a flat thing stays a picture: paper, leaves and feathers have no model)
    for (const k of ['paper', 'leaf', 'feather']) expect(MOTION[k].prop).toBeNull();
  });
});

describe('each place its own', () => {
  it('gives every planet and station a flavour, the sun and the gate none', () => {
    for (const id of BODIES) {
      if (byId(id).portal) expect(flavourOf(id)).toBeNull();
      else valid(flavourOf(id));
    }
    expect(flavourOf('sun')).toBeNull();
    expect(flavourOf(null)).toBeNull();
  });

  it('throws up what each is made of', () => {
    expect(flavourOf('office').solid).toBe('paper');
    expect(flavourOf('music').solid).toBe('note');
    expect(flavourOf('middleearth').glow).toBe('ember');
    expect(flavourOf('transformers').glow).toBe('energon');
    expect(flavourOf('marvel').tints.glow).toHaveLength(6); // (the six Stones)
    expect(flavourOf('gaming').solid).toBe('pixel');
    expect(flavourOf('caribbean').solid).toBe('coin');
    expect(flavourOf('potter').solid).toBe('feather');
    // (Rick's sector's planets, his goo)
    expect(flavourOf('squanch')).toBe(FLAVOURS.rickmorty);
    expect(flavourOf('resume').solid).toBe('paper');
    expect(flavourOf('terminal').solid).toBe('pixel');
  });

  it('gives a generated body and a ring theirs', () => {
    valid(bodyFlavour({ giant: true, colour: '#c08050' }));
    valid(bodyFlavour({ colour: '#706050' }));
    expect(bodyFlavour({ colour: '#706050' }).tints.solid[0]).toBe('#706050');
    valid(ringFlavour('generated', ['#aabbcc']));
    valid(ringFlavour('dust'));
    expect(ringFlavour('music')).toBe(FLAVOURS.music);
  });
});

describe('drift', () => {
  it('lands in the same place at any frame rate', () => {
    for (const fps of [24, 30, 60, 144, 240]) {
      let s = [0, 2.5];
      for (let i = 0; i < fps; i++) s = drift(s[0], s[1], -0.6, 1.8, 1 / fps);
      const one = drift(0, 2.5, -0.6, 1.8, 1);
      expect(s[0]).toBeCloseTo(one[0], 10);
      expect(s[1]).toBeCloseTo(one[1], 10);
    }
  });

  it('settles at the pull over the drag, and is plain falling with none', () => {
    const [, v] = drift(0, 5, -1, 2, 60);
    expect(v).toBeCloseTo(-0.5, 9);
    const [x, w] = drift(1, 2, -4, 0, 0.5);
    expect(x).toBeCloseTo(1 + 1 - 0.5, 12);
    expect(w).toBeCloseTo(0, 12);
  });
});
