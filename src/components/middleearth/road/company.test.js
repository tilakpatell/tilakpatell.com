import { describe, expect, it } from 'vitest';
import { createCompany } from './company';
import { CHEER, HAIL, NEAR, SIDE } from './riders.rules';

const here = { stage: 'bree', index: 2, local: 50 };
const row = (id, z, more = {}) => ({ id, name: id, x: SIDE, z, face: 0, moving: false, at: 1000, ...more });
function stage(list = []) {
  const told = [];
  const posed = [];
  const drawn = [];
  const room = { list: () => list, pose: (h, flags) => posed.push({ h, flags }) };
  const company = createCompany({ riders: { update: (l, local) => drawn.push({ ids: l.map((p) => p.id), local }) }, tell: (type, data) => told.push([type, data]) });
  return { told, posed, drawn, room, company };
}

describe('the company of riders', () => {
  it('says where you are and draws who is there, each step', () => {
    const s = stage([row('Sam', 60)]);
    s.company.step(s.room, here, 2, 1 / 60);
    expect(s.posed[0]).toEqual({ h: { x: SIDE, z: 50, face: 0, speed: 2 }, flags: { area: 'bree' } });
    expect(s.drawn[0]).toEqual({ ids: ['Sam'], local: 50 });
  });

  it('draws no one, and says nothing, with no room', () => {
    const s = stage();
    s.company.step(null, here, 0, 1 / 60);
    expect(s.drawn[0].ids).toEqual([]);
    expect(s.told).toEqual([]);
    expect(s.company.hail()).toBe(false);
  });

  it('names who rides with you as they come near and go', () => {
    const list = [row('Sam', 50 + NEAR + 5)];
    const s = stage(list);
    s.company.step(s.room, here, 0, 0.1);
    expect(s.told).toEqual([]);
    list[0].z = 52;
    s.company.step(s.room, here, 0, 0.1);
    s.company.step(s.room, here, 0, 0.1);
    expect(s.told).toEqual([['company', { text: 'Riding with Sam' }]]);
    list[0].z = 50 + NEAR + 5;
    s.company.step(s.room, here, 0, 0.1);
    expect(s.told.at(-1)).toEqual(['company', { text: '' }]);
  });

  it('raises a hail to whoever is in the stage, on the step, and not again at once', () => {
    const s = stage([row('Sam', 60)]);
    s.company.step(s.room, here, 0, 0.5);
    expect(s.company.hail()).toBe(true);
    expect(s.told.at(-1)).toEqual(['hail', { to: 1 }]);
    s.company.step(s.room, here, 0, 0.5);
    expect(s.posed.at(-1).flags).toEqual({ area: 'bree', emote: [HAIL.id, 0.5] });
    expect(s.company.hail()).toBe(false);
    for (let i = 0; i < 8; i++) s.company.step(s.room, here, 0, 0.5);
    expect(s.company.hail()).toBe(true);
  });

  it('cheers a deed done, for the others', () => {
    const s = stage([row('Sam', 60)]);
    s.company.step(s.room, here, 0, 0.5);
    s.company.cheer();
    s.company.step(s.room, here, 0, 0.2);
    expect(s.posed.at(-1).flags.emote).toEqual([CHEER.id, 0.2]);
  });

  it('tells the page who hails you, once', () => {
    const list = [row('Sam', 60, { emote: { id: HAIL.id, age: 0.1 } })];
    const s = stage(list);
    s.company.step(s.room, here, 0, 0.1);
    s.company.step(s.room, here, 0, 0.1);
    expect(s.told.filter(([type]) => type === 'hailed')).toEqual([['hailed', { name: 'Sam' }]]);
  });
});
