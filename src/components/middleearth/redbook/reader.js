// The Red Book, read: the book and its playing, apart from any room, so the
// study (./module.js) and Bag End in Hobbiton (../shire/bagend/) each hold
// one (the design: docs/superpowers/specs/2026-12-13-the-red-book-in-bag-end-design.md,
// lane 3). It keeps the book’s rules (./book.js), builds the spreads as they
// are wanted and lets the oldest go, lays them on the book (./book3d.js),
// hands the open spread’s lanterns, windows and fires to a few point lights
// in the scene (a change of count would build every lit material again),
// plays the toys and the finds into the keep, and cues the music. Its host
// owns the room, the camera, the music and the keep, and says how strong
// the Ring’s vision is.
//
//   createReader({ scene, mats, size, env, music, keep: { get, set }, tell, reduced, page })
//     → { book, group, step(dt, { vision, camera, focal }), turn(±1), goTo(id | index), open(), hold(on),
//         targets(close) → meshes to pick, describe(object) → { kind, … } | null,
//         play(d, { vision }) → true if it was the book’s, set({ page, turning, cover }), lay(),
//         get page, get state, get spread, get spreads, get frozen, dispose() }
//
// Events through `tell`: 'page' { index, id, title } as a spread lands; 'cover' {} once it is
// open; 'toy' { page, toy, name, say, who, clip, acts }; 'met' { who, name }; 'found' { page, name, all }.

import { createBook } from './book3d';
import { LAST, leaf as leafOf, newBook, open as openOf, pageFromAddress, place, stepBook, turnTo } from './book';
import { through } from './binding';
import { allFound, find as findIn, meet, touch } from './keep';
import { PAGES } from './pages';
import { buildSpread } from './spread';
import { choose, createLightPool } from '../../../lib/three/light/lightPool';

const KEEP_SPREADS = 4; // spreads kept painted; the oldest go
const POP_LIGHTS = 3; // the pop-up's point lights, lit or not

