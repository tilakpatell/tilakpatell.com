import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINK } from './regions';
import { POSITIONS, REACH, SECTORS } from './layout';
import { UNIVERSES } from './universes';
import { DRESSES } from './menu/dress';
import { NEAR_LEAVE, SHIFT, SHIFT_STYLE, SKINS, SKIN_CORNERS, SKIN_FONTS, SHIP_WORLD, WORLD_SKIN, WORLD_SKINS, hudSkin, shiftFor, shiftStyle, worldNear } from './hudSkin';

const FANDOMS = UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => u.id);
// a point `gap` past a world's reach, out along +x
const past = (id, gap) => {
  const [x, y, z] = POSITIONS[id];
  return { x: x + REACH[id] + gap, y, z };
};

describe('hudSkin', () => {
  it('wears the house look with no ship and nowhere in particular', () => {
    expect(hudSkin({ ship: null, world: null })).toEqual({ skin: 'house', corners: 'tight', world: null, dress: 'house' });
  });

  it('wears the ship you fly', () => {
    expect(hudSkin({ ship: 'cruiser', world: null })).toMatchObject({ skin: 'cruiser', corners: 'round' });
    expect(hudSkin({ ship: 'xwing', world: null })).toMatchObject({ skin: 'xwing', corners: 'hairline' });
    expect(hudSkin({ ship: 'falcon', world: null })).toMatchObject({ skin: 'falcon', corners: 'hairline' });
    expect(hudSkin({ ship: 'rv', world: null })).toMatchObject({ skin: 'rv', corners: 'tight' });
  });

  it('a ship with no dress of its own wears the house look', () => {
    expect(hudSkin({ ship: 'nope', world: null }).skin).toBe('house');
  });

  it('shifts to the world it’s in the region of', () => {
    expect(hudSkin({ ship: 'xwing', world: 'middleearth' })).toEqual({ skin: 'shire', corners: 'soft', world: 'middleearth', dress: 'xwing' });
    expect(hudSkin({ ship: 'cruiser', world: 'transformers' })).toMatchObject({ skin: 'cybertron', corners: 'square' });
    expect(hudSkin({ ship: null, world: 'potter' })).toMatchObject({ skin: 'hogwarts', corners: 'tight' });
  });

  it('keeps your own ship’s dress at its own world', () => {
    expect(hudSkin({ ship: 'falcon', world: 'starwars' }).skin).toBe('falcon');
    expect(hudSkin({ ship: 'rv', world: 'breakingbad' }).skin).toBe('rv');
    expect(hudSkin({ ship: 'cruiser', world: 'rickmorty' }).skin).toBe('cruiser');
  });

  it('dresses another crew’s world in that crew’s ship', () => {
    expect(hudSkin({ ship: 'rv', world: 'rickmorty' }).skin).toBe('cruiser');
    expect(hudSkin({ ship: 'cruiser', world: 'breakingbad' }).skin).toBe('rv');
    expect(hudSkin({ ship: 'rv', world: 'starwars' }).skin).toBe('xwing');
  });

  it('has a skin for every hand-made world, with corners and fonts for each', () => {
    for (const id of FANDOMS) expect(WORLD_SKIN[id], id).toBeTruthy();
    for (const skin of SKINS) {
      expect(SKIN_CORNERS[skin], skin).toMatch(/^(square|hairline|tight|soft|round)$/);
      expect(skin in SKIN_FONTS, skin).toBe(true);
    }
    for (const world of Object.values(SHIP_WORLD)) expect(FANDOMS).toContain(world);
  });

  it('is round only where Rick and Morty are', () => {
    expect(SKINS.filter((s) => SKIN_CORNERS[s] === 'round')).toEqual(['cruiser']);
  });

  it('knows the skins only a world wears, whose menu the skin draws (a ship’s dress draws its own)', () => {
    expect(WORLD_SKINS).toEqual(['shire', 'hogwarts', 'stark', 'invincible', 'cybertron', 'office', 'tortuga', 'earth', 'stage', 'arcade']);
    const frames = readFileSync(new URL('./frames.css', import.meta.url), 'utf8');
    for (const skin of SKINS.filter((s) => s !== 'house')) expect(frames, `${skin}’s frame`).toMatch(new RegExp(`:root\\[data-hud-skin='${skin}'\\]\\s*{[^}]*--radar-face:`));
  });

  it('draws every skin it names: a palette, and the menu dressed in it', () => {
    const css = readFileSync(new URL('./skins.css', import.meta.url), 'utf8');
    for (const skin of SKINS.filter((s) => s !== 'house')) {
      const rule = css.match(new RegExp(`:root\\[data-hud-skin='${skin}'\\]\\s*{([^}]*)}`))?.[1] ?? '';
      for (const token of ['--skin-ink', '--skin-muted', '--skin-glass', '--skin-line', '--skin-accent', '--skin-accent-ink', '--skin-face']) expect(rule, `${skin} ${token}`).toContain(`${token}:`);
    }
  });
});

