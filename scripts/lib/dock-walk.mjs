/* global window, document */
// What a browser does at a generated station, through the universe's debug
// hook (__universeDebug.dock): park in front of the nearest station's mouth in
// a sector, and walk its inside toward a point, by whichever hands are given
// (keys, a controller, a finger), turned onto the point as it goes (the look's
// own turn, as a mouse or the right stick would). scripts/dock-check.mjs and
// perf-probe.mjs's dock journey walk with it.
//
//   SECTOR                                  a sector's side in map units (lib/space/address.js's)
//   PAD_SCRIPT                              for context.addInitScript: a standard controller that is
//                                           always there (navigator.getGamepads), held by window.__checkPad
//   parkAtStation(page, sector, until) → station   { id, name, model, size, at, mouth }, parked by its mouth
//   dockNow(page) → __universeDebug.dock.now()
//   handsFor(page, input) → { walk(on), press(what) }   input 'keys' | 'pad' | 'touch'; what 'board' | 'view' |
//                                           'back' (a dialog shut: Esc, B, its close button), 'menu' (the flight menu shut:
//                                           Esc, Start, its close button); the keys and a controller
//                                           also 'next' and 'pick' (along a dialog's buttons, and one pressed: Tab and
//                                           Enter, the D-pad's down and A), where a finger taps the button itself
//   walkTo(page, hands, to, secs, near?, done?) → where you are when it stops (within `near` of `to`,
//     `done(now)`, or `secs` of the wall's time gone: a frame drawn in software is slow); held up on
//     the way, it steps aside, one side then the other (STUCK), and walks on at the point
//   doorOf(me, a, b) → the door between rooms a and b
//   across(me, a, b, out?) → [a point in a, a point in b], `out` metres either side of their door, on the
//     line through it: walked to in turn, room a to room b

export const SECTOR = 120000;
// held up: no nearer by `by` metres in `ms` of the wall's time (a frame drawn in software is slow), then
// a step aside `aside` ms long, longer each other try
export const STUCK = Object.freeze({ by: 0.3, ms: 4000, aside: 1500 });

// (the buttons in the standard mapping's order: A 0, B 1, X 2, Y 3, …; games/pad.js reads it)
export const PAD_SCRIPT = () => {
  window.__checkPad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const pad = {
    id: 'dock-check pad',
    index: 0,
    connected: true,
    mapping: 'standard',
    get timestamp() {
      return performance.now();
    },
    get axes() {
      return window.__checkPad.axes;
    },
    get buttons() {
      return window.__checkPad.buttons;
    },
  };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] });
};

const BUTTON = { board: 2, view: 3, back: 1, next: 13, pick: 0, menu: 9 }; // X what E does, Y the view (universe/footInput.js's FOOT_PRESSES), B shuts a dialog, the D-pad's down and A go along its buttons and press one (places/padFocus.js), Start the menu
const KEY = { board: 'e', view: 'p', back: 'Escape', next: 'Tab', pick: 'Enter', menu: 'Escape' };
const TAP = { board: '.universe-out', view: '.universe-view', back: '.stall-dialog .close-btn', menu: '.hud-pause-close:visible, .hud-pause-resume:visible, .hangar-panel .universe-settings-close' }; // (the flight menu's way back: its cross on a phone, its foot's Back on a tablet and a desktop, pause.css)

export const dockNow = (page) => page.evaluate(() => window.__universeDebug.dock.now());

export async function parkAtStation(page, sector, until) {
  await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), sector.map((v) => v * SECTOR));
  if (!(await until(() => window.__universeDebug.places.stations().length > 0, null, 120000))) throw new Error('no station loaded');
  const st = (await page.evaluate(() => window.__universeDebug.places.stations()))[0];
  // in front of its mouth, inside where docking holds (reach 1.5 × size, + 4 + 2), nose on the mouth
  const off = 1.5 * st.size + 5;
  const at = [0, 1, 2].map((i) => st.at[i] + st.mouth.face[i] * off);
  const heading = Math.atan2(st.mouth.face[0], st.mouth.face[2]);
  await page.evaluate(([x, y, z, h]) => window.__universeDebug.teleport(x, y, z, h, 0), [...at, heading]);
  await page.evaluate(() => window.__universeDebug.dock.want());
  if (!(await until(() => Boolean(window.__universeDebug.dock.able()), null, 60000))) throw new Error('never parked by a station with a bay');
  return st;
}

