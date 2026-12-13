import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bigScreenOnly, linkFor, placeName, routeOf, stayAt, worldPage } from './rules';
import { WORLDS } from '../worlds/worlds';

describe('what a phone is shown', () => {
  it('keeps the universe and every world for bigger screens', () => {
    for (const path of ['/', '/universe', '/universe/marvel', '/battlefront', '/battlefront/hoth/assault', '/galaxy/hoth/surface', '/middle-earth/moria', '/c-137/squanch', '/curve', '/CURVE/', '/%67aLaXY/HOTH', '/UNIVERSE/', '/dickansh', '/str%65am', '//']) {
      expect(bigScreenOnly(path), path).toBe(true);
    }
    for (const w of WORLDS) expect(bigScreenOnly(w.to), w.to).toBe(true);
  });

  it('opens the classic site and the plain pages', () => {
    for (const path of ['/home', '/experience', '/experience/aws', '/projects', '/projects/devspace', '/resume', '/contact', '/travel', '/terminal', '/changes', '/worlds', '/no-such-page']) {
      expect(bigScreenOnly(path), path).toBe(false);
    }
  });

  it('covers each playable route in the shell, including newly added worlds', () => {
    const app = readFileSync(new URL('../../App.jsx', import.meta.url), 'utf8');
    const pages = new Set(['home', 'experience', 'projects', 'resume', 'contact', 'travel', 'terminal', 'changes', 'worlds']);
    for (const [, path] of app.matchAll(/<Route path="(\/[^"]*)"/g)) {
      const sample = path.replace(/:\w+\??/g, 'place');
      expect(bigScreenOnly(sample), path).toBe(!pages.has(sample.split('/')[1]));
    }
  });

  it('knows a world’s page from the map and the pages', () => {
    for (const path of ['/battlefront', '/galaxy', '/galaxy/hoth/surface', '/middle-earth', '/middle-earth/moria', '/c-137/squanch', '/%67aLaXY/HOTH', '/dickansh', '/stream']) {
      expect(worldPage(path), path).toBe(true);
    }
    for (const w of WORLDS) expect(worldPage(w.to), w.to).toBe(true);
    for (const path of ['/', '//', '/universe', '/universe/marvel', '/UNIVERSE/', '/home', '/experience/aws', '/worlds', '/changes', '/no-such-page']) {
      expect(worldPage(path), path).toBe(false);
    }
  });

  it('names the place asked for', () => {
    expect(placeName('/HOG%57ARTS/')).toBe('Hogwarts');
    expect(placeName('/middle-earth/moria')).toBe('Middle-earth');
    expect(placeName('/dot-matrix/64')).toBe('Super Mario 64');
    expect(placeName('/c-137/gazorpazorp')).toBe('Gazorpazorp');
    expect(placeName('/battlefront/hoth')).toBe('Battlefront');
    // (the universe as a whole)
    expect(placeName('/')).toBe(null);
    expect(placeName('/universe/marvel')).toBe(null);
  });

  it('stays on the page the visitor was on, or goes to the classic one', () => {
    expect(stayAt('/hogwarts', '/experience/aws')).toBe('/experience/aws');
    expect(stayAt('/%75NIVERSE/Experience/', null)).toBe('/experience');
    expect(stayAt('/galaxy/hoth', null)).toBe('/home');
    expect(stayAt('/galaxy/hoth', '/universe')).toBe('/home');
  });

  it('gives the address to open on a bigger screen', () => {
    expect(linkFor('/hogwarts')).toBe('https://tilakpatell.com/#/hogwarts');
    expect(linkFor(null)).toBe('https://tilakpatell.com/#/universe');
    expect(linkFor('/', 'http://localhost:5173/')).toBe('http://localhost:5173/#/universe');
  });

  it('reads a link’s page as the hash router does', () => {
    const here = 'https://tilakpatell.com/#/home';
    expect(routeOf('https://tilakpatell.com/#/galaxy?x=1', here)).toBe('/galaxy');
    expect(routeOf('#/universe', here)).toBe('/universe');
    expect(routeOf('#/', here)).toBe('/');
    // (a bare '#', a skip link, another site: no page of this one)
    expect(routeOf('#', here)).toBe(null);
    expect(routeOf('#main', here)).toBe(null);
    expect(routeOf('https://github.com/tilakpatell', here)).toBe(null);
    expect(routeOf('/resume.pdf', here)).toBe(null);
  });
});