describe('worldNear', () => {
  it('is nowhere out in the void, and a world at its middle', () => {
    expect(worldNear({ x: 0, y: 0, z: 0 })).toBeNull();
    for (const id of FANDOMS.filter((f) => f !== 'rickmorty')) expect(worldNear(past(id, -REACH[id]), null), id).toBe(id);
  });

  it('comes in at the region’s edge and goes a little past it', () => {
    expect(worldNear(past('middleearth', LINK - 10), null)).toBe('middleearth');
    const between = past('middleearth', (LINK + NEAR_LEAVE) / 2);
    expect(worldNear(between, null)).toBeNull(); // (not yet in)
    expect(worldNear(between, 'middleearth')).toBe('middleearth'); // (not yet out)
    expect(worldNear(past('middleearth', NEAR_LEAVE + 10), 'middleearth')).toBeNull();
  });

  it('is Rick and Morty’s anywhere in the Curve', () => {
    const [x, y, z] = SECTORS.rickmorty.origin;
    expect(worldNear({ x, y, z })).toBe('rickmorty');
    expect(worldNear({ x: x + 3000, y, z: z + 2000 })).toBe('rickmorty');
  });

  it('wants a point', () => {
    expect(worldNear(null)).toBeNull();
    expect(worldNear({ x: Number.NaN, y: 0, z: 0 })).toBeNull();
  });
});

describe('the shift', () => {
  it('is a dissolve of over a second, down to a glimmer and back: never blurred, never moved', () => {
    expect(SHIFT.outMs + SHIFT.inMs).toBeGreaterThanOrEqual(1000);
    expect(SHIFT.inMs).toBeGreaterThan(SHIFT.outMs); // (it comes back more slowly than it goes)
    const opacity = (f) => Number(/opacity\(([\d.]+)\)/.exec(f)[1]);
    expect(opacity(SHIFT.lit)).toBe(1);
    expect(opacity(SHIFT.faint)).toBeLessThanOrEqual(0.1);
    // (a blur on each part, redrawn every frame of the fade, costs frames; a move would shift what's under a finger)
    for (const f of [SHIFT.lit, SHIFT.faint]) expect(f).not.toMatch(/blur|translate|scale|drop-shadow/);
  });
  it('eases no colour of every part under the HUD as the skin goes on: it goes on while they are faint', () => {
    const css = readFileSync(new URL('./skins.css', import.meta.url), 'utf8');
    expect(css).not.toMatch(/data-hud-glitch/);
  });
  it('shifts to a new skin, puts it on at once while the map comes up, and leaves the one shown', () => {
    expect(shiftFor({})).toBe('shift');
    expect(shiftFor({ settling: true })).toBe('now');
    expect(shiftFor({ same: true })).toBe('none');
    expect(shiftFor({ same: true, settling: true })).toBe('none');
  });
  it('never starts a shift over one under way: the newest waits for its swap, or for the next', () => {
    for (const settling of [false, true]) for (const same of [false, true]) expect(shiftFor({ busy: true, settling, same })).toBe('wait');
  });
});

describe('the shift’s motion, the ship’s', () => {
  const css = readFileSync(new URL('./shift.css', import.meta.url), 'utf8');

  it('plays the motion of the ship you fly, each ship its own, and the house look’s with none', () => {
    expect(Object.keys(SHIFT_STYLE).sort()).toEqual([...DRESSES].sort());
    expect(new Set(Object.values(SHIFT_STYLE)).size).toBe(DRESSES.length);
    expect(shiftStyle('cruiser')).toBe('portal');
    expect(shiftStyle('xwing')).toBe('scan');
    expect(shiftStyle('falcon')).toBe('jump');
    expect(shiftStyle('rv')).toBe('haze');
    expect(shiftStyle('house')).toBe('sheen');
    expect(shiftStyle(undefined)).toBe('sheen');
  });

  it('is the ship you fly as it shifts, at a world as anywhere', () => {
    expect(hudSkin({ ship: 'xwing', world: 'potter' }).dress).toBe('xwing');
    expect(hudSkin({ ship: 'falcon', world: 'rickmorty' }).dress).toBe('falcon');
    expect(hudSkin({ ship: null, world: 'potter' }).dress).toBe('house');
    expect(hudSkin({ ship: 'nope', world: null }).dress).toBe('house');
  });

  it('draws every style, and every ship in its own colour (shift.css)', () => {
    for (const style of Object.values(SHIFT_STYLE)) expect(css, style).toContain(`.hud-shift[data-style='${style}'] { --b-out:`);
    for (const dress of DRESSES.filter((d) => d !== 'house')) expect(css, dress).toMatch(new RegExp(`\\.hud-shift\\[data-dress='${dress}'\\] \\{ --ink: #[0-9a-f]{6}; \\}`));
  });

  it('only moves and fades: every keyframe it names is there, and holds nothing but transform and opacity', () => {
    const frames = {};
    for (const m of css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\n\}/g)) frames[m[1]] = m[2];
    const named = [...css.matchAll(/--[ab]-(?:out|in): ([\w-]+);/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(0);
    for (const name of named) expect(frames[name], name).toBeDefined();
    for (const [name, body] of Object.entries(frames)) {
      const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.every((p) => p === 'transform' || p === 'opacity'), name).toBe(true);
      // (a layer is drawn at the largest scale it's shown at: one that grows is drawn big and starts small)
      for (const m of body.matchAll(/scale\(([\d.]+)\)/g)) expect(Number(m[1]), name).toBeLessThanOrEqual(1);
    }
  });

  it('draws no text, blends nothing into the 3D under it and filters nothing', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/mix-blend-mode|text-shadow|filter|backdrop|content: attr/);
  });
});
