import { describe, expect, it } from 'vitest';
import { CLIP } from './hero';
import { BAR, CLIP_DEFAULT, CLIP_MODES, FAULT_FOR, LONG, MUTED_AFTER, SILENT_FOR, STRIP, STUCK_AFTER, TOUCH_STRIP, clipAfter, clipStart, cornerOf, modeOf, nextMode, nextView, viewOf } from './clipplay';
import { newsOf } from './watch';

// (a stand-in for YouTube's player: what it would post, as ./watch.js newsOf reads it)
const said = (o) => newsOf(JSON.stringify(o));
const run = (events, from = clipStart()) => {
  let state = from;
  const sent = [];
  let gone = false;
  for (const ev of events) {
    const r = clipAfter(state, ev);
    state = r.state;
    sent.push(...r.send);
    gone = gone || r.gone;
  }
  return { state, sent, gone };
};

describe('the birthday clip in its corner', () => {
  it('is cued behind the count and told to play, with its sound, at the boom', () => {
    const before = run([{ type: 'loaded' }]);
    expect(before.sent).toEqual([]);
    const r = run([{ type: 'loaded' }, { type: 'play', t: 5 }]);
    expect(r.sent).toEqual(['unMute', 'playVideo']);
    expect(r.state.want).toBe(true);
    // (a second boom asks nothing more)
    expect(clipAfter(r.state, { type: 'play', t: 6 }).send).toEqual([]);
  });

  it('plays muted, and asks nothing of the browser, with the site’s sound off', () => {
    const r = run([{ type: 'loaded' }, { type: 'play', t: 0 }, { type: 'tick', t: 10 }], clipStart({ muted: true }));
    expect(r.sent).toEqual(['mute', 'playVideo']);
    expect(r.state.quiet).toBe(false);
  });

  it('plays as soon as its page is up when the boom came first', () => {
    const r = run([{ type: 'play', t: 5 }, { type: 'loaded' }]);
    expect(r.sent).toEqual(['unMute', 'playVideo']);
  });

  it('follows the player’s word: playing, how far, and over at 3:55', () => {
    let r = run([{ type: 'loaded' }, { type: 'play', t: 5 }, { type: 'news', news: said({ event: 'onStateChange', info: 1 }), t: 6 }, { type: 'news', news: said({ event: 'infoDelivery', info: { currentTime: CLIP.start + 30 } }), t: 36 }]);
    expect(r.state.moved).toBe(true);
    expect(r.state.at).toBeCloseTo(30);
    expect(r.gone).toBe(false);
    r = run([{ type: 'news', news: said({ event: 'infoDelivery', info: { currentTime: CLIP.end } }), t: 90 }], r.state);
    expect(r.gone).toBe(true);
    // (and once over, nothing more is asked of it)
    expect(clipAfter(r.state, { type: 'sound' }).send).toEqual([]);
    expect(run([{ type: 'news', news: said({ event: 'onStateChange', info: 0 }) }], run([{ type: 'play', t: 0 }]).state).gone).toBe(true);
  });

  it('starts muted, the sound a tap away, where the browser won’t let it start with sound', () => {
    let r = run([{ type: 'loaded' }, { type: 'play', t: 5 }, { type: 'tick', t: 5 + MUTED_AFTER - 0.1 }]);
    expect(r.state.quiet).toBe(false);
    r = run([{ type: 'tick', t: 5 + MUTED_AFTER }], r.state);
    expect(r.sent).toEqual(['mute', 'playVideo']);
    expect(r.state.quiet).toBe(true);
    // (the tap: sound on, and play asked again in the same gesture)
    r = run([{ type: 'sound' }], r.state);
    expect(r.sent).toEqual(['unMute', 'playVideo']);
    expect(r.state.quiet).toBe(false);
    // (playing, a tap turns it off and on, no more)
    r = run([{ type: 'news', news: said({ event: 'onStateChange', info: 1 }) }, { type: 'sound' }, { type: 'sound' }], r.state);
    expect(r.sent).toEqual(['mute', 'unMute']);
  });

  it('never mutes a clip that’s playing, and says how to start one that never does', () => {
    const playing = run([{ type: 'loaded' }, { type: 'play', t: 0 }, { type: 'news', news: said({ event: 'onStateChange', info: 1 }), t: 1 }, { type: 'tick', t: 30 }]);
    expect(playing.sent).not.toContain('mute');
    const dead = run([{ type: 'loaded' }, { type: 'play', t: 0 }, { type: 'tick', t: MUTED_AFTER }, { type: 'tick', t: STUCK_AFTER }]);
    expect(dead.state.stuck).toBe(true);
    expect(dead.gone).toBe(false);
    // (a player that never says a word at all: gone once the clip would have been)
    expect(run([{ type: 'tick', t: LONG + SILENT_FOR }], dead.state).gone).toBe(true);
  });

  it('asks YouTube’s own player next, then says it can’t, and goes on without it', () => {
    let r = run([{ type: 'loaded' }, { type: 'play', t: 0 }, { type: 'news', news: said({ event: 'onError', info: 150 }), t: 1 }]);
    expect(r.state.turn).toBe(1);
    expect(r.state.loaded).toBe(false);
    expect(r.state.fault).toBe(null);
    // (the next player's page up: told to play at once, the boom having been)
    r = run([{ type: 'loaded' }], r.state);
    expect(r.sent).toEqual(['unMute', 'playVideo']);
    r = run([{ type: 'news', news: said({ event: 'onError', info: 150 }), t: 2 }], r.state);
    expect(r.state.fault).toBe('owner');
    expect(run([{ type: 'tick', t: 2 + FAULT_FOR - 0.5 }], r.state).gone).toBe(false);
    expect(run([{ type: 'tick', t: 2 + FAULT_FOR }], r.state).gone).toBe(true);
    // (one that's gone from YouTube isn't asked of the second)
    expect(run([{ type: 'news', news: said({ event: 'onError', info: 100 }), t: 0 }]).state.fault).toBe('gone');
  });

  it('is closed by hand, its player paused', () => {
    const r = run([{ type: 'loaded' }, { type: 'play', t: 0 }, { type: 'close' }]);
    expect(r.sent.at(-1)).toBe('pauseVideo');
    expect(r.gone).toBe(true);
  });
});

