// The walk's rules (scripts/game-ui-walk.mjs): what counts as reading order, a visible focus, one level back, a
// dead end, the cap of the hand, a finger's hit area, a state kept, and the site's names for one act. Pure, tested
// (rules.test.mjs); the in-page probe (probe.mjs) measures, these judge.
//
//   readingOrder(boxes)                   → { inOrder, breaks: [{ at, from, to }] }: the boxes in the order reached
//   reachSummary(all, visited)            → { reached, of, never: [words], movesTo: { id: moves } }
//   focusVisible({ off, off2, on })       → { verdict: 'visible'|'faint'|'small'|'none', share, contrast }
//                                           RGBA of the control's box (padded) unfocused twice and focused once
//   contrast(rgbA, rgbB)                  → the WCAG ratio
//   backLevel(before, after)              → 'one' | 'all' | 'none' | 'deeper': depths, 0 the game
//   deadEnds({ keys, pad, touch })        → the hands with no way out (true: a way out; null: not tried)
//   capFits(cap, hand, family)            → { fits, why }: a cap shown while `hand` ('keys'|'pad'|'touch') is in use
//   hitFindings([{ words, box }], coarse) → { under: [...], close: [{ a, b, gap }] }: RULES.md UI 2, and 8 px apart
//   gapBetween(a, b)                      → px between two boxes, 0 when they cross
//   keptState(before, after)              → the fields that came back different: tab, page, scroll (±2 px), focus
//   wordsTable([{ act, words, where }])   → [{ act, names: [{ words, where: [...] }] }], sorted
import { hitFloor } from '../devices.mjs';

const BAND = 8; // px: a row's controls a little out of line are still one row
const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

// b follows a in reading order: below it (its top past a's middle, and not overlapping its rows), or in a's row and
// to its right. A control beside a taller one (a column beside a column) reads down the column first.
function follows(a, b) {
  const rows = overlap(a.top, a.bottom, b.top, b.bottom);
  const sameRow = rows > Math.min(a.height, b.height) / 2 || Math.abs(a.top - b.top) <= BAND;
  if (sameRow) return b.left >= a.left - 1;
  if (b.top >= a.top + BAND) {
    // (lower: in reading order unless it sits wholly left of a column that a still has to finish)
    return true;
  }
  // higher: only a column to the right (b wholly right of a and starting at or under a's top row)
  return b.left >= a.right - 1 && b.top >= a.top - Math.max(BAND, a.height);
}

export function readingOrder(boxes) {
  const breaks = [];
  for (let i = 1; i < boxes.length; i++) if (!follows(boxes[i - 1], boxes[i])) breaks.push({ at: i, from: boxes[i - 1], to: boxes[i] });
  return { inOrder: breaks.length === 0, breaks };
}

export function reachSummary(all, visited) {
  const movesTo = {};
  visited.forEach((id, i) => {
    if (!(id in movesTo)) movesTo[id] = i;
  });
  const never = all.filter((c) => !(c.id in movesTo)).map((c) => c.words);
  return { reached: all.length - never.length, of: all.length, never, movesTo };
}

const lin = (c) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const NOISE = 16; // a channel's change under this is the encoder's, not a ring
const SHARE = 0.02; // a ring is at least this share of the padded box
const RING = 3; // WCAG 1.4.11: a focus indicator against what is round it
const moved = (a, b, i) => Math.abs(a[i] - b[i]) > NOISE || Math.abs(a[i + 1] - b[i + 1]) > NOISE || Math.abs(a[i + 2] - b[i + 2]) > NOISE;

export function focusVisible({ off, off2 = off, on }) {
  const n = Math.floor(Math.min(off.length, off2.length, on.length) / 4);
  let steady = 0;
  const ratios = [];
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (moved(off, off2, i)) continue; // (the picture behind moved here: no telling)
    steady++;
    if (moved(off, on, i)) ratios.push(contrast([on[i], on[i + 1], on[i + 2]], [off[i], off[i + 1], off[i + 2]]));
  }
  if (!ratios.length || !steady) return { verdict: 'none', share: 0, contrast: 1 };
  ratios.sort((x, y) => x - y);
  // (the ring's contrast: the 75th percentile of what changed, so a few smoothed edge pixels do not decide it)
  const c = ratios[Math.min(ratios.length - 1, Math.floor(ratios.length * 0.75))];
  const share = ratios.length / steady;
  const verdict = share < SHARE ? 'small' : c < RING ? 'faint' : 'visible';
  return { verdict, share: Math.round(share * 1000) / 1000, contrast: Math.round(c * 100) / 100 };
}

