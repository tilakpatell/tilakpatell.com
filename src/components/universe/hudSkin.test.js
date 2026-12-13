import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINK } from './regions';
import { POSITIONS, REACH, SECTORS } from './layout';
import { UNIVERSES } from './universes';
import { PARTS, NEAR_LEAVE, SHIFT, SKINS, SKIN_CORNERS, SKIN_FONTS, SHIP_WORLD, WORLD_SKIN, WORLD_SKINS, hudSkin, rainColumns, shiftFor, worldNear } from './hudSkin';

const FANDOMS = UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => u.id);
// a point `gap` past a world's reach, out along +x
const past = (id, gap) => {
  const [x, y, z] = POSITIONS[id];
  return { x: x + REACH[id] + gap, y, z };
};

describe('hudSkin', () => {
  it('wears the house look with no ship and nowhere in particular', () => {
    expect(hudSkin({ ship: null, world: null })).toEqual({ skin: 'house', corners: 'tight', world: null });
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
    expect(hudSkin({ ship: 'xwing', world: 'middleearth' })).toEqual({ skin: 'shire', corners: 'soft', world: 'middleearth' });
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

describe('rainColumns', () => {
  // a fixed sequence for rand, so a column is the same each run
  const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
  it('lays one column per 36px, never fewer than eight', () => {
    expect(rainColumns(1440, seq(0.5))).toHaveLength(40);
    expect(rainColumns(100, seq(0.5))).toHaveLength(8);
  });
  it('makes each column of 10 to 25 glyphs, its delay under 320ms and its fall 0.75 to 1.15 of the shift', () => {
    for (const r of [0, 0.999]) {
      for (const c of rainColumns(800, seq(r))) {
        const rows = c.text.split('\n');
        expect(rows.length).toBeGreaterThanOrEqual(10);
        expect(rows.length).toBeLessThanOrEqual(25);
        expect(rows.every((g) => g.length === 1)).toBe(true);
        expect(c.head).toHaveLength(1);
        expect(c.delay).toBeGreaterThanOrEqual(0);
        expect(c.delay).toBeLessThanOrEqual(320);
        expect(c.fall).toBeGreaterThanOrEqual(0.75);
        expect(c.fall).toBeLessThanOrEqual(1.15);
      }
    }
  });
  it('keys its columns by place, so a new rain replaces them', () => {
    expect(rainColumns(400, seq(0.3)).map((c) => c.key)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe('the shift', () => {
  it('is a dissolve of over a second, down to a glimmer and back: blurred, never moved', () => {
    expect(SHIFT.outMs + SHIFT.inMs).toBeGreaterThanOrEqual(1000);
    expect(SHIFT.inMs).toBeGreaterThan(SHIFT.outMs); // (it comes back more slowly than it goes)
    const opacity = (f) => Number(/opacity\(([\d.]+)\)/.exec(f)[1]);
    expect(opacity(SHIFT.lit)).toBe(1);
    expect(opacity(SHIFT.faint)).toBeLessThanOrEqual(0.1);
    for (const f of [SHIFT.lit, SHIFT.faint]) expect(f).not.toMatch(/translate|scale|drop-shadow/);
  });
  it('eases the colours of the same parts it fades (skins.css)', () => {
    const css = readFileSync(new URL('./skins.css', import.meta.url), 'utf8');
    const rule = /:root\[data-hud-glitch\] :is\(([^)]*\([^)]*\)[^)]*)\) :is\(\*/.exec(css);
    expect(rule, 'the colour ease').not.toBeNull();
    expect(rule[1].split(',').map((x) => x.trim())).toEqual([...PARTS]);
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
