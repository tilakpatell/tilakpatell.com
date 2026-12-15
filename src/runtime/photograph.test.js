import { describe, expect, it, vi } from 'vitest';
import { PHOTO, bindPhoto, fileName, photograph, wantsPhoto } from './photograph';

const key = (over = {}) => ({ code: 'KeyI', repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: { tagName: 'BODY' }, ...over });

describe('the photograph’s key', () => {
  it('is I, bare, on the universe map and in the planet flight', () => {
    expect(PHOTO).toMatchObject({ w: 3840, h: 2160, key: 'KeyI' });
    expect(wantsPhoto(key(), 'universe')).toBe(true);
    expect(wantsPhoto(key(), 'flight')).toBe(true);
  });
  it('is nobody else’s: Hogwarts keeps I for the cloak, and a world not up takes nothing', () => {
    expect(wantsPhoto(key(), 'hogwarts')).toBe(false);
    expect(wantsPhoto(key(), null)).toBe(false);
  });
  it('is not a held key, a chord, another key, or a letter typed into a field', () => {
    expect(wantsPhoto(key({ repeat: true }), 'universe')).toBe(false);
    for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey']) expect(wantsPhoto(key({ [mod]: true }), 'universe')).toBe(false);
    expect(wantsPhoto(key({ code: 'KeyO' }), 'universe')).toBe(false);
    expect(wantsPhoto(key({ target: { tagName: 'INPUT' } }), 'universe')).toBe(false);
    expect(wantsPhoto(key({ target: { tagName: 'DIV', isContentEditable: true } }), 'universe')).toBe(false);
    expect(wantsPhoto(null, 'universe')).toBe(false);
  });
});

describe('the file', () => {
  it('is named for the world and the moment', () => {
    expect(fileName('universe', new Date(2026, 11, 14, 21, 30, 5))).toBe('tilakpatell-universe-2026-12-14-213005.png');
    expect(fileName('../x y', new Date(2026, 0, 2, 3, 4, 5))).toBe('tilakpatell-xy-2026-01-02-030405.png');
    expect(fileName('', new Date(2026, 0, 2, 3, 4, 5))).toBe('tilakpatell-view-2026-01-02-030405.png');
  });
});

describe('photograph', () => {
  // a stand-in runtime: its resize is taken at the next frame, where the copy is made
  const fake = ({ draws = true } = {}) => {
    const log = [];
    const gfx = {
      size: { w: 1280, h: 720 },
      ratio: 1.5,
      setRatio(r) {
        gfx.ratio = r;
        log.push(['ratio', r]);
      },
    };
    let pending = null;
    let copy = null;
    const rt = {
      gfx,
      loading: null,
      current: { module: { id: 'universe' } },
      resize(w, h) {
        pending = { w, h };
        log.push(['resize', w, h]);
      },
      snapshotTo(host) {
        copy = () => host.appendChild({ width: Math.floor(gfx.size.w * gfx.ratio), height: Math.floor(gfx.size.h * gfx.ratio), toBlob: (cb) => cb({ size: 123 }) });
        return () => log.push(['release']);
      },
    };
    const frame = async () => {
      if (pending) {
        gfx.size = pending;
        pending = null;
      }
      if (draws) copy?.();
      copy = null;
    };
    const doc = {
      createElement: () => {
        const kids = [];
        return {
          appendChild: (k) => kids.push(k),
          get firstChild() {
            return kids[0] ?? null;
          },
        };
      },
    };
    return { rt, gfx, log, frame, doc };
  };

  it('draws the frame at 3840 × 2160 at one pixel a point, copies it, and puts the size and ratio back', async () => {
    const { rt, gfx, log, frame, doc } = fake();
    const shot = await photograph(rt, { doc, frame });
    expect(shot).toMatchObject({ w: 3840, h: 2160 });
    expect(log).toEqual([['ratio', 1], ['resize', 3840, 2160], ['release'], ['ratio', 1.5], ['resize', 1280, 720]]);
    expect(gfx.ratio).toBe(1.5);
  });

  it('saves nothing where no frame is drawn, and still puts everything back', async () => {
    const { rt, log, frame, doc } = fake({ draws: false });
    let t = 0;
    expect(await photograph(rt, { doc, frame, now: () => (t += 1000), wait: 5000 })).toBe(null);
    expect(log.slice(-3)).toEqual([['release'], ['ratio', 1.5], ['resize', 1280, 720]]);
  });

  it('takes none while a world is loading or with no world up, and one at a time', async () => {
    const a = fake();
    a.rt.loading = { id: 'flight' };
    expect(await photograph(a.rt, { doc: a.doc, frame: a.frame })).toBe(null);
    expect(a.log).toEqual([]);
    const b = fake();
    b.rt.current = null;
    expect(await photograph(b.rt, { doc: b.doc, frame: b.frame })).toBe(null);
    const c = fake();
    const first = photograph(c.rt, { doc: c.doc, frame: c.frame });
    const second = photograph(c.rt, { doc: c.doc, frame: vi.fn() });
    expect(await second).toBe(null);
    expect(await first).toMatchObject({ w: 3840 });
  });

  it('does not put a size back on a world that left meanwhile', async () => {
    const { rt, log, doc } = fake();
    const frame = async () => {
      rt.current = { module: { id: 'flight' } };
    };
    expect(await photograph(rt, { doc, frame })).toBe(null);
    expect(log.filter((e) => e[0] === 'resize')).toEqual([['resize', 3840, 2160]]);
  });
});

describe('the key’s binding', () => {
  it('listens on the way down, since a world stops its keys before they come back up, and lets go', () => {
    const win = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const undo = bindPhoto({}, win);
    expect(win.addEventListener).toHaveBeenCalledWith('keydown', expect.any(Function), true);
    undo();
    expect(win.removeEventListener).toHaveBeenCalledWith('keydown', win.addEventListener.mock.calls[0][1], true);
    expect(bindPhoto(null, win)()).toBeUndefined();
  });
});
