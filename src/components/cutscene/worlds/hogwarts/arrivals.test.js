import { describe, expect, it } from 'vitest';
import { cameraAt, shipAt } from '../../../../lib/cutscene/shot';
import { LIFT as SHIP_LIFT } from '../../../../lib/three/filmShip';
import { ANCHORS_C, groundAt, openingPose } from '../../../hogwarts/shared/cutscene';
import { PITCH_AT, seatsOf, towersAt } from '../../../hogwarts/world/grounds/pitch';
import { ARRIVALS, FROM, LIFT, PITCH, REST, dustAt, scarAt, shakeAt, smokeAt, trackAt } from './arrivals';

const FPS = 24;
const frames = (film) => Array.from({ length: Math.round((film.seconds - film.from) * FPS) }, (_, i) => film.from + i / FPS);
const floor = (p) => Math.max(groundAt(p[0], p[2]), ANCHORS_C.water);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const unit = (a) => a.map((v) => v / Math.hypot(...a));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// where a point falls in the camera’s picture, −1 … 1 across each way when in it (16:9)
function inPicture(cam, p) {
  const back = unit(sub(cam.at, cam.look));
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const d = sub(p, cam.at);
  const depth = -dot(d, back);
  const h = Math.tan(((cam.fov / 2) * Math.PI) / 180);
  return { depth, x: dot(d, right) / depth / (h * (16 / 9)), y: dot(d, up) / depth / h };
}

// the pitch’s six stands (the middle of each one’s tiers; their spires’ points 30.5 m over the grass)
// and the towers between them, on the grounds
const [c, sn] = [Math.cos(PITCH_AT.yaw), Math.sin(PITCH_AT.yaw)];
const onGrounds = ([x, z]) => [PITCH_AT.at[0] + x * c + z * sn, PITCH_AT.at[2] - x * sn + z * c];
const rows = seatsOf();
const STANDS = Array.from({ length: rows.length / 4 }, (_, k) => {
  const own = rows.slice(k * 4, k * 4 + 4);
  const mid = [0, 2].map((i) => own.reduce((sum, r) => sum + (r.from[i] + r.to[i]) / 2, 0) / own.length);
  return onGrounds(mid);
});
const TOWERS = towersAt().map((t) => t.at);
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[1]);

// the hull’s middle, from the model’s origin
const middle = (s) => [s.at[0], s.at[1] + 4.8, s.at[2]];

