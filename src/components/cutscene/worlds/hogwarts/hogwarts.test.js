import { afterEach, describe, expect, it } from 'vitest';
import { cameraAt, shipAt, shipFade, shipInCamera } from '../../../../lib/cutscene/shot';
import { pathOf } from '../../../../lib/cutscene/clock';
import { validateScript } from '../../../../lib/cutscene/script';
import { ANCHORS_C, SPAWN, arrivalShot, groundAt, landsInArrival, migrate, openingPose, stationAt } from '../../../hogwarts/shared/cutscene';
import script from './script';
import { CLIPS } from './shots';
import { firstVisitOf, scriptFor } from '../index';

const near = (a, b) => {
  expect(a).toHaveLength(b.length);
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// samples every 50 ms of a clip, ends included
const times = (clip) => Array.from({ length: Math.round(clip.seconds * 20) + 1 }, (_, i) => i / 20);
const lastKey = (clip) => clip.camera.at(-1);

describe('Hogwarts’ dive script', () => {
  it('Hogwarts’ dive script is sound', () => {
    expect(validateScript(script)).toEqual([]);
  });

  it('its lawn outro ends on the world’s opening pose', () => {
    const { at, look, fov } = lastKey(CLIPS['dive-lawn']);
    const pose = openingPose();
    near(at, pose.at);
    near(look, pose.look);
    expect(fov).toBeCloseTo(pose.fov, 6);
  });

  it('its station outro ends on the arrival’s first shot', () => {
    const { at, look, fov } = lastKey(CLIPS['dive-station']);
    const shot = arrivalShot();
    near(at, shot.at);
    near(look, shot.look);
    expect(fov).toBeCloseTo(shot.fov, 6);
  });

  it('offers the choice 1 s in for 2 s, the towers by default, on the map’s keys', () => {
    const { choice } = script.ways.dive;
    expect([choice.at, choice.window, choice.fallback]).toEqual([1, 2, 'towers']);
    expect(choice.options.map((o) => [o.id, o.clip, o.pad, o.words])).toEqual([
      ['towers', 'dive-towers', 'left', 'Over the towers'],
      ['water', 'dive-water', 'right', 'Down to the water'],
    ]);
    expect(choice.options[0].key).toEqual(['ArrowLeft', 'a', 'A']);
    expect(choice.options[1].key).toEqual(['ArrowRight', 'd', 'D']);
  });

  it('has the clips’ lengths the design gives, each with three to six keys', () => {
    expect(Object.fromEntries(Object.values(CLIPS).map((c) => [c.id, c.seconds]))).toEqual({
      'dive-in': 3,
      'dive-towers': 3,
      'dive-water': 3,
      'dive-hold': 4,
      'dive-station': 3.5,
      'dive-lawn': 3.5,
    });
    for (const c of Object.values(CLIPS)) {
      expect(c.camera.length).toBeGreaterThanOrEqual(3);
      expect(c.camera.length).toBeLessThanOrEqual(6);
      expect(c.ship.length).toBeGreaterThanOrEqual(3);
      expect(c.ship.length).toBeLessThanOrEqual(6);
    }
  });

  it('reads as a path of about eleven seconds on either visit', () => {
    for (const firstVisit of [true, false]) {
      const p = pathOf(script, 'dive', { firstVisit });
      const s = (id) => CLIPS[id].seconds;
      expect(s(p.first) + s(p.choice.options[0].clip) + s(p.outro)).toBeCloseTo(9.5, 6);
      expect(p.outro).toBe(firstVisit ? 'dive-station' : 'dive-lawn');
    }
  });

  it('keeps the ship ahead of the camera and in its frame while it shows', () => {
    for (const clip of Object.values(CLIPS)) {
      for (const t of times(clip)) {
        if (shipFade(clip, t) < 0.05) continue;
        const { position: p } = shipInCamera(clip, t);
        const half = Math.tan((cameraAt(clip, t).fov / 2) * (Math.PI / 180));
        expect(p[2], `${clip.id} at ${t}`).toBeLessThan(-8);
        expect(Math.abs(p[0]) / -p[2], `${clip.id} at ${t}`).toBeLessThan(half);
        expect(Math.abs(p[1]) / -p[2], `${clip.id} at ${t}`).toBeLessThan(half);
      }
    }
  });

  it('keeps the ship clear of the crown, the castle’s middle and the boats’ way', () => {
    const route = ANCHORS_C.route.map(([x, z]) => [x, ANCHORS_C.water, z]);
    for (const clip of Object.values(CLIPS)) {
      for (const t of times(clip)) {
        const { at } = shipAt(clip, t);
        expect(dist(at, ANCHORS_C.crown), `${clip.id} at ${t} by the crown`).toBeGreaterThan(30);
        expect(dist(at, ANCHORS_C.middle), `${clip.id} at ${t} by the castle`).toBeGreaterThan(30);
        for (const r of route) expect(dist(at, r), `${clip.id} at ${t} by the boats`).toBeGreaterThan(4);
      }
    }
  });

  it('keeps the ship and the camera above the ground and the water, but for the landing and the cut', () => {
    for (const clip of Object.values(CLIPS)) {
      for (const t of times(clip)) {
        // (the station clip’s camera from its cut on is in the arrival’s own set, far below the grounds)
        if (clip.id === 'dive-station' && t >= 3) continue;
        const floor = (p) => Math.max(groundAt(p[0], p[2]), ANCHORS_C.water);
        const { at } = shipAt(clip, t);
        const landing = clip.id === 'dive-lawn' && t > 3;
        expect(at[1] - floor(at), `${clip.id} ship at ${t}`).toBeGreaterThan(landing ? 0.5 : 3);
        const cam = cameraAt(clip, t).at;
        expect(cam[1] - floor(cam), `${clip.id} camera at ${t}`).toBeGreaterThan(1);
      }
    }
  });

  it('stands the camera on Hogsmeade’s platform as the arrival’s first shot does, with the ship by it, before the cut', () => {
    const station = stationAt();
    const clip = CLIPS['dive-station'];
    const shot = arrivalShot();
    const key = clip.camera.find((k) => k.t === 2.8);
    near(key.at, shot.at.map((v, i) => v + station[i]));
    near(key.look, shot.look.map((v, i) => v + station[i]));
    expect(key.fov).toBe(shot.fov);
    expect(dist(shipAt(clip, 2.8).at, station)).toBeLessThan(15);
  });

  it('cuts the station clip to the arrival’s first shot by 3.1 s and holds it to the end', () => {
    const clip = CLIPS['dive-station'];
    const cut = clip.camera.find((k) => k.cut);
    expect(cut.t).toBeLessThanOrEqual(3.1);
    near(cameraAt(clip, cut.t - 0.01).at, clip.camera.find((k) => k.t === 2.8).at);
    for (const t of [cut.t, 3.3, clip.seconds]) near(cameraAt(clip, t).at, arrivalShot().at);
  });

  it('sets the ship down on the lawn beyond the camera', () => {
    const lawn = CLIPS['dive-lawn'];
    const end = shipAt(lawn, lawn.seconds).at;
    expect(Math.hypot(end[0] - SPAWN.at[0], end[2] - SPAWN.at[1])).toBeLessThan(12);
    expect(end[1] - groundAt(end[0], end[2])).toBeLessThan(2);
    expect(lawn.ground).toBeCloseTo(groundAt(end[0], end[2]), 1);
  });

  it('ends the towers and the water on the pose the hold begins on', () => {
    for (const id of ['dive-towers', 'dive-water']) {
      near(CLIPS[id].camera.at(-1).at, CLIPS['dive-hold'].camera[0].at);
      near(CLIPS[id].ship.at(-1).at, CLIPS['dive-hold'].ship[0].at);
    }
  });

  it('fades the ship into the steam over 0.8 s, gone by the cut, and off the lawn', () => {
    const station = CLIPS['dive-station'];
    const cut = station.camera.find((k) => k.cut);
    expect(shipFade(station, cut.t - 0.8)).toBe(1);
    expect(shipFade(station, cut.t)).toBe(0);
    const lawn = CLIPS['dive-lawn'];
    expect(shipFade(lawn, 0)).toBe(1);
    expect(shipFade(lawn, lawn.seconds)).toBe(0);
  });
});

describe('the registry', () => {
  const saved = globalThis.window;
  afterEach(() => {
    globalThis.window = saved;
  });
  const store = (value) => {
    globalThis.window = { localStorage: { getItem: () => (value === undefined ? null : JSON.stringify(value)) } };
  };

  it('has Hogwarts’ script for /hogwarts, and none for a place without one', async () => {
    expect(scriptFor('/elsewhere')).toBeNull();
    expect(await scriptFor('/hogwarts')).toBe(script);
  });

  it('takes a visit to Hogwarts for the first when its save has not begun, enveloped or bare', () => {
    store(undefined);
    expect(firstVisitOf('hogwarts')()).toBe(true);
    store({ v: 1, data: { landed: 1700000000000 } });
    expect(firstVisitOf('hogwarts')()).toBe(false);
    store({ arrived: 1 });
    expect(firstVisitOf('hogwarts')()).toBe(false);
    store({ v: 1, data: { house: 'ravenclaw' } });
    expect(firstVisitOf('hogwarts')()).toBe(false);
  });

  it('decides as the world does: an old save is migrated first, a wrapped one is its data', () => {
    // (raw saves as they may be stored: version 0, missing the fields the blank fills, or null)
    for (const old of [undefined, null, {}, { house: null }, { arrived: 1 }, { landed: 1 }, { house: 'ravenclaw' }, { wand: { wood: 'elm' } }]) {
      store(old);
      expect(firstVisitOf('hogwarts')()).toBe(landsInArrival(migrate(old ?? null)));
    }
    for (const data of [{}, { arrived: 2 }, { landed: 5, house: null }, { house: 'gryffindor' }]) {
      store({ v: 1, data });
      expect(firstVisitOf('hogwarts')()).toBe(landsInArrival(data));
    }
  });
});
