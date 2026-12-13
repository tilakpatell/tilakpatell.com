import { describe, expect, it } from 'vitest';
import { FAULTS, PLAYER, PLAYERS, embedOf, faultOf, fresher, jumped, newsOf, quadCss, showOf, stillOf, valid, videoOf, wallAfter, wallAt, whereAt } from './watch';

const ID = 'dQw4w9WgXcQ';

describe('watching together', () => {
  it('reads a video out of the links people paste', () => {
    for (const link of [ID, `https://www.youtube.com/watch?v=${ID}&t=42s`, `https://youtu.be/${ID}?si=abc`, `youtube.com/shorts/${ID}`, `https://m.youtube.com/watch?feature=share&v=${ID}`, `https://www.youtube.com/embed/${ID}`, `https://www.youtube.com/live/${ID}`]) expect(videoOf(link)).toBe(ID);
  });

  it('takes a link from nowhere else', () => {
    for (const link of ['', 'pushpa', 'https://example.com/watch?v=' + ID, 'https://youtube.com.evil.example/watch?v=' + ID, 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/playlist?list=PL123']) expect(videoOf(link)).toBe(null);
  });

  it('knows the second a show is at, running or held', () => {
    const running = showOf(ID, 30, true, 1000, 'a');
    expect(whereAt(running, 1000)).toBe(30);
    expect(whereAt(running, 11000)).toBe(40);
    expect(whereAt(showOf(ID, 30, false, 1000, 'a'), 11000)).toBe(30);
    // (no video: nothing runs)
    expect(showOf(null, 0, true, 1000, 'a').on).toBe(false);
  });

  it('takes the later word, and one order for words said at once', () => {
    const a = showOf(ID, 0, true, 1000, 'a');
    const b = showOf(ID, 5, true, 2000, 'b');
    expect(fresher(b, a)).toBe(true);
    expect(fresher(a, b)).toBe(false);
    expect(fresher(a, null)).toBe(true);
    expect(fresher(null, a)).toBe(false);
    const c = { ...a, by: 'c' };
    expect(fresher(c, a)).toBe(true);
    expect(fresher(a, c)).toBe(false);
  });

  it('knows a show off the wire from anything else', () => {
    const now = 5000;
    expect(valid(showOf(ID, 3, true, now, 'a'), now)).toBe(true);
    expect(valid(showOf(null, 0, false, now, 'a'), now)).toBe(true);
    for (const bad of [null, 'x', {}, { ...showOf(ID, 3, true, now, 'a'), v: '<script>' }, { ...showOf(ID, 3, true, now, 'a'), t: -1 }, { ...showOf(ID, 3, true, now, 'a'), t: Infinity }, { ...showOf(ID, 3, true, now + 3600000, 'a') }, { ...showOf(ID, 3, true, now, 'a'), on: 1 }]) expect(valid(bad, now)).toBe(false);
  });

  it('tells a hand on the bar from a player waiting for the network', () => {
    expect(jumped({ t: 10, at: 0 }, { t: 10.5, at: 500 })).toBe(false);
    // (stalled: the clock went on and the picture didn't)
    expect(jumped({ t: 10, at: 0 }, { t: 10, at: 6000 })).toBe(false);
    expect(jumped({ t: 10, at: 0 }, { t: 70, at: 500 })).toBe(true);
    expect(jumped({ t: 70, at: 0 }, { t: 10, at: 500 })).toBe(true);
  });

  it('opens the player at the show’s second, on the site that sets no cookie', () => {
    const url = new URL(embedOf(showOf(ID, 30, true, 0, 'a'), 12500, 'https://example.org'));
    expect(url.origin).toBe(PLAYER);
    expect(url.pathname).toBe(`/embed/${ID}`);
    expect(url.searchParams.get('start')).toBe('42');
    expect(url.searchParams.get('autoplay')).toBe('1');
    expect(url.searchParams.get('origin')).toBe('https://example.org');
  });

  it('asks the other player before giving a video up, and says why when neither plays it', () => {
    expect(new URL(embedOf(showOf(ID, 0, true, 0, 'a'), 0, 'https://example.org', PLAYERS[1])).origin).toBe('https://www.youtube.com');
    expect(faultOf(150, 0)).toBe('again');
    expect(faultOf(150, 1)).toBe('owner');
    expect(faultOf(101, 1)).toBe('owner');
    expect(faultOf(153, 0)).toBe('again');
    expect(faultOf(5, 1)).toBe('fault');
    // (gone is gone on both)
    expect(faultOf(100, 0)).toBe('gone');
    for (const k of ['gone', 'owner', 'fault']) expect(FAULTS[k]).toBeTruthy();
  });

  it('lays a box on four corners', () => {
    // read the matrix back and put the box's corners through it
    const through = (css, x, y) => {
      const m = css.slice(9, -1).split(',').map(Number);
      const w = m[3] * x + m[7] * y + m[15];
      return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
    };
    const q = [120, 80, 520, 60, 560, 330, 100, 300];
    const css = quadCss(640, 360, q);
    const corners = [
      [0, 0],
      [640, 0],
      [640, 360],
      [0, 360],
    ];
    corners.forEach(([x, y], i) => {
      const [px, py] = through(css, x, y);
      expect(px).toBeCloseTo(q[i * 2], 3);
      expect(py).toBeCloseTo(q[i * 2 + 1], 3);
    });
    // (a quad squashed to a line has no such transform)
    expect(quadCss(640, 360, [0, 0, 10, 0, 20, 0, 30, 0])).toBe(null);
  });

  it('reads what a player’s message says, however it’s put', () => {
    expect(newsOf(JSON.stringify({ event: 'onError', info: 150 }))).toEqual({ state: null, time: null, error: 150 });
    expect(newsOf({ event: 'onStateChange', info: 1 })).toEqual({ state: 1, time: null, error: null });
    expect(newsOf(JSON.stringify({ event: 'infoDelivery', info: { playerState: 3, currentTime: 150.4 } }))).toEqual({ state: 3, time: 150.4, error: null });
    expect(newsOf(JSON.stringify({ event: 'initialDelivery', info: { currentTime: 0 } }))).toEqual({ state: null, time: 0, error: null });
    expect(newsOf(JSON.stringify({ event: 'infoDelivery', info: { currentTime: 3, videoData: { video_id: ID }, playlistIndex: 4 } }))).toEqual({ state: null, time: 3, error: null, video: ID, index: 4 });
    // (whether its sound is off, where it says)
    expect(newsOf(JSON.stringify({ event: 'infoDelivery', info: { muted: true, volume: 100 } }))).toEqual({ state: null, time: null, error: null, muted: true });
    expect(newsOf('not json')).toBe(null);
    expect(newsOf(null)).toBe(null);
    expect(newsOf(7)).toBe(null);
  });

  it('shows the wall’s still till its player plays, and never over it after', () => {
    let shows = 'still';
    for (const raw of [{ event: 'onStateChange', info: -1 }, { event: 'infoDelivery', info: { playerState: 3 } }, 'not json']) shows = wallAfter(shows, newsOf(raw));
    expect(shows).toBe('still');
    shows = wallAfter(shows, newsOf({ event: 'infoDelivery', info: { playerState: 1, currentTime: 2 } }));
    expect(shows).toBe('playing');
    // (paused, buffering or round again: still YouTube's)
    for (const state of [2, 3, 0, -1]) shows = wallAfter(shows, newsOf({ event: 'onStateChange', info: state }));
    expect(shows).toBe('playing');
    expect(wallAfter('still', newsOf({ event: 'onError', info: 150 }))).toBe('refused');
  });

  it('lays the party’s wall only at the party', () => {
    const q = [10, 10, 110, 12, 108, 70, 12, 68];
    expect(wallAt('party', 160, 90, q)).toBe(quadCss(160, 90, q));
    expect(wallAt('hero', 160, 90, q)).toBe(quadCss(160, 90, q));
    // (gone by the gazebo, Esc or the menu: whatever the scene last said of the screen)
    for (const mode of ['warp', 'universe', 'gate', null, undefined]) expect(wallAt(mode, 160, 90, q)).toBe(null);
    expect(wallAt('party', 160, 90, null)).toBe(null);
  });

  it('finds a video’s still, and none for a playlist', () => {
    expect(stillOf({ kind: 'video', id: ID })).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
    expect(stillOf({ kind: 'list', id: 'PL1234567890' })).toBe(null);
    expect(stillOf({ kind: 'video', id: 'nope' })).toBe(null);
    expect(stillOf(null)).toBe(null);
  });
});