describe('the corner it stands in', () => {
  const boxOf = (c, w) => ({ x0: w - c.right - c.width, x1: w - c.right, y0: c.top, y1: c.top + c.height });
  const clear = (a, b) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
  for (const [w, h, touch] of [[1280, 720, false], [1920, 1080, false], [1024, 768, true]]) {
    it(`keeps off the count, the titles, the rail and the jump at ${w} × ${h}`, () => {
      const entry = cornerOf({ w, h, at: 'entry', touch });
      const box = boxOf(entry, w);
      expect(entry.height).toBe(Math.round(((entry.width - 2) * 9) / 16) + (touch ? TOUCH_STRIP : STRIP) + 2);
      expect(entry.width).toBeGreaterThanOrEqual(240);
      expect(entry.width).toBeLessThanOrEqual(400);
      // (under the slow motion's bar and the site's bar, on the screen)
      expect(box.y0).toBeGreaterThanOrEqual(Math.max(68, h * 0.12));
      expect(box.x0).toBeGreaterThan(0);
      // the count's numeral, centred (38vh tall, about 0.6 of that wide)
      const count = { x0: w / 2 - h * 0.12, x1: w / 2 + h * 0.12, y0: h / 2 - h * 0.19, y1: h / 2 + h * 0.19 };
      expect(clear(box, count)).toBe(true);
      // the title cards: the band from 16vh over the bottom, up 8vw's line and its small line
      const titles = { x0: 0, x1: w, y0: h - h * 0.16 - Math.min(120, w * 0.09) - 40, y1: h - h * 0.16 };
      expect(clear(box, titles)).toBe(true);
      // at the party: the bottom right, clear of the rail down the right (on foot and its three, 68 px each)
      const party = boxOf(cornerOf({ w, h, at: 'party', touch, walking: true }), w);
      const rail = { x0: w - 12 - 72, x1: w - 12, y0: 80, y1: 80 + 4 * 68 + 8 };
      expect(clear(party, rail)).toBe(true);
      expect(party.y1).toBeLessThanOrEqual(h - 16);
      // (over the jump, on a touch screen, while walking)
      if (touch) expect(party.y1).toBeLessThanOrEqual(h - 26 - 72);
    });
  }

  it('stands large in the middle when it comes first, within the screen, under the site’s bar', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768]]) {
      const big = cornerOf({ w, h, view: 'large' });
      expect(big.width).toBeGreaterThan(cornerOf({ w, h }).width * 1.8);
      expect(big.top).toBeGreaterThanOrEqual(68 + 12);
      expect(big.top + big.height).toBeLessThanOrEqual(h);
      expect(big.right * 2 + big.width).toBeCloseTo(w, -1);
    }
  });

  it('folds to a small bar in the same corner for just the sound, never out of sight', () => {
    for (const at of ['entry', 'party']) {
      const side = cornerOf({ w: 1280, h: 720, at });
      const bar = cornerOf({ w: 1280, h: 720, at, view: 'bar' });
      expect(bar.width).toBe(BAR.width);
      expect(bar.height).toBe(Math.round((BAR.picture * 9) / 16) + 2);
      expect(bar.right).toBe(side.right);
      expect(bar.top).toBeGreaterThanOrEqual(76);
      expect(bar.top + bar.height).toBeLessThanOrEqual(720);
    }
  });
});

describe('the four ways to have it', () => {
  it('defaults to the side, keeps a choice made, and turns each into how it shows', () => {
    expect(CLIP_DEFAULT).toBe('side');
    expect(modeOf(undefined)).toBe('side');
    expect(modeOf('nonsense')).toBe('side');
    for (const m of CLIP_MODES) expect(modeOf(m)).toBe(m);
    expect(CLIP_MODES.map(viewOf)).toEqual(['large', 'side', 'bar', null]);
  });

  it('turns round its views with one key, and round the choices with one button', () => {
    expect(nextView('side')).toBe('large');
    expect(nextView('large')).toBe('bar');
    expect(nextView('bar')).toBe('side');
    expect([nextMode('first'), nextMode('side'), nextMode('audio'), nextMode('off')]).toEqual(['side', 'audio', 'off', 'first']);
    expect(nextMode('nonsense')).toBe('audio');
  });
});
