import { describe, expect, it } from 'vitest';
import { GLOSSARY, journey, namesOf, promptKey, summarise } from './journey.mjs';

describe('journey and summarise', () => {
  it('count the inputs, the reads, the dismissals and the screens, in order', () => {
    const j = journey('parked-to-inside', { t: 0, frame: 0 });
    j.state('parked', { t: 0, frame: 0 });
    j.input('E', { t: 100, frame: 2 });
    j.read('home-way', { t: 200, frame: 4 });
    j.idle(true, { t: 1000, frame: 10 });
    j.state('lift', { t: 1500, frame: 15 });
    j.idle(false, { t: 6000, frame: 70 });
    j.dismiss('bay-film', { t: 6100, frame: 71 });
    j.state('inside', { t: 7000, frame: 80 });
    const s = summarise(j.end({ t: 7000, frame: 80 }));
    expect(s).toMatchObject({ name: 'parked-to-inside', inputs: 1, reads: 1, dismissals: 1, states: ['parked', 'lift', 'inside'], frames: 80, secs: 7, idleSecs: 5, idleFrames: 60 });
    expect(s.keys).toEqual(['E']);
  });

  it('closes an idle still open at the end', () => {
    const j = journey('x', { t: 0, frame: 0 });
    j.idle(true, { t: 2000, frame: 20 });
    expect(summarise(j.end({ t: 5000, frame: 50 }))).toMatchObject({ idleSecs: 3, idleFrames: 30 });
  });

  it('ignores an idle started twice and one ended that never began', () => {
    const j = journey('x', { t: 0, frame: 0 });
    j.idle(false, { t: 100, frame: 1 });
    j.idle(true, { t: 1000, frame: 10 });
    j.idle(true, { t: 1500, frame: 15 });
    j.idle(false, { t: 2000, frame: 20 });
    expect(summarise(j.end({ t: 3000, frame: 30 }))).toMatchObject({ idleSecs: 1, idleFrames: 10 });
  });

  it('writes a dead end and a key that lies', () => {
    const j = journey('x', { t: 0, frame: 0 });
    j.deadEnd('lift-held', 'no visible way on or out');
    j.lie('own-stall', { shown: 'Esc', works: false });
    const s = summarise(j.end({ t: 10, frame: 1 }));
    expect(s.deadEnds).toEqual([{ state: 'lift-held', why: 'no visible way on or out' }]);
    expect(s.lies).toEqual([{ state: 'own-stall', shown: 'Esc', works: false }]);
  });
});

describe('namesOf', () => {
  it('finds each word for a station’s place, by its family of words', () => {
    expect(GLOSSARY.map((g) => g.id)).toEqual(['station', 'dock', 'bay', 'hangar', 'port']);
    const found = namesOf(['Docked at Kessel Port', 'E Dock · Hangar bay', 'Leave the station', 'Stations of the home system']);
    expect(found).toEqual({ station: 2, dock: 2, bay: 1, hangar: 1, port: 1 });
  });

  it('counts a word once a text, and nothing in a longer word', () => {
    expect(namesOf(['bay bay', 'Bayonet', 'transport', 'portal'])).toEqual({ bay: 1 });
  });
});

describe('promptKey', () => {
  it('reads the key a prompt shows first, and whether it is first', () => {
    expect(promptKey([{ kbd: true, text: 'E' }, { kbd: false, text: 'Go in · Burger Mart' }])).toEqual({ key: 'E', first: true });
    expect(promptKey([{ kbd: false, text: 'Press' }, { kbd: true, text: 'R' }, { kbd: false, text: 'to read' }])).toEqual({ key: 'R', first: false });
    expect(promptKey([{ kbd: false, text: 'Tap to land' }])).toEqual({ key: null, first: false });
  });
});
