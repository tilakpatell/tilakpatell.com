import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINK } from './regions';
import { POSITIONS, REACH, SECTORS } from './layout';
import { UNIVERSES } from './universes';
import { MOVES, NEAR_LEAVE, PARTS, SHIFT, SKINS, SKIN_CORNERS, SKIN_FONTS, SHIP_WORLD, WORLD_SKIN, WORLD_SKINS, hudSkin, shiftFor, worldNear } from './hudSkin';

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
  it('is a dissolve of over a second, coming back more slowly than it goes', () => {
    expect(SHIFT.outMs + SHIFT.inMs).toBeGreaterThanOrEqual(1000);
    expect(SHIFT.inMs).toBeGreaterThan(SHIFT.outMs);
  });
  it('moves only the HUD’s pieces: what covers the view (the labels on the places, the nav map) only fades', () => {
    expect(MOVES.length).toBeGreaterThan(0);
    for (const m of MOVES) expect(PARTS).toContain(m);
    for (const wide of ['.hud', '.universe-labels', '.navmap:not([data-embedded])']) expect(MOVES).not.toContain(wide);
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
  it('puts a new skin on at once under a jump’s dark, and waits for that dark with a jump coming', () => {
    expect(shiftFor({ cover: 'hides' })).toBe('now');
    expect(shiftFor({ cover: 'coming' })).toBe('hold');
    expect(shiftFor({ cover: 'coming', settling: true })).toBe('now');
    expect(shiftFor({ cover: 'none' })).toBe('shift');
    for (const cover of ['coming', 'hides']) expect(shiftFor({ cover, same: true })).toBe('none');
  });
  it('never starts a shift over one under way: the newest waits for its swap, or for the next', () => {
    for (const settling of [false, true]) for (const same of [false, true]) for (const cover of ['none', 'coming', 'hides']) expect(shiftFor({ busy: true, settling, same, cover })).toBe('wait');
  });
});

describe('the shift’s motion, the ship’s', () => {
  it('is the ship you fly as it shifts, at a world as anywhere', () => {
    expect(hudSkin({ ship: 'xwing', world: 'potter' }).dress).toBe('xwing');
    expect(hudSkin({ ship: 'falcon', world: 'rickmorty' }).dress).toBe('falcon');
    expect(hudSkin({ ship: null, world: 'potter' }).dress).toBe('house');
    expect(hudSkin({ ship: 'nope', world: null }).dress).toBe('house');
  });
});