export function createReader({ scene, mats, size = 1, env = null, music, keep, tell = () => {}, reduced = false, page = null }) {
  const book = createBook({ mats, size, env });
  const pool = createLightPool(scene, POP_LIGHTS);
  const popLit = [];
  const asked = pageFromAddress(page);
  let bk = newBook({ reduced, page: asked ?? 0, cover: asked != null ? 1 : undefined });
  let landed = -1;
  let coverTold = bk.cover >= 1;
  let coverCued = bk.cover >= 1;
  let rose = false; // (the spread coming has been heard to stand)
  let arrivalBurst = asked == null && !reduced ? 0.9 : -1;
  let frozen = false; // (the checks’: a turn held where set() put it)

  // the spreads, built as they are wanted; the few last used are kept
  const spreads = new Map();
  const spreadAt = (i) => {
    if (!spreads.has(i)) {
      spreads.set(i, buildSpread(i, { mats, size }));
      for (const [k, s] of spreads) {
        if (spreads.size <= KEEP_SPREADS) break;
        if (k === i || k === bk.page || k === bk.turning?.from || k === bk.turning?.to || s === book.shown.left || s === book.shown.right) continue;
        s.dispose();
        spreads.delete(k);
      }
    } else {
      // (most recently used last)
      const s = spreads.get(i);
      spreads.delete(i);
      spreads.set(i, s);
    }
    return spreads.get(i);
  };

  // which spreads show where, the cover, the leaf, how open each stands
  const lay = () => {
    book.setThrough(through(place(bk), LAST));
    book.setCover(bk.cover);
    const tr = bk.turning;
    if (!tr) {
      const s = spreadAt(bk.page);
      book.show('left', s);
      book.show('right', s);
      book.setLeaf(null);
      s.set(openOf(bk));
      return;
    }
    const from = spreadAt(tr.from);
    const to = spreadAt(tr.to);
    const forward = tr.to > tr.from;
    const lt = leafOf(bk);
    from.set(openOf(bk, 'from'));
    to.set(openOf(bk, 'to'));
    // (while the spread going folds, it is all there is; then the leaf
    // lifts off it and the spread coming shows under the leaf, its own
    // side first and the other side once the leaf is over)
    if (lt <= 0) {
      book.show('left', from);
      book.show('right', from);
      book.setLeaf(null);
      return;
    }
    const over = lt > 0.5;
    book.show(forward ? 'right' : 'left', to);
    book.show(forward ? 'left' : 'right', over ? to : from);
    if (forward) book.setLeaf(lt, from, to);
    else book.setLeaf(1 - lt, to, from);
  };

  const begin = (to) => {
    const before = bk.turning;
    bk = turnTo(bk.cover < 1 ? { ...bk, cover: 1, rest: 0 } : bk, to);
    if (bk.turning && bk.turning !== before) {
      rose = false;
      music.cue('turn');
    }
  };

  const seen = (o) => {
    for (let x = o; x; x = x.parent) if (!x.visible) return false;
    return true;
  };

  const reader = {
    book,
    group: book.group,
    get page() {
      return bk.page;
    },
    get state() {
      return bk;
    },
    get spreads() {
      return spreads;
    },
    get frozen() {
      return frozen;
    },
    // the spread open now
    get spread() {
      return spreadAt(bk.page);
    },
    lay,
    // the book held where it lies (its pieces still drawn and ticked), or let go to open itself
    hold(on = true) {
      frozen = Boolean(on);
    },
    open() {
      if (bk.cover < 1) bk = { ...bk, rest: 0 };
    },
    turn(dir) {
      music.wake();
      const at = bk.turning ? (bk.queued ?? bk.turning.to) : bk.page;
      begin(at + Math.sign(dir));
    },
    goTo(id) {
      const i = typeof id === 'number' ? id : pageFromAddress(id);
      if (i == null) return;
      music.wake();
      begin(i);
    },
    // what can be picked on the book: its cover while it is shut, the pages
    // (`close`: the toys and finds on them too, when the reader is over it)
    targets(close = true) {
      const out = [];
      if (bk.cover < 1) out.push(book.halves.face);
      const s = bk.turning ? null : spreadAt(bk.page);
      if (s) {
        if (close) out.push(...s.pickable.filter(seen));
        out.push(...[...s.left.children, ...s.right.children].filter((o) => o.userData.ground));
      }
      return out;
    },
    describe(o, close = true) {
      if (!o) return null;
      if (o.userData.cover) return { kind: 'cover', name: 'The Red Book' };
      if (o.userData.ground) return close ? { kind: 'ground', side: o.userData.ground, name: null } : { kind: 'book', name: 'The Red Book' };
      if (bk.turning) return null;
      const s = spreadAt(bk.page);
      const st = s.pieceOf(o.userData.piece);
      if (!st) return null;
      const pg = PAGES[bk.page];
      if (st.spec.find) return { kind: 'find', st, name: pg.find.name };
      const toy = pg.toys.find((t) => t.id === st.spec.toy);
      return { kind: 'toy', st, toy, name: toy?.name ?? null };
    },
    // a touch on the book: the cover opens, a page’s edge turns, a toy plays, a find is found under the Ring
    play(d, { vision = 0 } = {}) {
      if (!d) return false;
      if (d.kind === 'cover') reader.open();
      else if (d.kind === 'ground') reader.turn(d.side === 'left' ? -1 : 1);
      else if (d.kind === 'find') {
        const pg = PAGES[bk.page];
        if (vision > 0.5 && !keep.get().found.includes(pg.id)) {
          keep.set(findIn(keep.get(), pg.id));
          tell('found', { page: pg.id, name: pg.find.name, all: allFound(keep.get()) });
          music.cue('find');
        }
      } else if (d.kind === 'toy' && d.toy) {
        const pg = PAGES[bk.page];
        const acts = spreadAt(bk.page).act(d.st.spec.id, d.st.spec.does ?? []);
        let k = touch(keep.get(), pg.id, d.toy.id);
        if (d.toy.who && !k.met.includes(d.toy.who)) {
          k = meet(k, d.toy.who);
          tell('met', { who: d.toy.who, name: d.toy.name });
          music.cue('met');
        }
        keep.set(k);
        tell('toy', { page: pg.id, toy: d.toy.id, name: d.toy.name, say: d.toy.say, who: d.toy.who ?? null, clip: d.toy.clip ?? null, acts });
      } else return false;
      return true;
    },
    // the book’s step: its rules, the cues, the drawing, the pop-up’s lights
    step(dt, { vision = 0, camera = null, focal = 600, quiet = false } = {}) {
      if (!frozen) bk = stepBook(bk, dt);
      if (!coverCued && bk.cover > 0) {
        coverCued = true;
        music.cue('cover');
      }
      if (!coverTold && bk.cover >= 1) {
        coverTold = true;
        tell('cover');
        if (!quiet) music.page(PAGES[bk.page]?.id ?? null);
      }
      if (bk.turning && !rose && bk.turning.t > 0.7) {
        rose = true;
        music.cue('rise');
      }
      if (!bk.turning && bk.page !== landed) {
        landed = bk.page;
        const p = PAGES[bk.page];
        const id = p?.id ?? (bk.page === PAGES.length ? 'met' : 'kept');
        tell('page', { index: bk.page, id, title: p?.title ?? null });
        if (bk.cover >= 1 && !quiet) music.page(id);
      }
      // the dragon goes up once the Shire has grown, the first time
      if (arrivalBurst > 0 && bk.cover >= 1 && bk.page === 0 && !bk.turning) {
        arrivalBurst -= dt;
        if (arrivalBurst <= 0) spreadAt(0).act('dragon', [{ act: 'burst', colour: '#9cff7a' }, { act: 'fly' }]);
      }
      lay();
      popLit.length = 0;
      for (const sp of new Set([book.shown.left, book.shown.right])) {
        sp?.tick(dt, vision);
        sp?.lights(popLit);
      }
      pool.set(choose(popLit, POP_LIGHTS, { eye: camera?.position, focal }));
    },
    // (the checks’: open the book at a page at once, a turn held, the cover held)
    set({ page: at, turning, cover } = {}) {
      frozen = false;
      if (turning) {
        const [from, to, t] = turning;
        bk = { ...newBook({ reduced: true, page: from }), reduced, turning: { from, to, t } };
        frozen = true;
      }
      if (at != null) {
        const i = typeof at === 'number' ? at : pageFromAddress(at);
        if (i != null) bk = { ...newBook({ reduced: true, page: i }), reduced };
      }
      if (cover != null) {
        bk = { ...bk, turning: null, cover, rest: 0 };
        frozen = true;
      }
      arrivalBurst = -1;
    },
    dispose() {
      pool.dispose();
      for (const s of spreads.values()) s.dispose();
      spreads.clear();
      book.dispose();
    },
  };
  return reader;
}
