// The terrain worker picks a safe berth on the same field the pilot walks.
// All that crosses back is the berth. The flight reads the two paths by
// elapsed time, ending on the chase with the ship parked or the fighter free.
import { HULLS } from '../../../../data/hulls.js';
import { holdHeight, settle, siteFor } from '../../../../lib/land/flight/bigHull.js';
import { LAUNCH, launchAt } from '../../../../lib/land/flight/launch.js';
import { LAND } from '../../../../lib/land/flight/touchdown.js';

// The measured half beam is 485.1 m on the Imperial model. Check dry land
// under the whole hull and its margin at the same spacing as a hold.
export const CAPITAL = { length: HULLS.destroyer.metres, beam: 970.2, step: 25 };
const fighter = { length: HULLS.tie.metres };
const AFTER_DROP = Math.sqrt(2 * (LAUNCH.height + fighter.length * 0.6 + LAUNCH.clear) / LAUNCH.g);
const LAUNCH_T = LAUNCH.hold + Math.min(AFTER_DROP, LAUNCH.drop) + LAUNCH.away;
const SET_T = 9;
const ease = (x) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};
const mix = (a, b, k) => a + (b - a) * k;

export function arrivalSite(mode, landing, heightAt, water = null, places = []) {
  const [x, z] = landing?.start ?? [0, 0];
  const around = { x, z, heading: landing?.yaw ?? 0 };
  const level = water?.level ?? -Infinity;
  if (mode === 'setdown') {
    const dry = (x, z) => {
      // An outpost or a ruin on otherwise level ground also rules it out.
      for (const { at, r } of places) {
        if (at && (x - at[0]) ** 2 + (z - at[1]) ** 2 < ((r ?? 0) + CAPITAL.step) ** 2) return NaN;
      }
      const h = heightAt(x, z);
      return h >= level + LAND.dry ? h : NaN;
    };
    const site = siteFor(dry, around, CAPITAL);
    if (site) return { mode, ...site };
  }
  const keel = holdHeight((x, z) => Math.max(level, heightAt(x, z)), around, CAPITAL);
  return Number.isFinite(keel) ? { mode: 'hover', ...around, keel } : null;
}

// Camera offsets in the hull's frame. A wide view of the held ship cuts
// under its ventral bay as the clamps let go. From there the eye stays
// below the bay, easing in behind the fighter as the engines light.
function offset(ship, side, up, back) {
  const s = Math.sin(ship.yaw), c = Math.cos(ship.yaw);
  return [ship.x + c * side + s * back, ship.y + up, ship.z - s * side + c * back];
}

function released(site, t) {
  const f = launchAt(t, site, fighter);
  const k = ease((t - LAUNCH.hold - AFTER_DROP) / LAUNCH.away);
  const pitch = f.pitch * (1 - k);
  const ship = { x: f.x, z: f.z, y: f.y, yaw: f.heading, pitch, roll: 0, speed: mix(f.speed, LAND.speed, k), vy: Math.sin(pitch) * f.speed, engines: f.engines };
  const fall = ease((t - LAUNCH.hold) / AFTER_DROP);
  const wide = t < LAUNCH.hold;
  const camera = wide
    ? { at: offset(ship, 1700 - 110 * t, -230, 1310), look: offset(ship, 0, 40, -LAUNCH.bay), fov: 52 }
    : { at: offset(ship, (15 + 10 * fall) * (1 - k), mix(-14 + 13 * fall, 7 * 0.72, k), mix(22 - 6 * fall, 26 * 0.72, k)), look: offset(ship, 0, 2, -40 * k), fov: mix(52, 62, k) };
  return { ship, camera, beat: f.phase };
}

// Condense the long last few hundred metres to the arrival's nine seconds.
// The eye moves round the stern onto the true-size chase as the keel rests.
function setting(site, t, chase) {
  const p = t / SET_T;
  const lower = settle(140 * p, site.ground + 320, site.ground);
  const k = ease(p);
  const ship = { capital: true, x: site.x, z: site.z, y: lower.keel + LAND.rest, yaw: site.heading, pitch: 0, roll: 0, speed: 0, vy: -lower.rate };
  const shake = lower.shake * Math.sin(t * 30) * (1 - ease((p - 0.85) / 0.15));
  const camera = {
    at: offset(ship, 1950 * (1 - k), mix(190, chase * 7, k) + shake, mix(850, chase * 26, k)),
    look: offset(ship, 0, mix(110, 2, k), -40 * k),
    fov: mix(48, 62, k),
  };
  return { ship, camera, dust: lower.dust, beat: lower.done ? 'down' : 'set' };
}

export function capitalArrival(site, reduced = false, chase = 120) {
  const down = site.mode === 'setdown';
  const duration = down ? SET_T : LAUNCH_T;
  const read = down ? (t) => setting(site, t, chase) : (t) => released(site, t);
  const final = read(duration);
  const end = { phase: down ? 'down' : 'fly', ship: final.ship };
  const at = (t) => reduced || t >= duration ? final : read(Math.max(0, t));
  return { kind: site.mode, site, T: reduced ? 0 : duration, end, at, hit: [site.x, site.z] };
}

// A hull this long would swing its stern through the ground if it pitched
// up at a fighter's lift height. Rise straight up before the orbital climb.
export function capitalLift(ship) {
  const T = 7;
  return { T, at: (t) => ({ ...ship, y: ship.y + CAPITAL.length * 0.6 * ease(t / T) }) };
}

// Dust rolls away from the edges of the wedge, then disperses after contact.
// Reuse the flight's existing dust pool, with the same colour as a landing.
export function capitalDust(a, t, count) {
  const { ship, dust } = a.at(t);
  const strength = dust * (1 - ease((t - a.T) / 3));
  if (!strength) return [];
  return Array.from({ length: count }, (_, i) => {
    const u = (i + 0.5) / count;
    const age = (t * 0.5 + i * 0.618) % 1;
    const side = (i % 2 ? 1 : -1) * (CAPITAL.beam * 0.5 * u + 140 * age);
    const at = offset(ship, side, a.site.ground - ship.y + 30 * age, (u - 0.5) * CAPITAL.length);
    return { at, size: 75 + age * 100, opacity: strength * 0.55 * Math.sin(age * Math.PI), turn: i * 8 + age, kind: 'dust' };
  });
}
