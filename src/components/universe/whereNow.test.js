import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWhere } from './whereNow';

const label = (at) => `Fighting at ${at.join(', ')}`; // (the scene passes farFights.js's fightLabel)
const fakes = (more = {}) => ({
  state: { ship: { x: 1, y: 2, z: 3, heading: 0.5, speed: 4, pitch: 0.1 }, at: 'marvel', jump: null, auto: null, then: null, crash: null, interdicted: false, hyperAt: null, stats: {}, fights: [{ id: 'f1', at: [10, 20, 30], label: 'Fighting near Okonkwo' }, { id: 'f2', at: [0, 0, 0] }], spaceT: 1234 },
  wall: () => 100,
  onFoot: () => false,
  pilots: { chart: [{ id: 'p', name: 'Ace', x: 5, y: 600, z: 7, mode: 'blip', ally: false }] },
  traffic: { chart: [{ id: 3, kind: 'freighter', x: 1, y: 2, z: 3 }] },
  places: { here: () => ({ id: 'E:1,0:3', place: 'system' }), docked: () => null },
  events: { running: () => [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', at: [7, 8, 9], big: true, from: [0, 0, 0] }], cameFrom: () => null },
  holder: () => ({ id: 'empire', name: 'The Galactic Empire', side: 'starwars', lawful: true, own: false }),
  label,
  ...more,
});

describe('where(), for the nav map', () => {
  it('says where the ship is and what is round it, every field as the scene had it, pilots and traffic in 3D', () => {
    expect(createWhere(fakes())()).toEqual({
      ship: { x: 1, y: 2, z: 3, heading: 0.5, speed: 4 },
      at: 'marvel',
      going: null,
      foot: false,
      crashed: false,
      interdicted: false,
      hyper: { ready: true, wait: 0, why: null },
      pilots: [{ id: 'p', name: 'Ace', x: 5, y: 600, z: 7 }],
      farFights: [
        { id: 'f1', x: 10, y: 20, z: 30, label: 'Fighting near Okonkwo' },
        { id: 'f2', x: 0, y: 0, z: 0, label: 'Fighting at 0, 0, 0' },
      ],
      place: 'E:1,0:3',
      docked: null,
      t: 1234,
      events: [{ id: 'flare:1', kind: 'flare', name: 'Solar flare', x: 7, y: 8, z: 9, big: true }],
      holder: { id: 'empire', name: 'The Galactic Empire', side: 'starwars' },
      cameFrom: null,
      traffic: [{ id: 3, kind: 'freighter', x: 1, y: 2, z: 3 }],
      generated: [],
      ore: [],
      pod: null,
      wake: null,
      hunters: [],
      law: null,
    });
  });

  it('hands on the rich fields scanned round the ship from its dep, read at each ask', () => {
    let rows = [{ id: 'E:1,0:f3', name: 'Ost Belt · rich', type: 'Asteroid field', at: [1, 2, 3] }];
    const where = createWhere(fakes({ ore: () => rows }));
    expect(where().ore).toEqual(rows);
    rows = null;
    expect(where().ore).toEqual([]);
  });

  it('hands on the hunters after you, each at its height, and nothing that isn’t one', () => {
    const targets = [{ id: 7, at: { x: 1, y: 2, z: 3 }, faction: 'pirates', hp: 3 }, { id: 8, at: [4, 5, 6] }, { at: [0, 0, 0] }, { id: 9 }];
    expect(createWhere(fakes({ hunters: () => targets }))().hunters).toEqual([
      { id: 7, x: 1, y: 2, z: 3, faction: 'pirates' },
      { id: 8, x: 4, y: 5, z: 6, faction: null },
    ]);
  });
  it('hands on the Maw’s wake, read at each ask', () => {
    const wake = { path: [[0, 0, 0], [300, 0, 0]], r: 2160 };
    expect(createWhere(fakes({ wake: () => wake }))().wake).toBe(wake);
  });
  it('hands on what the law has on you where the ship is, read at each ask', () => {
    let law = { stars: 2, bounty: 450, lawless: false, elsewhere: [] };
    const where = createWhere(fakes({ law: () => law }));
    expect(where().law).toBe(law);
    law = null;
    expect(where().law).toBeNull();
  });

  // (main's generated planets on the nav map: places/planetsAround.js, the scene's, which reaches the generator)
  it('hands on the generated planets round the ship from its dep, read at each ask, and none without one', () => {
    let rows = [{ id: 'E:1,0:0:0', name: 'Ost', at: [1, 2, 3], color: '#88aa66', tags: ['surveyed'] }];
    const where = createWhere(fakes({ generated: () => rows }));
    expect(where().generated).toEqual(rows);
    rows = [];
    expect(where().generated).toEqual([]);
    expect(createWhere(fakes({ generated: () => null }))().generated).toEqual([]);
  });

  it('says where it’s going and how: a jump, super speed, or on through a portal', () => {
    const w = (s) => createWhere(fakes({ state: { ...fakes().state, ...s } }))().going;
    expect(w({ jump: { id: 'veil' } })).toEqual({ id: 'veil', drive: 'hyper' });
    expect(w({ auto: { id: 'veil', od: 3 } })).toEqual({ id: 'veil', drive: 'super' });
    expect(w({ auto: { id: 'rmportal', od: 1 }, then: { id: 'squanch' } })).toEqual({ id: 'squanch', drive: 'cruise', via: 'rmportal' });
  });

  it('says the hyperdrive is charging, by the wall’s clock and the ship’s own recharge, or held while interdicted', () => {
    const w = (s) => createWhere(fakes({ state: { ...fakes().state, ...s } }))().hyper;
    expect(w({ hyperAt: 99, stats: { jump: 1 } }).ready).toBe(false);
    expect(w({ hyperAt: 99, stats: { jump: 1 } }).why).toBe('charging');
    expect(w({ interdicted: true })).toEqual({ ready: false, wait: 0, why: 'interdicted' });
  });

  it('has no ship, traffic or holder when there are none, and reads the holder as it is now', () => {
    let holder = null;
    const where = createWhere(fakes({ state: { ...fakes().state, ship: null }, traffic: null, holder: () => holder }));
    expect(where()).toMatchObject({ ship: null, traffic: [], holder: null });
    expect(where()).not.toHaveProperty('front'); // (the crew's war has no front on the map now)
    holder = { id: 'rebels', name: 'The Rebellion', side: 'starwars' };
    expect(where()).toMatchObject({ holder: { id: 'rebels' } });
  });

  it('reads the ship, the traffic and the pilots as they are at each ask, not as they were made', () => {
    const state = { ...fakes().state };
    const traffic = { chart: [] };
    const pilots = { chart: [] };
    const where = createWhere(fakes({ state, traffic, pilots }));
    expect(where()).toMatchObject({ traffic: [], pilots: [] });
    state.ship = { x: 9, y: 8, z: 7, heading: 0, speed: 0 };
    traffic.chart = [{ id: 1, kind: 'tie', x: 0, y: 0, z: 0 }];
    pilots.chart = [{ id: 'q', name: 'Bo', x: 1, y: 2, z: 3 }];
    expect(where()).toMatchObject({ ship: { x: 9 }, traffic: [{ id: 1 }], pilots: [{ id: 'q', y: 2 }] });
  });

  it('labels a fight with no label of its own by the dep, and is empty without one', () => {
    expect(createWhere(fakes({ label: undefined }))().farFights[1].label).toBe('');
  });

  it('marks where you came in from far away, as the events keep it, and is whole with no places or events', () => {
    const came = { id: 'wormhole:1', name: 'A wormhole', at: [4, 5, 6], key: 'E:0,0' };
    expect(createWhere(fakes({ events: { running: () => [], cameFrom: () => came } }))().cameFrom).toEqual(came);
    expect(createWhere(fakes({ places: null, events: null }))()).toMatchObject({ place: null, docked: null, events: [], cameFrom: null });
  });

  it('stays on the pure side: no three.js, and not farFights.js, which imports it', () => {
    expect(readFileSync(new URL('./whereNow.js', import.meta.url), 'utf8')).not.toMatch(/from ['"](three|\.\/farFights)['"]/);
  });
});
