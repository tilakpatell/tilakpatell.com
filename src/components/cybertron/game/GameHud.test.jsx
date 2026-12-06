import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import GameHud from './GameHud';
import { createSim } from './sim';

// (the Menu's players chip reads what is being played from a hook: none here)
vi.mock('../../../lib/playNote', () => ({ usePlayNote: () => null }));

const still = { moveX: 0, moveZ: 0, run: false, jump: false, throttle: 0, steer: 0, boost: false, fire: false, transform: false, use: false, aimYaw: 0, aimPitch: 0 };
const draw = (sim, over = {}) =>
  renderToStaticMarkup(
    <GameHud
      hud={sim.hud()}
      sim={sim}
      playing
      touch={false}
      first={false}
      toast={null}
      list={false}
      menu={{ players: { available: false, on: false, count: 0, allies: 0, onJoin: () => {} }, lore: { off: '', on: '' }, way: { label: 'Classic site', to: '/' } }}
      yaw={() => 0}
      others={() => null}
      onStick={() => {}}
      press={() => ({})}
      hold={() => ({})}
      onLeave={() => {}}
      onView={() => {}}
      onList={() => {}}
      {...over}
    />,
  );
const IACON = ['hold-gates', 'energon-run', 'wake-metroplex', 'defend-pad'];

describe('Cybertron’s HUD', () => {
  it('is the kit’s frame and parts: the vitals, named, the map and the objective line', () => {
    const html = draw(createSim());
    for (const part of ['class="hud cyw-hud"', 'hud-vitals-block', 'hud-minimap', 'hud-objective', 'hud-menu']) expect(html).toContain(part);
    expect(html).toMatch(/hud-label">Health</);
    expect(html).toMatch(/hud-label">Energon</);
    // nobody to fight, nothing against the clock, on foot: no bars or counts for them
    for (const none of ['cyw-boss', 'cyw-count', 'cyw-timer', 'cyw-boost']) expect(html).not.toContain(none);
  });

  it('with no mission on, says who has one, and points at them', () => {
    const html = draw(createSim());
    expect(html).toContain('Bumblebee has something for you');
    expect(html).toContain('cyw-arrow');
  });

  it('gives the frame somewhere to write a count, a clock, the boost and a boss’s bar when the step has them', () => {
    const run = draw(createSim({ active: 'energon-run', step: 1 }));
    expect(run).toContain('cyw-count');
    expect(run).toContain('cyw-timer');
    // (the numbers are the frame’s to write: none of them is in what React drew)
    expect(run).not.toMatch(/\d+ of 8|\d+ s</);
    const boss = draw(createSim({ done: IACON, active: 'matrix', step: 2 }));
    expect(boss).toMatch(/cyw-boss.*Shockwave/s);
    const truck = createSim();
    for (let f = 0; f < 120; f++) truck.step({ ...still, transform: f === 30 }, 1 / 60); // (on his feet first, then the change)
    expect(truck.player.mode).toBe('vehicle');
    expect(draw(truck)).toMatch(/hud-label">Boost</);
  });

  it('says where a mission is played when it is not here', () => {
    expect(draw(createSim({ area: 'base', active: 'hold-gates', step: 1 }))).toContain('In Iacon · ');
  });

  it('until Play, leaves the screen to the start card: the plate and the Menu, no map or vitals', () => {
    const html = draw(createSim(), { playing: false });
    expect(html).toContain('cyw-plate');
    expect(html).toContain('hud-menu');
    expect(html).not.toContain('hud-minimap');
    expect(html).not.toContain('hud-vitals-block');
  });

  it('on touch, has the stick and a button for everything a key does; Run is Boost in the truck', () => {
    const html = draw(createSim(), { touch: true });
    for (const b of ['Fire', 'Transform', 'Jump', 'Use', 'Run']) expect(html).toMatch(new RegExp(`>${b}</button>`));
    expect(html).toContain('hud-stick');
    expect(html).toContain('Leave');
    expect(html).not.toContain('hud-prompt-key'); // (no key on a prompt where there are no keys)
  });

  it('lists every mission when asked, the one being played marked', () => {
    const html = draw(createSim({ done: ['energon-run'], active: 'hold-gates', step: 2 }), { list: true });
    expect(html).toContain('hud-list');
    expect(html).toContain('Step 3 of 6: Hold the gate: the first wave');
    expect(html).toContain('After Hold the gates, Wake Metroplex');
    expect(html).toMatch(/data-next="true"[^>]*>.*?Hold the gates/s);
  });
});
