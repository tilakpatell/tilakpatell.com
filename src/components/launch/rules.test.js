import { describe, expect, it } from 'vitest';
import { ARRIVE_GRACE, ARRIVE_WORDS, FIRST_DRAW_WAIT, after, arrival, cardAfterFlash, covers, escapeWay, firstStage, mapAhead, readyLine, introNote, readPath, visitOf, wayLabel, waysIn } from './rules';
import { cardsFor } from './cards';

describe('the launch', () => {
  it('reads index.html’s verdict on the visit', () => {
    expect(visitOf('1')).toBe('first');
    expect(visitOf('back')).toBe('back');
    expect(visitOf('go')).toBe('back');
    expect(visitOf(undefined)).toBe(null);
    expect(visitOf('')).toBe(null);
  });

  it('opens on the welcome, or straight on the arrival for a return who picked the universe', () => {
    expect(firstStage('1')).toBe('welcome');
    expect(firstStage('back')).toBe('welcome');
    expect(firstStage('go')).toBe('arrive');
    expect(firstStage(undefined)).toBe(null);
    expect(covers(firstStage('go'))).toBe(true);
  });

  it('greets a return on the arrival and gives two ways out, in the site’s words', () => {
    expect(ARRIVE_WORDS).toEqual({ greeting: 'Welcome back', intro: 'Replay the intro', classic: 'Classic site' });
    expect(ARRIVE_WORDS.intro).toBe(wayLabel('back', 'intro'));
  });

  it('plays the intro again with a way back, and no pick to make', () => {
    const again = waysIn({ visit: 'replay', start: 'home' });
    expect(again).toEqual({ main: 'intro', second: 'back', alt: null });
    expect(waysIn({ visit: 'replay', start: 'universe' })).toEqual(again);
    expect(wayLabel('replay', 'intro')).toBe('Start the intro');
    expect(wayLabel('replay', 'back')).toBe('Back to the site');
    expect(escapeWay('replay', again)).toBe('back');
    expect(readPath('back')).toBeNull();
  });

  it('offers a first visit the intro, and a return the view it last picked', () => {
    expect(waysIn({ visit: 'first', start: null })).toEqual({ main: 'intro', second: 'universe', alt: 'classic' });
    // (a first visit is a first visit, whatever a link left behind)
    expect(waysIn({ visit: 'first', start: 'home' }).main).toBe('intro');
    expect(waysIn({ visit: 'back', start: 'universe' })).toEqual({ main: 'universe', second: 'intro', alt: 'classic' });
    expect(waysIn({ visit: 'back', start: null }).main).toBe('universe');
    expect(waysIn({ visit: 'back', start: 'home' })).toEqual({ main: 'classic', second: 'universe', alt: 'intro' });
  });

  it('fetches the map’s code ahead behind a welcome that leads to it, and on a link straight to the map', () => {
    const back = waysIn({ visit: 'back', start: 'universe' });
    const classic = waysIn({ visit: 'back', start: 'home' });
    expect(mapAhead({ stage: 'welcome', ways: back })).toBe(true);
    expect(mapAhead({ stage: 'welcome', ways: waysIn({ visit: 'first' }) })).toBe(true);
    expect(mapAhead({ stage: 'welcome', ways: classic })).toBe(false);
    // no launch: a shared link to a planet, with 3D on
    expect(mapAhead({ stage: null, ways: back, path: '/universe/marvel', onMap: true, start: null, three: true })).toBe(true);
    expect(mapAhead({ stage: null, ways: classic, path: '/universe/marvel', onMap: true, start: 'home', three: true })).toBe(true);
    // (not where the map won't draw, nor on a page that isn't the map's, nor at a front door sent on to /home)
    expect(mapAhead({ stage: null, ways: back, path: '/universe', onMap: true, start: null, three: false })).toBe(false);
    expect(mapAhead({ stage: null, ways: back, path: '/projects', onMap: false, start: null, three: true })).toBe(false);
    expect(mapAhead({ stage: null, ways: classic, path: '/', onMap: true, start: 'home', three: true })).toBe(false);
    // a return sent straight into the arrival: there is no welcome to fetch it behind
    expect(mapAhead({ stage: 'arrive', ways: back, path: '/', onMap: true, start: 'universe', three: false })).toBe(true);
    expect(mapAhead({ stage: 'arrive', ways: back, path: '/home', onMap: false, start: 'universe', three: false })).toBe(false);
    // (the later stages have had it already)
    expect(mapAhead({ stage: 'cockpit', ways: back, path: '/', onMap: true, start: null, three: true })).toBe(false);
  });

  it('names every way in, for both visits', () => {
    for (const visit of ['first', 'back'])
      for (const way of ['intro', 'universe', 'classic']) expect(wayLabel(visit, way)).toMatch(/^[A-Z]/);
    expect(wayLabel('back', 'universe')).toBe('Enter the universe');
    expect(wayLabel('first', 'universe')).toBe('Skip to the universe');
  });

  it('lets Esc skip a first visit to the universe, and take a return’s main way in', () => {
    expect(escapeWay('first', waysIn({ visit: 'first' }))).toBe('universe');
    expect(escapeWay('back', waysIn({ visit: 'back', start: 'home' }))).toBe('classic');
    expect(escapeWay('back', waysIn({ visit: 'back', start: 'universe' }))).toBe('universe');
  });

  it('goes welcome, tour, crawl, cockpit, arrival; with reduced motion the tour ends in the universe', () => {
    const run = [];
    for (let s = 'welcome'; s; s = after(s)) run.push(s);
    expect(run).toEqual(['welcome', 'tour', 'crawl', 'cockpit', 'arrive']);
    expect(after('tour', { reduced: true })).toBe('arrive');
    expect(after('arrive')).toBe(null);
    expect(run.every(covers)).toBe(true);
    expect(covers(null)).toBe(false);
  });

  it('uncovers the map once it is made, and lets go once its first frame is drawn', () => {
    const since = 1000;
    const at = (state, now, uncoveredAt = null, onMap = true) => arrival({ map: { state }, since, now, uncoveredAt, onMap });
    expect(at('loading', since + 60000)).toBe('wait');
    expect(at('ready', since)).toBe('uncover');
    expect(at('drawing', since)).toBe('uncover');
    // (no map at all: given a while to come, then uncovered)
    expect(at('none', since + ARRIVE_GRACE - 1)).toBe('wait');
    expect(at('none', since + ARRIVE_GRACE)).toBe('uncover');
    // uncovered: the card stays over the first frame, a while at most
    expect(at('ready', 5000, 5000)).toBe('uncover');
    expect(at('drawing', 5000, 5000)).toBe('done');
    expect(at('none', 5000, 5000)).toBe('done');
    expect(at('ready', 5000 + FIRST_DRAW_WAIT, 5000)).toBe('done');
    // off the map: nothing to wait for
    expect(at('loading', since, null, false)).toBe('done');
  });

  it('says how the universe is getting on', () => {
    expect(readyLine({ state: 'loading', value: 0.424 })).toBe('Getting the universe ready · 42%');
    expect(readyLine({ state: 'loading', value: Number.NaN })).toBe('Getting the universe ready · 0%');
    expect(readyLine({ state: 'ready', value: 1 })).toBe('The universe is ready');
    expect(readyLine({ state: 'drawing', value: 1 })).toBe('The universe is ready');
    expect(readyLine({ state: 'none' })).toBe('');
  });

  it('says how long the intro is, and sound only where it has any', () => {
    expect(introNote()).toMatch(/minute.*sound/);
    expect(introNote({ reduced: true })).not.toMatch(/sound/);
    expect(introNote({ reduced: true })).not.toMatch(/minute/); // (the tour alone is a quarter of one)
  });

  it('opens the reading ways in on the classic site, and no other', () => {
    expect(readPath('classic')).toBe('/home');
    expect(readPath('resume')).toBe('/resume');
    expect(readPath('intro')).toBeNull();
    expect(readPath('universe')).toBeNull();
  });
});

