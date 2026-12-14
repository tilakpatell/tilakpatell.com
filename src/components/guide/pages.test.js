import { describe, expect, it } from 'vitest';
import { HOME_STATION_KEYS, HOME_STATION_PAD, HOME_STATION_TOUCH, PAGES, SHORTCUTS, SITE, guideFor } from './pages';
import { FOOT_PRESSES } from '../universe/footInput';
import { GUIDES, guideMeta } from './routes';
import { keyTokens } from './keys';
import { WORLDS } from '../worlds/worlds';
import { ABOUT } from './abouts';
import { C137 } from './c137';
import { DIAL } from '../rickmorty/world/dimensions/destinations';
import { EPISODES } from '../rickmorty/adventure/episodes';

// the worlds' guides, and the guides of the places inside them that have
// controls of their own (what once had basics on arrival; the planet
// flight's is the flight's own, on its island)
const WORLD_PAGES = ['/galaxy', '/galaxy/surface', '/deathstar', '/deathstar/inside', '/caribbean', '/invincible', '/hogwarts', '/middle-earth', '/middle-earth/place', '/middle-earth/road', '/avengers', '/avengers/compound', '/scranton', '/cybertron', '/albuquerque', '/c-137', '/curve', '/c-137/citadel', '/dot-matrix', '/dot-matrix/64', '/dot-matrix/minecraft', '/earth', '/music'];

describe('a home station’s keys', () => {
  it('are a group of the universe’s guide, on the keys, a controller and a touch screen', () => {
    const g = guideFor('/universe');
    expect(g.keys.find((grp) => grp.label === 'In a home station').rows).toBe(HOME_STATION_KEYS);
    expect(g.pad.find((grp) => grp.label === 'In a home station').rows).toBe(HOME_STATION_PAD);
    expect(g.touch.find((grp) => grp.label === 'In a home station').rows).toBe(HOME_STATION_TOUCH);
    expect(g.pad.every((grp) => grp.label)).toBe(true);
  });

  it('name E at an exhibit, a use spot and the screen, R, and L for the list', () => {
    const what = (k) => HOME_STATION_KEYS.find(([keys]) => keyTokens(keys).some((t) => t.key === k))?.[1] ?? '';
    expect(what('E')).toMatch(/exhibit/);
    expect(what('E')).toMatch(/use/);
    expect(what('E')).toMatch(/screen/);
    expect(what('R')).toMatch(/screen/);
    expect(what('L')).toMatch(/things to do/);
  });

  it('give the controller’s list the button the scene gives it', () => {
    const [button] = Object.entries(FOOT_PRESSES).find(([, does]) => does === 'todo');
    expect(HOME_STATION_PAD.find(([cap]) => cap === button.toUpperCase())?.[1]).toMatch(/things to do/);
  });
});

