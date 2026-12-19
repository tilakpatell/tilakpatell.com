import { describe, expect, it } from 'vitest';
import { actionsOf } from '../../lib/input/actions';
import { BRANCHES } from './palpatineLines';
import { PALPATINE_KEYS } from './palpatineRules';
import { DEFAULT_CAPS } from './crewDialogue';
import { DECKS } from './liftCar';
import { ANSWER_KEYS, FORCE_KEYS, PALPATINE_CODES, TOUR_MODES, bindingsOf, dispatch, modeOf } from './tourKeys';
import { POWER_KEYS } from './tour';

const codes = (mode, opts) => bindingsOf(mode, opts).flatMap((r) => r.codes.map((c) => (r.shift ? `Shift+${c}` : c)));

describe('the tour’s keys, by mode', () => {
  it('makes every mode’s table with no key bound twice in it', () => {
    for (const mode of TOUR_MODES) {
      const all = codes(mode);
      expect(new Set(all).size, mode).toBe(all.length);
    }
    for (const who of ['vader', 'piett']) {
      const all = codes('palpatine', { who });
      expect(new Set(all).size, who).toBe(all.length);
    }
  });
  it('gives the Force its six keys where nothing else is bound to them, and nowhere else', () => {
    expect(POWER_KEYS).toBe(FORCE_KEYS);
    for (const mode of TOUR_MODES) {
      for (const [code, power] of Object.entries(FORCE_KEYS)) {
        const got = dispatch(mode, code);
        if (mode === 'walk' || mode === 'lift') expect(got, `${mode} ${code}`).toEqual({ action: 'power', kind: 'press', arg: power });
        else expect(got?.action, `${mode} ${code}`).not.toBe('power');
      }
    }
  });
  it('hands the Emperor’s call its choices on the Force’s own letters, mode-gated: no power is cast from a call', () => {
    for (const who of ['vader', 'piett']) {
      for (const c of BRANCHES[who]) {
        expect(dispatch('palpatine', `Key${c.key}`, { who }), `${who} ${c.key}`).toEqual({ action: 'choose', kind: 'press', arg: c.id });
        if (c.alt !== 'Esc') expect(dispatch('palpatine', `Digit${c.alt}`, { who })).toEqual({ action: 'choose', kind: 'press', arg: c.id });
      }
      expect(PALPATINE_CODES(who).map((c) => c.id)).toEqual(BRANCHES[who].map((c) => c.id));
    }
    expect(dispatch('palpatine', `Key${PALPATINE_KEYS.view}`)).toMatchObject({ action: 'view' });
    expect(dispatch('palpatine', 'Escape')).toMatchObject({ action: 'end' });
    // (nothing of the walk reaches a call: no step, no door, no plan)
    for (const code of ['KeyW', 'KeyA', 'KeyH', 'KeyM', 'KeyV', 'KeyO', 'Space']) expect(dispatch('palpatine', code), code).toBeNull();
  });
  it('reads the helm, the duel, a sortie, a talk and the walk from the site’s one table of the hands', () => {
    const keysOf = (fight, id) => actionsOf(fight).find((a) => a.id === id).keys;
    for (const code of keysOf('helm', 'wheelLeft')) expect(dispatch('helm', code)).toMatchObject({ action: 'steer', kind: 'hold' });
    for (const code of keysOf('helm', 'ground')) expect(dispatch('helm', code)).toMatchObject({ action: 'ground' });
    expect(dispatch('helm', 'Digit1')).toEqual({ action: 'attack', kind: 'press', arg: 'broadside' });
    for (const code of keysOf('duel', 'strike')) expect(dispatch('duel', code)).toMatchObject({ action: 'strike' });
    expect(dispatch('duel', 'Digit7')).toMatchObject({ action: 'form', arg: 7 });
    for (const code of keysOf('sortie', 'boost')) expect(dispatch('sortie', code)).toMatchObject({ action: 'boost' });
    for (const code of keysOf('foot', 'view')) expect(dispatch('walk', code)).toMatchObject({ action: 'view' });
    for (const code of keysOf('helm', 'part')) expect(dispatch('helm', code)).toMatchObject({ action: 'part' });
    for (const code of keysOf('foot', 'act')) expect(dispatch('walk', code)).toMatchObject({ action: 'enter' });
    for (const code of keysOf('foot', 'forward')) expect(dispatch('walk', code)).toMatchObject({ action: 'move', kind: 'hold' });
  });
  it('tells a digit from Shift and a digit: an attack at the helm, a wing launched', () => {
    expect(dispatch('helm', 'Digit2')).toMatchObject({ action: 'attack', arg: 'ionBarrage' });
    expect(dispatch('helm', 'Digit2', { shift: true })).toMatchObject({ action: 'wing', arg: 'interceptors' });
    expect(dispatch('walk', 'Digit1')).toBeNull();
    expect(dispatch('walk', 'Digit1', { shift: true })).toMatchObject({ action: 'wing', arg: 'fighters' });
    // (1–4 ride the turbolift decks in lift mode only, leaving helm/duel/palpatine digits untouched)
    expect(dispatch('lift', 'Digit1')).toEqual({ action: 'ride', kind: 'press', arg: 'command' });
    expect(dispatch('lift', 'Digit4')).toEqual({ action: 'ride', kind: 'press', arg: 'flight' });
    expect(dispatch('lift', 'Numpad2')).toEqual({ action: 'ride', kind: 'press', arg: 'battery' });
    // (Shift held with a walk's key still walks)
    expect(dispatch('walk', 'KeyW', { shift: true })).toMatchObject({ action: 'move' });
  });
  it('knows no mode or key it was not given', () => {
    expect(dispatch('flying', 'KeyW')).toBeNull();
    expect(dispatch('walk', 'KeyK')).toBeNull();
    expect(dispatch('walk', null)).toBeNull();
    expect(() => bindingsOf('flying')).toThrow(/no mode/);
  });
  it('reads the mode from the tour’s state, the call first', () => {
    expect(modeOf({ room: 'bridge' })).toBe('walk');
    expect(modeOf({ room: 'bridge', helm: true })).toBe('helm');
    expect(modeOf({ room: 'bridge', holo: true })).toBe('holo-rts');
    expect(modeOf({ room: 'bridge', call: true, holo: true })).toBe('palpatine');
    expect(modeOf({ room: 'lift' })).toBe('lift');
    expect(modeOf({ room: 'sortie' })).toBe('sortie');
    expect(modeOf({ room: 'training', duel: true })).toBe('duel');
    expect(modeOf({ room: 'bridge', talk: true })).toBe('npc-focus');
  });

  it('gives a held focus the crew’s own letters, G, R, F and Q, and keeps P, E, V, Escape and every digit off them', () => {
    expect(ANSWER_KEYS).toEqual({ KeyG: 1, KeyR: 2, KeyF: 3, KeyQ: 4 });
    expect(Object.values(DEFAULT_CAPS)).toEqual(['G', 'R', 'F', 'Q']);
    for (const [code, n] of Object.entries(ANSWER_KEYS)) expect(dispatch('npc-focus', code), code).toEqual({ action: 'answer', kind: 'press', arg: n });
    // (the walk's own presses still stand in a held focus, the Force's alone held back)
    expect(dispatch('npc-focus', 'KeyP')).toMatchObject({ action: 'view' });
    expect(dispatch('npc-focus', 'KeyE')).toMatchObject({ action: 'enter' });
    expect(dispatch('npc-focus', 'KeyV')).toMatchObject({ action: 'swap' });
    expect(dispatch('npc-focus', 'Escape')).toMatchObject({ action: 'menu' });
    expect(dispatch('npc-focus', 'KeyW')).toMatchObject({ action: 'move' });
    for (const code of ['KeyX', 'KeyC']) expect(dispatch('npc-focus', code), code).toBeNull();
    for (const n of [1, 2, 3, 4]) expect(dispatch('npc-focus', `Digit${n}`), n).toBeNull();
    // (and no letter of theirs is the view, a door or the lift in any walk)
    for (const code of Object.keys(ANSWER_KEYS)) for (const mode of ['walk', 'lift']) expect(dispatch(mode, code)?.action, `${mode} ${code}`).toBe('power');
  });
  it('makes P the view on foot and in the car, and the target’s next gun at the helm and the plot', () => {
    expect(dispatch('walk', 'KeyP')).toMatchObject({ action: 'view' });
    expect(dispatch('lift', 'KeyP')).toMatchObject({ action: 'view' });
    expect(dispatch('helm', 'KeyP')).toMatchObject({ action: 'part' });
    expect(dispatch('holo-rts', 'KeyP')).toMatchObject({ action: 'part' });
    expect(dispatch('palpatine', 'KeyP')).toBeNull();
  });
  it('rides the car to its four decks on 1 to 4, top down, and nowhere else on foot', () => {
    DECKS.forEach(({ deck }, i) => expect(dispatch('lift', `Digit${i + 1}`)).toEqual({ action: 'ride', kind: 'press', arg: deck }));
    expect(DECKS).toHaveLength(4);
    expect(dispatch('walk', 'Digit2')).toBeNull();
    expect(dispatch('helm', 'Digit2')).toMatchObject({ action: 'attack' });
  });
});

