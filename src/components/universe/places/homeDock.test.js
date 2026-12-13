import { describe, expect, it } from 'vitest';
import { HOP, STEP, createBlink, createStep, fillDistance, hopOf } from './homeDock';
import { SCREEN } from './homePlan';

const DT = 1 / 60;

describe('the walk to a home station’s screen', () => {
  it('fills the view with the screen, whichever of its sides meets the view first', () => {
    const wide = fillDistance(SCREEN, { fov: 60, aspect: 16 / 9 });
    const t = Math.tan(Math.PI / 6);
    // (a 16:10 screen in a 16:9 view: its width meets the view's sides first, its top and bottom a little past)
    expect(wide).toBeCloseTo(SCREEN.w / 2 / (t * (16 / 9)) / 1.01, 5);
    // (in a square view, its height)
    const square = fillDistance(SCREEN, { fov: 60, aspect: 1 });
    expect(square).toBeCloseTo(SCREEN.h / 2 / t / 1.01, 5);
    expect(square).toBeGreaterThan(wide);
  });

  it('steers along the way, point by point, then turns to the screen and says it is there', () => {
    const step = createStep();
    step.start([
      { x: 0, z: -2, room: 'hall' },
      { x: 0, z: -6, room: 'screen' },
    ]);
    const body = { x: 0, z: 0 };
    let yaw = Math.PI / 2;
    let there = false;
    for (let i = 0; i < 600 && !there; i++) {
      const go = step.steer(body, yaw, DT);
      yaw = go.yaw;
      body.x += go.dir.x * 4 * DT;
      body.z += go.dir.z * 4 * DT;
      there = go.there;
    }
    expect(there).toBe(true);
    expect(Math.hypot(body.x, body.z + 6)).toBeLessThan(STEP.arrive);
    expect(Math.abs(yaw)).toBeLessThan(0.03);
    step.cancel();
    expect(step.on).toBe(false);
    expect(step.steer(body, yaw, DT).dir).toEqual({ x: 0, z: 0 });
  });

  it('brings the camera from where it was to square on the screen, its top at the view’s top', () => {
    const step = createStep();
    const from = { pos: [3, 2, 10], look: [0, 2, 0] };
    const cam = { fov: 60, aspect: 16 / 9 };
    expect(step.dollyView(from, 0, cam).pos).toEqual(from.pos);
    const end = step.dollyView(from, 1, cam, { x: 0, y: SCREEN.y, z: -40 });
    const dist = fillDistance(SCREEN, cam);
    expect(end.pos[0]).toBeCloseTo(0);
    expect(end.pos[2]).toBeCloseTo(-40 + dist);
    expect(end.look[2]).toBeCloseTo(-40);
    const half = dist * Math.tan(Math.PI / 6);
    expect(end.pos[1] + half).toBeCloseTo(Math.max(SCREEN.y + SCREEN.h / 2, SCREEN.y + half));
  });
});

describe('the long way cut short', () => {
  const WAY = [
    { x: 0, z: 0, room: 'bay', door: 'bay-lobby' },
    { x: 0, z: -8, room: 'lobby', door: 'lobby-hall' },
    { x: 0, z: -40, room: 'hall', door: 'hall-screen' },
    { x: 0, z: -44.7, room: 'screen' },
  ];

  it('puts you a few steps short of the screen room’s door, facing it, and walks the rest', () => {
    const hop = hopOf(WAY, { x: 11, z: 11, room: 'bay' }, 'screen');
    expect(hop.at).toMatchObject({ x: 0, room: 'hall' });
    expect(hop.at.z).toBeCloseTo(-40 + HOP.lead);
    // (facing −z, down the hall to the door: the walker's yaw, forward (−sin, −cos))
    expect(Math.abs(hop.at.yaw)).toBeCloseTo(0);
    expect(hop.rest).toEqual(WAY.slice(2));
  });

  it('lets a walk short enough to watch be walked', () => {
    expect(hopOf(WAY.slice(2), { x: 0, z: -30, room: 'hall' }, 'screen')).toBeNull();
    expect(hopOf(WAY.slice(3), { x: 0, z: -41, room: 'screen' }, 'screen')).toBeNull();
    expect(hopOf([], { x: 0, z: 0, room: 'bay' }, 'screen')).toBeNull();
  });
});

describe('the blink', () => {
  it('goes to black, makes its cut once on the first black frame, and comes back', () => {
    const blink = createBlink();
    let cuts = 0;
    const seen = [];
    blink.start(() => cuts++);
    expect(blink.on).toBe(true);
    for (let i = 0; i < 120 && blink.on; i++) {
      blink.step(DT);
      seen.push(blink.mesh.material.opacity);
      // (the frame the cut is made in is drawn all black)
      if (cuts === 1 && seen.filter((a) => a === 1).length === 0) throw new Error('cut before black');
    }
    expect(cuts).toBe(1);
    expect(blink.on).toBe(false);
    expect(blink.mesh.visible).toBe(false);
    expect(Math.max(...seen)).toBe(1);
    // (a third of a second, give or take a frame, not a fade to remember)
    expect(seen.length * DT).toBeLessThan(HOP.out + HOP.hold + HOP.in + 2 * DT);
    blink.dispose();
  });

  it('cuts in a long frame without ever showing the cut', () => {
    const blink = createBlink();
    let cuts = 0;
    blink.start(() => cuts++);
    // (a long frame counts a tenth of a second at most: not yet black, nothing cut)
    blink.step(1);
    expect(cuts).toBe(0);
    expect(blink.mesh.material.opacity).toBeLessThan(1);
    blink.step(1);
    expect(cuts).toBe(1);
    expect(blink.mesh.material.opacity).toBe(1);
    blink.cancel();
    expect(blink.on).toBe(false);
    expect(blink.mesh.visible).toBe(false);
    blink.dispose();
  });
});