describe('which guide a page gets', () => {
  it('finds a page by its own path', () => {
    expect(guideFor('/home').key).toBe('/home');
    expect(guideFor('/c-137/citadel').key).toBe('/c-137/citadel');
    expect(guideFor('/deathstar').title).toBe('The Death Star');
  });

  it('gives the universe’s to the front door and every place on the map', () => {
    for (const p of ['/', '/universe', '/universe/marvel']) expect(guideFor(p).key, p).toBe('/universe');
  });

  it('gives a section’s deeper pages their own kind of guide', () => {
    expect(guideFor('/avengers/compound/gate').key).toBe('/avengers/compound');
    expect(guideFor('/avengers').title).toBe('Avengers: Doomsday');
    expect(guideFor('/experience/aws').key).toBe('/experience');
    expect(guideFor('/projects/gameboy').key).toBe('/project');
    expect(guideFor('/galaxy/hoth').key).toBe('/galaxy');
    expect(guideFor('/galaxy/hoth/surface').key).toBe('/galaxy/surface');
    expect(guideFor('/galaxy/hoth/mission').key).toBe('/galaxy/mission');
    expect(guideFor('/middle-earth').key).toBe('/middle-earth');
    expect(guideFor('/middle-earth/moria').key).toBe('/middle-earth/place');
  });

  it('gives a Rick and Morty planet its own, not C-137’s, and leaves the Citadel its', () => {
    for (const p of ['/c-137/squanch', '/c-137/purge', '/c-137/gazorpazorp']) expect(guideFor(p).key, p).toBe('/c-137/planet');
    expect(guideFor('/c-137').key).toBe('/c-137');
    expect(guideFor('/c-137/citadel').key).toBe('/c-137/citadel');
    expect(guideFor('/c-137/squanch/deeper')).toBe(null);
  });

  it('keeps C-137’s keys and tips in a file of their own', () => {
    const g = guideFor('/c-137');
    expect(g.keys).toBe(C137.keys);
    expect(g.touch).toBe(C137.touch);
    expect(g.tips).toBe(C137.tips);
    expect(g.about).toBe(ABOUT['/c-137']);
  });

  it('tips Fantasy World’s climb on C-137’s page, with the jump to climb it', () => {
    const tip = C137.tips.find(([where]) => where === 'Fantasy World');
    expect(tip?.[1]).toMatch(/Stair Goblins/);
    expect(tip?.[1]).toMatch(/beanstalk/);
    expect(tip?.[1]).toMatch(/shivers/);
    expect(C137.tips.slice(-7).map(([where]) => where)).toEqual(['Fantasy World', 'Bird World', 'Gear World', 'Pluto', 'Heist-Con', 'The Blood Dome', 'Evil Rick’s lair']);
    expect(C137.keys.flatMap((g) => g.rows).some(([k, what]) => /Space/.test(k) && /jump/i.test(what))).toBe(true);
  });

  it('tips the sector’s three games on C-137’s page, and the planets on the portal gun after episode 10', () => {
    const tip = (where) => C137.tips.find(([w]) => w === where)?.[1] ?? '';
    expect(tip('The planets')).toMatch(/After episode 10, Bird World, Gear World, Pluto and Planet Squanch are on the portal gun too/);
    expect(tip('Bird World')).toMatch(/crystals/);
    expect(tip('Bird World')).toMatch(/clay tower/);
    expect(tip('Bird World')).toMatch(/crumble/);
    expect(tip('Gear World')).toMatch(/cogs?/);
    expect(tip('Gear World')).toMatch(/gear police/);
    expect(tip('Gear World')).toMatch(/order/);
    expect(tip('Pluto')).toMatch(/true/);
    expect(tip('Pluto')).toMatch(/two checks/);
    expect(tip('Pluto')).toMatch(/Scroopy/);
    for (const where of ['Bird World', 'Gear World', 'Pluto']) expect(tip(where), where).not.toMatch(/!/);
  });

  it('tips Heist-Con’s job on C-137’s page: the crew first, the booths in order, and the crew turned on him', () => {
    const tip = C137.tips.find(([where]) => where === 'Heist-Con')?.[1] ?? '';
    for (const words of [/badge/, /muscle and a cat burglar/, /Heistotron’s plan/, /order/, /wrong booth/, /watch your crew/, /back at the door/]) expect(tip).toMatch(words);
    expect(tip).not.toMatch(/!/);
  });

  it('tips episode 13’s fights on C-137’s page: the ring and the pods, facing him, and the Morty with the eyepatch after', () => {
    const tip = (where) => C137.tips.find(([w]) => w === where)?.[1] ?? '';
    for (const words of [/ring/, /the way Morty faces/, /Tab/, /Lock/, /back at the portal/]) expect(tip('The Blood Dome')).toMatch(words);
    for (const words of [/three Mortys/, /pods/, /back at the door/, /plugged in again/, /eyepatch/]) expect(tip('Evil Rick’s lair')).toMatch(words);
    for (const where of ['The Blood Dome', 'Evil Rick’s lair']) expect(tip(where), where).not.toMatch(/!|['"]|hearts|\d/);
  });

  it('tips a planet page’s games: each a meter, and a loss only back to the portal', () => {
    const tip = PAGES['/c-137/planet'].tips.find(([where]) => where === 'The games')?.[1] ?? '';
    expect(tip).toMatch(/Bird World, Gear World and Pluto/);
    expect(tip).toMatch(/meter/);
    expect(tip).toMatch(/back at the portal/);
  });

  it('tells a planet page’s Esc and look as they are: Esc takes off on Gazorpazorp, the portal is the way out elsewhere, and a click holds the mouse', () => {
    const rows = PAGES['/c-137/planet'].keys[0].rows;
    const does = (k) => rows.find(([keys]) => keys === k)?.[1] ?? '';
    expect(does('Esc')).toMatch(/Gazorpazorp/);
    expect(does('Esc')).toMatch(/portal/);
    // (both engines look as C-137 does: runtime/look.js, the pointer held after a click)
    expect(rows.some(([k]) => k === 'Drag')).toBe(false);
    const look = C137.keys[0].rows.find(([k]) => k === 'Click, then the mouse');
    expect(rows).toContainEqual(look);
  });

  it('says only the planets you walk into count on C-137’s list: Gazorpazorp keeps its own', () => {
    const tip = C137.tips.find(([where]) => where === 'The planets')?.[1] ?? '';
    const counts = tip.split(/(?<=\.)\s/).find((s) => /counts on this list/.test(s)) ?? '';
    expect(counts).toMatch(/walk into/);
    expect(tip).toMatch(/Gazorpazorp keeps its own/);
  });

  it('tips the story on the Citadel’s page: its step heads the line, and the cruiser ends it', () => {
    const tip = PAGES['/c-137/citadel'].tips.find(([where]) => where === 'The story');
    expect(tip?.[1]).toMatch(/episode 10/);
    expect(tip?.[1]).toMatch(/line at the top/);
    expect(tip?.[1]).toMatch(/cruiser/);
    expect(PAGES['/c-137/citadel'].tips.at(-1)[0]).toBe('The story');
  });

  it('has none for a page it doesn’t know', () => {
    expect(guideFor('/avengers/compound/gate/deeper')).toBe(null);
    expect(guideFor('/nowhere')).toBe(null);
    expect(guideFor('/galaxy/hoth/surface/deeper')).toBe(null);
  });

  it('has a guide for every world', () => {
    for (const w of WORLDS) expect(guideFor(w.to), w.to).not.toBe(null);
  });
});

describe('the corner button’s side of it (routes.js)', () => {
  it('knows every page the guide has, and no other', () => {
    expect(Object.keys(GUIDES).sort()).toEqual(Object.keys(PAGES).sort());
  });

  it('agrees with the panel on the page and its title', () => {
    for (const p of ['/', '/universe/marvel', '/galaxy/hoth/surface', '/middle-earth/moria', '/experience/aws', '/home']) {
      expect(guideMeta(p).key, p).toBe(guideFor(p).key);
      expect(guideMeta(p).title, p).toBe(guideFor(p).title);
    }
    expect(guideMeta('/nowhere')).toBe(null);
  });

  // (a world has no basics on arrival: its controls are found here, so every
  // world on the map, and every place inside one, has them)
  it('has the controls of every world', () => {
    for (const w of WORLDS) expect(Boolean(guideFor(w.to)?.keys || guideFor(w.to)?.touch), w.to).toBe(true);
    for (const path of WORLD_PAGES) expect(Boolean(PAGES[path].keys || PAGES[path].touch), path).toBe(true);
  });
});

describe('what the guide says', () => {
  const entries = Object.entries(PAGES);

  it('gives every page a title and something to say', () => {
    for (const [path, page] of entries) {
      expect(GUIDES[path].title, path).toBeTruthy();
      expect(Boolean(page.tips?.length || page.keys || page.touch), path).toBe(true);
    }
  });

  it('writes every control as keys and what they do', () => {
    for (const [path, page] of entries)
      for (const groups of [page.keys, page.touch].filter(Boolean))
        for (const g of groups) {
          expect(g.rows.length, path).toBeGreaterThan(0);
          for (const [keys, does] of g.rows) {
            expect(keyTokens(keys).some((t) => t.key), `${path}: ${keys}`).toBe(true);
            expect(does, `${path}: ${keys}`).toBeTruthy();
          }
        }
  });

  it('never names the same keys twice in one group', () => {
    for (const [path, page] of entries)
      for (const g of [...(page.keys ?? []), ...(page.touch ?? [])]) {
        const keys = g.rows.map(([k]) => k);
        expect(new Set(keys).size, `${path} ${g.label ?? ''}`).toBe(keys.length);
      }
  });

  it('tells the universe’s real flying keys (the arrows pitch; R is the weapons)', () => {
    const flying = PAGES['/universe'].keys.find((g) => g.label === 'Flying').rows;
    const does = (k) => flying.find(([keys]) => keys === k)?.[1] ?? '';
    expect(does('↑ ↓')).toMatch(/nose/i);
    expect(does('R / 1 2 3')).toMatch(/weapon/i);
    expect(JSON.stringify(PAGES['/universe'])).not.toMatch(/R to climb|C to dive/);
  });

  it('tells the same flying keys on both maps: the three lines on R and 1 2 3, the crew’s powers on G and X', () => {
    for (const page of ['/universe', '/galaxy']) {
      const flying = PAGES[page].keys.find((g) => g.label === 'Flying').rows;
      const does = (k) => flying.find(([keys]) => keys === k)?.[1] ?? '';
      expect(does('R / 1 2 3')).toMatch(/heavy ordnance/);
      expect(does('G')).toMatch(/power/i);
      expect(does('X')).toMatch(/charged/i);
      const touch = PAGES[page].touch.flatMap((g) => g.rows.map(([k]) => k));
      expect(touch).toEqual(expect.arrayContaining(['Weapon', 'Power', 'Big one']));
    }
    expect(JSON.stringify(PAGES['/galaxy'])).not.toMatch(/universe map only/);
  });

  it('says H opens the Hangar and C its crew, on both maps', () => {
    for (const page of ['/universe', '/galaxy']) {
      const flying = PAGES[page].keys.find((g) => g.label === 'Flying').rows;
      const does = (k) => flying.find(([keys]) => keys === k)?.[1] ?? '';
      expect(does('H')).toMatch(/^The Hangar/);
      expect(does('C')).toMatch(/Hangar.*crew/);
    }
  });

  it('has the site’s own shortcuts and tips', () => {
    expect(SHORTCUTS.map(([k]) => k)).toContain('?');
    expect(SITE.length).toBeGreaterThan(3);
  });
});

describe('the line on what a world is (abouts.js)', () => {
  it('has one for every world, read from abouts.js', () => {
    for (const key of WORLD_PAGES) {
      expect(PAGES[key]?.about, key).toBeTruthy();
      expect(PAGES[key].about, key).toBe(ABOUT[key]);
    }
  });
});

// a count as the copy writes it, one to ninety-nine in words
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const spell = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));

