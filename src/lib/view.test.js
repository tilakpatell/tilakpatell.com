import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { classicPathFor, frontOf, homeView, isMapPath, switchFaces, universePathFor, viewOf } from './view';

describe('which view a page is in', () => {
  it('knows the universe map, at the front door and at every place on it', () => {
    for (const p of ['/', '/universe', '/universe/experience', '/universe/marvel']) expect(isMapPath(p), p).toBe(true);
    for (const p of ['/home', '/experience', '/universeful', '/galaxy']) expect(isMapPath(p), p).toBe(false);
  });

  it('puts the map in the universe and the portfolio pages in the classic site', () => {
    expect(viewOf('/universe/projects', 'home')).toBe('universe');
    for (const p of ['/home', '/experience', '/experience/aws', '/projects', '/projects/gb', '/resume', '/contact', '/travel', '/terminal'])
      expect(viewOf(p, 'universe'), p).toBe('classic');
  });

  it('puts a world in neither view, whatever the visitor picked', () => {
    for (const start of [null, 'universe', 'home'])
      for (const p of ['/avengers', '/scranton', '/galaxy/hoth/surface', '/music', '/stream', '/fly/tatooine', '/c-137/citadel']) expect(viewOf(p, start), `${p} ${start}`).toBe('world');
  });

  it('counts the pages that wear the classic bar, and a page that is not there, as the classic site', () => {
    for (const p of ['/changes', '/worlds', '/nowhere', '/projects/nothing-here', '/universeful']) expect(viewOf(p), p).toBe('classic');
  });

  it('knows every world the site routes to: none of them falls to the classic site', () => {
    const app = readFileSync(fileURLToPath(new URL('../App.jsx', import.meta.url)), 'utf8');
    const paths = [...app.matchAll(/path="(\/[^"*]*)"/g)].map((m) => m[1].replace(/\/:[^/]+\??/g, '').replace(/\/$/, '') || '/');
    const pages = /^\/(home|experience|projects|resume|contact|travel|terminal|changes|worlds)(\/|$)/;
    const worlds = paths.filter((p) => !isMapPath(p) && !pages.test(p));
    expect(worlds.length).toBeGreaterThan(15);
    for (const p of worlds) expect(viewOf(p), p).toBe('world');
  });

  it('names the view a world’s way out leads to: the classic site for a kept classic pick, the universe otherwise', () => {
    expect(homeView('home')).toBe('classic');
    expect(homeView('universe')).toBe('universe');
    expect(homeView(null)).toBe('universe');
    expect(homeView(undefined)).toBe('universe');
  });

  it('leads a phone to the classic site whatever is kept: the universe is not open there', () => {
    for (const start of [null, undefined, 'universe', 'home']) expect(homeView(start, true), String(start)).toBe('classic');
  });
});

describe('what the switch says', () => {
  const face = (view, home) => Object.fromEntries(switchFaces(view, home).map((f) => [f.id, f]));

  it('always offers the universe first, then the classic site, each in the glossary’s word', () => {
    for (const view of ['universe', 'classic', 'world']) expect(switchFaces(view, 'universe').map((f) => [f.id, f.label])).toEqual([['universe', 'Universe'], ['classic', 'Classic site']]);
  });

  it('presses the view you are in, and only that one', () => {
    expect(face('universe', 'classic').universe.pressed).toBe(true);
    expect(face('universe', 'classic').classic.pressed).toBe(false);
    expect(face('classic', 'universe').classic.pressed).toBe(true);
    expect(face('classic', 'universe').universe.pressed).toBe(false);
  });

  it('marks no way back in a view: the pressed one is where you are', () => {
    for (const view of ['universe', 'classic']) for (const f of switchFaces(view, view)) expect([f.back, f.lead], `${view} ${f.id}`).toEqual([false, false]);
  });

  it('presses neither in a world: both are ways back, and the one the pick names leads', () => {
    for (const home of ['universe', 'classic']) {
      const f = face('world', home);
      expect([f.universe.pressed, f.classic.pressed]).toEqual([false, false]);
      expect([f.universe.back, f.classic.back]).toEqual([true, true]);
      expect([f.universe.lead, f.classic.lead]).toEqual([home === 'universe', home === 'classic']);
    }
  });

  it('says where each goes: what the view is, or the way back from a world', () => {
    expect(face('classic', 'classic').universe.title).toBe('Universe: fly through the site in 3D');
    expect(face('classic', 'classic').classic.title).toBe('Classic site: the site as pages to read');
    expect(face('world', 'universe').universe.title).toBe('Back to the universe map');
    expect(face('world', 'universe').classic.title).toBe('Back to the classic site');
  });
});