export function handsFor(page, input) {
  if (input === 'pad') {
    const set = (fn, arg) => page.evaluate(fn, arg);
    return {
      walk: (on) => set((v) => (window.__checkPad.axes[1] = v), on ? -1 : 0),
      async press(what) {
        await set((i) => Object.assign(window.__checkPad.buttons[i], { pressed: true, value: 1 }), BUTTON[what]);
        await page.waitForTimeout(500); // (held over a few frames: the press is read on a frame)
        await set((i) => Object.assign(window.__checkPad.buttons[i], { pressed: false, value: 0 }), BUTTON[what]);
      },
    };
  }
  if (input === 'touch') {
    // a finger on the left of the screen, pushed up: the touch stick (scene.js's drag on a touch screen)
    let cdp = null;
    const at = async () => page.evaluate(() => {
      const r = document.querySelector('.universe-map canvas').getBoundingClientRect();
      return [r.left + r.width * 0.22, r.top + r.height * 0.55];
    });
    return {
      async walk(on) {
        cdp ??= await page.context().newCDPSession(page);
        const [x, y] = await at();
        if (!on) return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
        for (let k = 1; k <= 4; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 40 * k, id: 1 }] });
      },
      // (on foot the quiet HUD keeps the View away till a touch wakes the thumbs for 4 s, quiet.css's
      // data-awake: a tap on the screen first, as a hand would, then the button's, sent as touches
      // straight after it, since a check's tap waits two frames to see it still, and a frame drawn
      // in software can outlast the wake)
      async press(what) {
        if (what !== 'view') return page.tap(TAP[what]);
        cdp ??= await page.context().newCDPSession(page);
        const [x, y] = await at();
        const [bx, by] = await page.evaluate((sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        }, TAP[what]);
        for (const [px, py] of [[x, y - 200], [bx, by]]) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py, id: 2 }] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
      },
    };
  }
  return {
    walk: (on) => (on ? page.keyboard.down('w') : page.keyboard.up('w')),
    press: (what) => page.keyboard.press(KEY[what]),
  };
}

export async function walkTo(page, hands, to, secs, near = 1.2, done = null) {
  await hands.walk(true);
  const t0 = Date.now();
  // (held up, no nearer by STUCK.by in STUCK.ms, as against a stall's crates across the line: a step
  // aside as a hand would take, to one side and then the other, each longer, then on at the point)
  const turnTo = async (me, want) => page.evaluate((dx) => window.__universeDebug.dock.turn(dx, 0), Math.atan2(Math.sin(me.yaw - want), Math.cos(me.yaw - want)));
  let best = Infinity;
  let since = Date.now();
  let asides = 0;
  try {
    while (Date.now() - t0 < secs * 1000) {
      const now = await dockNow(page);
      const me = now.me;
      if (!me) break;
      const d = Math.hypot(to.x - me.x, to.z - me.z);
      if (d < near || done?.(now)) break;
      const want = Math.atan2(-(to.x - me.x), -(to.z - me.z));
      if (d < best - STUCK.by) [best, since] = [d, Date.now()];
      else if (Date.now() - since > STUCK.ms) {
        const aside = want + (asides % 2 ? -1 : 1) * (Math.PI / 2);
        const until = Date.now() + STUCK.aside * (1 + Math.floor(asides / 2));
        while (Date.now() < until) {
          await turnTo((await dockNow(page)).me ?? me, aside);
          await page.waitForTimeout(150);
        }
        asides++;
        [best, since] = [Infinity, Date.now()];
        continue;
      }
      await turnTo(me, want);
      await page.waitForTimeout(150);
    }
  } finally {
    await hands.walk(false);
  }
  return (await dockNow(page)).me;
}

export const doorOf = (me, a, b) => me.layout.doors.find((x) => [x.a, x.b].includes(a) && [x.a, x.b].includes(b));

export function across(me, a, b, out = 2.5) {
  const door = doorOf(me, a, b);
  const { box } = me.layout.rooms.find((r) => r.id === b);
  // (a door in one of b's walls along x is gone through along z, and the other way)
  const alongZ = Math.min(Math.abs(door.z - box.z0), Math.abs(door.z - box.z1)) < Math.min(Math.abs(door.x - box.x0), Math.abs(door.x - box.x1));
  const s = alongZ ? Math.sign((box.z0 + box.z1) / 2 - door.z) : Math.sign((box.x0 + box.x1) / 2 - door.x);
  return alongZ
    ? [{ x: door.x, z: door.z - s * out }, { x: door.x, z: door.z + s * out }]
    : [{ x: door.x - s * out, z: door.z }, { x: door.x + s * out, z: door.z }];
}