describe('the card after the cockpit’s flash', () => {
  it('is the map’s, up only while the map isn’t drawing yet', () => {
    for (const state of ['none', 'loading', 'ready']) expect(cardAfterFlash({ map: { state } })).toBe(true);
    expect(cardAfterFlash({ map: { state: 'drawing' } })).toBe(false);
  });

  it('never comes up for Rick’s portal, out on the Curve’s own page, however far it has got', () => {
    for (const state of ['none', 'loading', 'ready', 'drawing']) expect(cardAfterFlash({ away: '/curve', map: { state } })).toBe(false);
  });
});

describe('the quick tour’s cards', () => {
  const cards = cardsFor({ key: '⌘K' });

  it('are three, each with a title and something to read on any screen', () => {
    expect(cards).toHaveLength(3);
    for (const c of cards) {
      expect(c.title).toBeTruthy();
      expect(c.text || (c.rows?.length && c.touch)).toBeTruthy();
    }
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });

  it('read in about a quarter of a minute, on a keyboard or a touch screen', () => {
    const count = (touch) =>
      cards
        .flatMap((c) => [c.title, c.text, c.after, ...(touch && c.touch ? [c.touch] : (c.rows ?? []).map((r) => r.text))])
        .filter(Boolean)
        .join(' ')
        .split(/\s+/).length;
    // (a reader's 200 to 250 a minute: under 25 s at the slower)
    expect(count(false)).toBeLessThan(80);
    expect(count(true)).toBeLessThan(80);
  });

  it('say what the site is, how to fly and how to find things, in that order', () => {
    expect(cards.map((c) => c.id)).toEqual(['universe', 'fly', 'help']);
    expect(cards[0].text).toMatch(/stations.*pages.*planets.*worlds/);
  });

  it('give the palette’s own shortcut', () => {
    expect(cards.find((c) => c.id === 'help').rows.some((r) => r.keys.includes('⌘K'))).toBe(true);
  });
});