describe('what C-137’s copy says of the portal gun and the story', () => {
  it('counts the dial’s places as the dial has them, everywhere it’s told', () => {
    const told = {
      about: ABOUT['/c-137'],
      tip: C137.tips.find(([where]) => where === 'The portal gun')?.[1] ?? '',
    };
    for (const [where, text] of Object.entries(told)) {
      expect(text, where).toContain(`${spell(DIAL.length)} places`);
      expect(text, where).not.toMatch(/thirty-six|twenty-six places/);
    }
  });

  it('tells the story on C-137’s page, before the places’ own tips: the episodes, the Story tab, Free roam', () => {
    const at = C137.tips.findIndex(([where]) => where === 'The story');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(C137.tips.findIndex(([where]) => where === 'Fantasy World'));
    expect(C137.tips[at][1]).toContain(`${spell(EPISODES.length)} episodes`);
    expect(C137.tips[at][1]).toMatch(/Story tab/);
    expect(C137.tips[at][1]).toMatch(/Free roam/);
  });
});

// (the flight HUD says Shields on both maps since the flight core's one HUD: the guides of the places that fly say so too)
describe('the guides’ word for a ship’s shields', () => {
  it('is shields, as the HUD says, never deflectors, on every page that flies', () => {
    for (const path of ['/universe', '/galaxy', '/curve']) expect(JSON.stringify(guideFor(path)), path).not.toMatch(/deflector/i);
  });
});