export function backLevel(before, after) {
  if (after === before) return 'none';
  if (after > before) return 'deeper';
  if (after === before - 1) return 'one';
  return 'all';
}

export const deadEnds = (ways) => Object.entries(ways).filter(([, v]) => v === false).map(([k]) => k);

// What a cap names. Both: a letter a pad also has, and the arrows (the D-pad's). Pad: a pad's own names.
const PAD_ONLY = /^(LB|RB|LT|RT|LS|RS|L1|R1|L2|R2|L3|R3|Start|View|Menu|Back|Select|Options|Create|Share|Guide|PS|D-pad|✕|○|□|△|Cross|Circle|Square|Triangle)$/i;
const XBOX = /^(A|B|X|Y|LB|RB|LT|RT|LS|RS|View|Menu|Back|Start)$/i;
const BOTH = /^(A|B|X|Y|↑|↓|←|→|⇧)$/;
// A key: one character, a named key, a click, or keys together ("Ctrl+K", "Ctrl K"). Anything else is a word (a
// gesture, an on-screen button's name), which no hand is wrong to be shown.
const KEY = /^(\S|F\d{1,2}|Esc|Escape|Enter|Return|Space|Tab|Shift|Ctrl|Control|Alt|Option|Cmd|Command|⌘|⌥|⇧|Backspace|Delete|Del|Home|End|PgUp|PgDn|Page Up|Page Down|Click|Right-click|Scroll)$/i;
const isKey = (c) => KEY.test(c) || c.split(/\s*\+\s*|\s+/).every((p) => KEY.test(p));
const kindOf = (cap) => {
  const c = String(cap ?? '').trim();
  if (!c) return null;
  if (BOTH.test(c)) return 'both';
  if (PAD_ONLY.test(c)) return 'pad';
  return isKey(c) ? 'key' : 'word';
};

export function capFits(cap, hand, family = 'generic') {
  const kind = kindOf(cap);
  if (!kind || kind === 'word') return { fits: true, why: '' };
  if (hand === 'touch') return { fits: false, why: `a cap (${cap}) on a touch screen` };
  if (hand === 'keys') return kind === 'pad' ? { fits: false, why: `a pad's button (${cap}) while the keys are in use` } : { fits: true, why: '' };
  if (kind === 'key') return { fits: false, why: `a key (${cap}) while a pad is in the hand` };
  if (family === 'playstation' && XBOX.test(String(cap).trim()) && !/^Start$/i.test(String(cap).trim())) return { fits: false, why: `an Xbox name (${cap}) on a PlayStation pad` };
  return { fits: true, why: '' };
}

export function gapBetween(a, b) {
  const dx = Math.max(0, b.left - a.right, a.left - b.right);
  const dy = Math.max(0, b.top - a.bottom, a.top - b.bottom);
  return Math.hypot(dx, dy);
}

const APART = 8;
export function hitFindings(controls, coarse) {
  const floor = hitFloor(coarse);
  const under = controls.filter((c) => Math.min(c.box.width, c.box.height) < floor).map((c) => ({ words: c.words, width: Math.round(c.box.width), height: Math.round(c.box.height) }));
  const close = [];
  for (let i = 0; i < controls.length; i++)
    for (let j = i + 1; j < controls.length; j++) {
      const gap = gapBetween(controls[i].box, controls[j].box);
      if (gap < APART) close.push({ a: controls[i].words, b: controls[j].words, gap: Math.round(gap) });
    }
  return { under, close };
}

export function keptState(before, after) {
  const differ = [];
  for (const k of ['tab', 'page']) if ((before?.[k] ?? null) !== (after?.[k] ?? null)) differ.push(k);
  if (Math.abs((before?.scroll ?? 0) - (after?.scroll ?? 0)) > 2) differ.push('scroll');
  if ((before?.focus ?? null) !== (after?.focus ?? null)) differ.push('focus');
  return differ;
}

export function wordsTable(entries) {
  const acts = new Map();
  for (const { act, words, where } of entries) {
    if (!acts.has(act)) acts.set(act, new Map());
    const names = acts.get(act);
    if (!names.has(words)) names.set(words, new Set());
    names.get(words).add(where);
  }
  return [...acts.keys()].sort().map((act) => ({
    act,
    names: [...acts.get(act).entries()].sort(([a], [b]) => a.localeCompare(b)).map(([words, where]) => ({ words, where: [...where].sort() })),
  }));
}
