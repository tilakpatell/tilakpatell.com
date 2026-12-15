import { describe, expect, it } from 'vitest';
import { createShip } from '../../../lib/capital/orders';
import { consoleText } from './console';
import { courseFrom, helmRows, sameCourse, THROTTLE_RATE } from './helmRules';
import { connWords, whyWords } from './words';

describe('the helm’s hands', () => {
  it('springs the wheel back and leaves the lever where it was', () => {
    const held = courseFrom({ yaw: 0, pitch: 0, throttle: 0.5 }, { yaw: 1, pitch: -1, throttle: 0 }, 0.1);
    expect(held).toEqual({ yaw: 1, pitch: -1, throttle: 0.5 });
    expect(courseFrom(held, {}, 0.1)).toEqual({ yaw: 0, pitch: 0, throttle: 0.5 });
  });

  it('moves the throttle at its rate, between stop and full', () => {
    let c = { yaw: 0, pitch: 0, throttle: 0 };
    c = courseFrom(c, { throttle: 1 }, 1);
    expect(c.throttle).toBeCloseTo(THROTTLE_RATE, 9);
    for (let i = 0; i < 10; i++) c = courseFrom(c, { throttle: 1 }, 1);
    expect(c.throttle).toBe(1);
    for (let i = 0; i < 10; i++) c = courseFrom(c, { throttle: -1 }, 1);
    expect(c.throttle).toBe(0);
  });

  it('knows a course that has not changed, so no order is given for it', () => {
    const c = { yaw: 0, pitch: 0, throttle: 0.4 };
    expect(sameCourse(c, courseFrom(c, {}, 0.016))).toBe(true);
    expect(sameCourse(c, courseFrom(c, { yaw: 0.5 }, 0.016))).toBe(false);
  });

  it('reads the ship on its console: heading, speed, turn and throttle', () => {
    const ship = { ...createShip({ length: 1600 }), motion: { yawRate: -0.02, pitchRate: 0, speed: 110 }, course: { yaw: -1, pitch: 0, throttle: 0.5 } };
    const rows = helmRows(ship, { at: [0, 0, 0], yaw: -Math.PI / 2, pitch: 0 });
    expect(rows.map((r) => r.value)).toEqual(['270°', '110 m/s', '−1.1°/s', '50%']);
    expect(rows[1].bar).toBeCloseTo(0.5, 9);
  });

  it('draws the console again only when what it says changes', () => {
    const a = consoleText({ title: 'Helm', rows: [{ label: 'Speed', value: '10 m/s', bar: 0.101 }] });
    expect(consoleText({ title: 'Helm', rows: [{ label: 'Speed', value: '10 m/s', bar: 0.104 }] })).toBe(a);
    expect(consoleText({ title: 'Helm', rows: [{ label: 'Speed', value: '11 m/s', bar: 0.104 }] })).not.toBe(a);
  });

  it('says a refusal in the station’s words, and who has the ship', () => {
    expect(whyWords('away')).toBe('You are out: the officer has the ship');
    expect(whyWords(null)).toBe('');
    expect(whyWords('something new')).toBe('Order refused');
    expect(connWords('player', { by: 'player' })).toBe('You have the helm');
    expect(connWords('ship', { by: 'player' })).toBe('The officer has the ship');
  });
});
