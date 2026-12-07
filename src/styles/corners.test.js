import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Corners are the place’s (decisions/2026-12-07-corners-by-character.md):
// every corner is a role (--r-card, --r-panel, --r-row, --r-btn, --r-chip),
// a world’s HUD reads the same through the kit (--hud-radius, --hud-pill),
// and the look in force (a game’s address’s, else the colour’s) sets each,
// so a square look squares all of it.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function walk(dir) {
  return readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.css') ? [`${dir}/${e.name}`] : [],
  );
}

// The kit’s sheets, the map’s and the galaxy’s, and each world’s once moved
// to the roles: no corner of their own over 3 px. A world’s sheet not yet
// moved is not counted (superpowers/HANDOFF-worlds.md lists them), nor a
// ship’s dress (universe/menu/dresses.css), which is the ship’s on purpose.
const SHEETS = [
  'runtime/hud/hud.css',
  'runtime/hud/pause.css',
  'runtime/hud/cluster.css',
  'components/universe/universe.css',
  'components/universe/navmap.css',
  'components/universe/hud.css',
  'components/universe/desk.css',
  'components/universe/thumbs.css',
  'components/universe/record.css',
  'components/universe/menu/menu.css',
  'components/universe/menu/cargo.css',
  'components/universe/online/online.css',
  'components/universe/shipyard/shipyard.css',
  'components/hangar/hangar.css',
  'components/cockpit/cockpit.css',
  'components/galaxy/galaxy.css',
  'components/galaxy/holo.css',
  'components/galaxy/warmap.css',
  'components/galaxy/flight.css',
  'components/galaxy/mission.css',
  'components/galaxy/surface/surface.css',
  'components/galaxy/surface/roamHud.css',
  'components/galaxy/surface/thumbs.css',
  'components/worlds/worldgate.css',
  'components/worlds/loadingVeil.css',
  'components/worlds/installed.css',
  'components/office/office.css',
  'components/office/world/world.css',
  'styles/lazy/office.css',
  'styles/lazy/deathstar.css',
  'components/caribbean/tide/tide.css',
  'components/expanse/flight/flight.css', // planet flight
  'components/expanse/flight/map.css', // planet flight
  'components/hogwarts/hud/binder.css',
  'components/hogwarts/hud/cards.css',
  'components/hogwarts/hud/map.css',
  'components/hogwarts/hud/night.css',
  'components/hogwarts/hud/spellbook.css',
  'components/hogwarts/hud/term.css',
  'components/hogwarts/hud/veil.css',
  'components/invincible/world/world.css',
  'components/invincible/thinkmark/thinkmark.css',
  'components/earth/earth.css',
  'components/albuquerque/world/world.css',
  'components/cybertron/game/game.css',
  'components/cybertron/rollout/rollout.css',
  'styles/lazy/redbook.css',
  'styles/lazy/avengers.css',
  'styles/lazy/cybertron.css',
  'styles/lazy/albuquerque.css',
  'styles/lazy/middleearth.css',
  'components/avengers/world/world.css',
  'components/avengers/hq/hq.css',
  'components/avengers/lawn/lawn.css',
  'components/avengers/repulsor/repulsor.css',
  'components/avengers/ricochet/ricochet.css',
  'components/avengers/smash/smash.css',
  'components/avengers/tesseract/tesseract.css',
  'components/avengers/thwip/thwip.css',
  'components/avengers/trickshot/trickshot.css',
  'components/avengers/widow/widow.css',
  'components/middleearth/rush/rush.css',
  'components/middleearth/smokeRings.css',
  'components/middleearth/veil.css',
  'components/games/games.css',
  ...walk('components/middleearth/towns'),
];

// A corner written as a number: fine at 3 px or less (a hairline’s), and
// a circle (50 %) is round by nature; anything else reads a token. A comment
// straight after the declaration may say why a number stands alone.
const px = (v) => {
  const m = v.match(/^(-?[\d.]+)(px|rem|em)?$/);
  if (!m) return null;
  return Number(m[1]) * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1);
};
function ownCorners(text) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/border-radius:\s*([^;}]+?)\s*(?:!important)?\s*(;|}|$)\s*(\/\*)?/g)) {
      const v = m[1].trim();
      if (m[3] || /var\(|^inherit$|^50%$/.test(v)) continue;
      if (v.split(/[\s/]+/).map(px).some((n) => n === null || n > 3)) out.push(`${i + 1}: ${line.trim().slice(0, 80)}`);
    }
  });
  return out;
}

// The worlds that set the kit’s corners themselves, each for a reason the
// decision names: the hardware tributes square, and Dickansh’s hall its own.
const OWN_HUD_CORNERS = ['components/dotmatrix/dotmatrix.css', 'components/minecraft/minecraft.css', 'components/dickansh/picturehall.css'];

describe('corners', () => {
  it('finds a corner of its own', () => {
    expect(ownCorners('.a { border-radius: 12px; }')).toHaveLength(1);
    expect(ownCorners('.a { border-radius: 999px; }')).toHaveLength(1);
    expect(ownCorners('.a { border-radius: 0 12px 12px 0; }')).toHaveLength(1);
    expect(ownCorners('  border-radius: 0.8rem;')).toHaveLength(1);
    expect(ownCorners('.a { border-radius: 2px; }')).toHaveLength(0);
    expect(ownCorners('.a { border-radius: 50%; }')).toHaveLength(0);
    expect(ownCorners('.a { border-radius: var(--r-panel); }')).toHaveLength(0);
    expect(ownCorners('.a { border-radius: min(4px, var(--r-chip)); }')).toHaveLength(0);
    expect(ownCorners('.a { border-radius: 999px; /* a dot, round by nature */ }')).toHaveLength(0);
  });

  it.each(SHEETS)('%s draws its corners from the roles', (sheet) => {
    expect(ownCorners(read(sheet))).toEqual([]);
  });

  it('the kit’s corners are the roles’, on :root', () => {
    const hud = read('runtime/hud/hud.css');
    expect(hud).toMatch(/:root\s*{[^}]*--hud-radius:\s*var\(--r-panel\);[^}]*}/);
    expect(hud).toMatch(/:root\s*{[^}]*--hud-pill:\s*var\(--r-btn\);[^}]*}/);
    const css = read('index.css');
    const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
    expect(root).toMatch(/--r-row:\s*calc\(var\(--r-panel\) \* 2 \/ 3\);/);
  });

  it('the Esc menu with no ship on is the place’s', () => {
    const pause = read('runtime/hud/pause.css');
    for (const [token, role] of [['--pause-radius', '--r-card'], ['--pause-slot-radius', '--r-panel'], ['--pause-btn-radius', '--r-btn'], ['--pause-tag-radius', '--r-chip']]) {
      expect(pause).toContain(`${token}: var(${role});`);
    }
  });

  it('no world sets the kit’s corners but those the decision names', () => {
    const setters = walk('components').filter((f) => /--hud-(radius|pill):/.test(read(f)));
    expect(setters.sort()).toEqual([...OWN_HUD_CORNERS].sort());
  });
});