describe('where the wordmark goes', () => {
  it('goes to the front of the view you are in', () => {
    expect(frontOf('classic', 'universe')).toBe('/home');
    expect(frontOf('classic', null)).toBe('/home');
    expect(frontOf('universe', 'universe')).toBe('/');
    expect(frontOf('universe', 'home')).toBe('/universe');
    expect(frontOf('universe', null)).toBe('/universe');
  });

  it('goes, in a world, to the front of the view its way out leads to', () => {
    expect(frontOf('world', 'home')).toBe('/home');
    expect(frontOf('world', 'universe')).toBe('/');
    expect(frontOf('world', null)).toBe('/universe');
  });

  it('goes home on a phone from anywhere, kept pick or none (/changes, /worlds and the 404 are in neither view)', () => {
    for (const view of ['classic', 'world', 'universe']) for (const start of [null, 'universe', 'home']) expect(frontOf(view, start, true), `${view} ${start}`).toBe('/home');
  });
});

describe('switching to the universe', () => {
  it('flies to the station for the page you were reading', () => {
    expect(universePathFor('/home')).toBe('/universe/home');
    expect(universePathFor('/experience')).toBe('/universe/experience');
    expect(universePathFor('/experience/aws')).toBe('/universe/experience');
    expect(universePathFor('/projects/gameboy')).toBe('/universe/projects');
    expect(universePathFor('/resume')).toBe('/universe/resume');
  });

  it('flies to the planet for the world you were in, however deep', () => {
    expect(universePathFor('/avengers')).toBe('/universe/marvel');
    expect(universePathFor('/galaxy')).toBe('/universe/starwars');
    expect(universePathFor('/galaxy/hoth/surface')).toBe('/universe/starwars');
    expect(universePathFor('/deathstar')).toBe('/universe/starwars');
    expect(universePathFor('/middle-earth/moria')).toBe('/universe/middleearth');
    expect(universePathFor('/c-137/citadel')).toBe('/universe/rickmorty');
  });

  it('flies to a Rick and Morty planet from its own world, not to C-137', () => {
    expect(universePathFor('/c-137/squanch')).toBe('/universe/squanch');
    expect(universePathFor('/c-137/purge')).toBe('/universe/purge');
    expect(universePathFor('/c-137')).toBe('/universe/rickmorty');
  });

  it('takes the classic travel page to the travel planet', () => {
    expect(universePathFor('/travel')).toBe('/universe/travel');
  });

  it('opens the whole map from anywhere else, and stays put on the map', () => {
    expect(universePathFor('/nowhere')).toBe('/universe');
    expect(universePathFor('/universe/marvel')).toBe('/universe/marvel');
    expect(universePathFor('/')).toBe('/universe');
  });
});

// planet flight: begin
describe('switching to the universe from a planet flight', () => {
  it('sends a generated planet’s flight back to it in orbit', () => {
    expect(universePathFor('/fly/e:1,0:0:1')).toBe('/universe/E:1,0:0:1');
    expect(universePathFor('/fly/E:2,-3,1:0:0:1')).toBe('/universe/E:2,-3,1:0:0:1');
    expect(universePathFor('/fly/e:-13,-19:0:1')).toBe('/universe/E:-13,-19:0:1');
  });

  it('goes back to the rogue in orbit', () => {
    expect(universePathFor('/fly/e:1,0:w123')).toBe('/universe/E:1,0:w123');
    expect(universePathFor('/fly/E:2,-3,1:W71')).toBe('/universe/E:2,-3,1:w71');
  });

  it('keeps the other flights’ way out as it was', () => {
    for (const p of ['/fly', '/fly/hoth', '/fly/e:junk', '/fly/e:1,0:0', '/fly/e:1,0:wx']) expect(universePathFor(p), p).toBe('/universe/starwars');
  });
});
// planet flight: end

describe('switching to the classic site', () => {
  it('opens the page for the station you had picked', () => {
    expect(classicPathFor('/universe/experience')).toBe('/experience');
    expect(classicPathFor('/universe/projects')).toBe('/projects');
    expect(classicPathFor('/universe/home')).toBe('/home');
    expect(classicPathFor('/universe/travel')).toBe('/travel');
  });

  it('opens the home page from a planet, the whole map or a world', () => {
    expect(classicPathFor('/universe')).toBe('/home');
    expect(classicPathFor('/')).toBe('/home');
    expect(classicPathFor('/universe/marvel')).toBe('/home');
    expect(classicPathFor('/avengers')).toBe('/home');
  });

  it('stays on a classic page already', () => {
    expect(classicPathFor('/experience/aws')).toBe('/experience/aws');
    expect(classicPathFor('/projects')).toBe('/projects');
  });
});