describe('Hogwarts’ arrival films', () => {
  it('both are the twelve seconds of the films they replace, drawn from the cloud on', () => {
    for (const film of Object.values(ARRIVALS)) {
      expect(film.seconds).toBe(12);
      expect(film.from).toBe(FROM);
      expect(Math.round(film.from * FPS)).toBe(66);
    }
  });

  it('end on the world’s own first frame for a later visit, still', () => {
    const pose = openingPose();
    for (const film of Object.values(ARRIVALS)) {
      const last = cameraAt(film, film.seconds - 1 / FPS);
      last.at.forEach((v, i) => expect(v).toBeCloseTo(pose.at[i], 3));
      last.look.forEach((v, i) => expect(v).toBeCloseTo(pose.look[i], 3));
      expect(last.fov).toBeCloseTo(pose.fov, 3);
      // (and comes to it: the last frames barely move)
      expect(dist(cameraAt(film, film.seconds - 3 / FPS).at, last.at)).toBeLessThan(0.3);
    }
  });

  it('turn, pitch and roll the ship no faster than 1.5 rad/s, but in the crash’s bounce off the blow', () => {
    for (const film of Object.values(ARRIVALS)) {
      let was = shipAt(film, FROM);
      for (let i = Math.round(FROM * 24) + 1; i < 288; i++) {
        const t = i / 24;
        const s = shipAt(film, t);
        const bounce = film.crashed && t > film.crashed.at && t < film.crashed.at + 0.4;
        if (!bounce) for (const k of ['heading', 'pitch', 'bank']) expect(Math.abs(s[k] - was[k]) * 24, `${film.id} ${k} at ${t.toFixed(3)}`).toBeLessThan(1.5);
        was = s;
      }
    }
  });

  it('keep the ship’s lift and the film ship’s the same', () => {
    expect(LIFT).toBe(SHIP_LIFT);
  });

  it('set the Falcon down on its gear on the flat of the pitch, its nose to the castle', () => {
    const film = ARRIVALS.smooth;
    for (const t of [9.2, 10, 11.9]) {
      const s = shipAt(film, t);
      s.at.forEach((v, i) => expect(v).toBeCloseTo(REST[i], 3));
      expect(s.heading).toBeCloseTo(Math.PI / 2, 3);
      expect(trackAt(film.gear, t)).toBe(1);
    }
    for (const [dx, dz] of [[-18, -13], [18, 13], [0, 0]]) expect(groundAt(REST[0] + dx, REST[2] + dz)).toBeCloseTo(PITCH.ground, 1);
    // (its gear down before it touches)
    expect(trackAt(film.gear, 8.9)).toBe(1);
  });

  it('keep the ship clear of the ground till it lands, or till the crash’s blow', () => {
    for (const film of Object.values(ARRIVALS)) {
      const down = film.crashed ? film.crashed.at - 0.02 : 9.1;
      for (const t of frames(film).filter((x) => x < down)) {
        const s = shipAt(film, t);
        // (the gear’s feet, as far as it is down, else the keel)
        const gear = trackAt(film.gear, t);
        const low = gear > 0 ? s.at[1] - gear * LIFT : s.at[1] + 0.93;
        expect(low, `${film.id} at ${t.toFixed(2)}`).toBeGreaterThan(floor(s.at) - 0.05);
      }
    }
  });

  it('bring the crash down at the blow its sound has, 8.25 s in, and stop it on the pitch', () => {
    const film = ARRIVALS.crash;
    const hit = shipAt(film, film.crashed.at);
    expect(hit.at[1] + 0.93).toBeLessThan(PITCH.ground + 0.2);
    expect(shipAt(film, film.crashed.at - 0.3).at[1] + 0.93).toBeGreaterThan(PITCH.ground + 1.5);
    const still = shipAt(film, 11);
    still.at.forEach((v, i) => expect(v).toBeCloseTo(film.crashed.rest[i], 3));
    expect(groundAt(still.at[0], still.at[2])).toBeCloseTo(PITCH.ground, 1);
  });

  it('keep the camera over the ground and out of the ship', () => {
    for (const film of Object.values(ARRIVALS)) {
      for (const t of frames(film)) {
        const cam = cameraAt(film, t);
        expect(cam.at[1] - floor(cam.at), `${film.id} at ${t.toFixed(2)}`).toBeGreaterThan(1.2);
        expect(dist(cam.at, middle(shipAt(film, t))), `${film.id} at ${t.toFixed(2)}`).toBeGreaterThan(24);
      }
    }
  });

  it('keep the camera and the ship clear of the pitch’s stands and towers', () => {
    for (const film of Object.values(ARRIVALS)) {
      for (const t of frames(film)) {
        const cam = cameraAt(film, t).at;
        const s0 = shipAt(film, t);
        const ship = middle(s0);
        const at = `${film.id} at ${t.toFixed(2)}`;
        for (const s of STANDS) {
          if (cam[1] < PITCH.ground + 33) expect(Math.min(...STANDS.map((q) => flat(cam, q))), at).toBeGreaterThan(14);
          // (within reach of a stand, the keel over its spire’s point)
          if (flat(ship, s) < 30) expect(s0.at[1] + 0.93, at).toBeGreaterThan(PITCH.ground + 32);
        }
        for (const q of TOWERS) {
          if (cam[1] < PITCH.ground + 24) expect(flat(cam, q), at).toBeGreaterThan(8);
          if (ship[1] < PITCH.ground + 28) expect(flat(ship, q), at).toBeGreaterThan(18);
        }
      }
    }
  });

  it('keep the ship in the picture from the cloud to the landing', () => {
    for (const film of Object.values(ARRIVALS)) {
      const end = film.crashed ? film.crashed.still : 9.4;
      for (const t of frames(film).filter((x) => x > 3.4 && x < end)) {
        const p = inPicture(cameraAt(film, t), middle(shipAt(film, t)));
        expect(p.depth, `${film.id} at ${t.toFixed(2)}`).toBeGreaterThan(0);
        expect(Math.abs(p.x), `${film.id} at ${t.toFixed(2)}`).toBeLessThan(0.75);
        expect(Math.abs(p.y), `${film.id} at ${t.toFixed(2)}`).toBeLessThan(0.75);
      }
    }
  });

  it('leave the ship out of the picture at the end, as the world has no ship', () => {
    for (const film of Object.values(ARRIVALS)) {
      const s = shipAt(film, film.seconds);
      expect(inPicture(cameraAt(film, film.seconds - 1 / FPS), middle(s)).depth).toBeLessThan(0);
    }
  });

  it('smoke, dust, a furrow and a shake only in the crash, each the same every time', () => {
    const { smooth, crash } = ARRIVALS;
    for (const t of [4, 8.5, 10]) {
      expect(smokeAt(smooth, t)).toEqual([]);
      expect(dustAt(smooth, t)).toEqual([]);
      expect(scarAt(smooth, t)).toBeNull();
      expect(shakeAt(smooth, t)).toEqual([0, 0, 0]);
    }
    expect(dustAt(crash, 8.2)).toEqual([]);
    expect(scarAt(crash, 8.2)).toBeNull();
    expect(dustAt(crash, 9).length).toBeGreaterThan(0);
    expect(smokeAt(crash, 6)).toEqual(smokeAt(crash, 6));
    expect(smokeAt(crash, 6).length).toBeGreaterThan(5);
    const scar = scarAt(crash, 11);
    expect(dist(scar.from, scar.to)).toBeGreaterThan(30);
    expect(Math.hypot(...shakeAt(crash, 8.3))).toBeGreaterThan(0.2);
    expect(Math.hypot(...shakeAt(crash, 11))).toBeLessThan(0.05);
  });
});
