import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../director';
import { SIDES } from '../sides';
import { createExistingPlay } from './playExisting';
import * as PLAYERS from './players';
import { createSceneEvents } from './sceneEvents';

// Every kind of event the director has is played, and by one player only:
// the scene's events with every player the scene hands them (the existing
// events' and each one events/players.js lends), made over fakes, as the
// scene makes them. Nothing is started: only what each says it plays.

const nothing = () => {};
const deps = () => ({
  group: new THREE.Group(),
  state: () => ({ clock: 0, kind: 'falcon', ship: null }),
  side: () => SIDES.starwars,
  emit: nothing,
  note: nothing,
  deed: nothing,
  burn: nothing,
  hurt: nothing,
  later: nothing,
  prepare: nothing,
  solids: () => [],
  remover: () => null,
  small: false,
  reduced: false,
});

describe('every event, played', () => {
  it('is the thirty-two kinds of the director’s table, each played by exactly one player', () => {
    const players = Object.entries(PLAYERS)
      .filter(([name, make]) => /^create\w+Play$/.test(name) && typeof make === 'function')
      .map(([, make]) => make(deps()));
    const play = createExistingPlay(deps());
    const events = createSceneEvents({ play, players, state: () => ({ clock: 0, kind: 'falcon' }), side: () => SIDES.starwars });

    const ids = Object.keys(EVENTS).sort();
    expect(ids).toHaveLength(32);
    expect([...events.debug.kinds()].sort()).toEqual(ids);
    for (const id of ids) {
      const by = [play, ...players].filter((p) => p.kinds.includes(id));
      expect(by, id).toHaveLength(1);
    }
    events.dispose();
  });
});
