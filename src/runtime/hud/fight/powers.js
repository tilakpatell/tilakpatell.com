// The powers as plain strokes (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.4, and its first
// amendment): a glyph each, no tile, in a ring that grows as it charges or cools and is whole when ready (the missile
// lock's grammar); the glyph ink when ready, the accent while on, faint while cooling. A refused press nudges the glyph
// three units once and shows its ring's share in amber for 1.5 s (its why goes in the caution line: caution.js). A
// power's key cap shows until it has been used three times, and for 5 s after the hand changes; by touch, never.
// Each power's strokes are about its own middle; `x` is its place along the row. Pure.
import { LOOK } from './look.js';

export const POWERS = Object.freeze({ ring: 15, glyph: 20, pitch: 54 });
const NUDGE = 0.2; // (seconds a refused glyph stands aside)
const REFUSED = 1.5; // (seconds its share shows in amber)
const USES = 3; // (uses before its cap goes)
const HAND = 5; // (seconds the caps come back when the hand changes)

export const powersOf = (list, { uses = {}, now = 0, hand = 'keys', handChangedAt = -Infinity } = {}) =>
  list.map((p, i) => {
    const x = (i - (list.length - 1) / 2) * POWERS.pitch;
    const refused = p.refusedAt != null && now >= p.refusedAt && now - p.refusedAt < REFUSED;
    const nudged = refused && now - p.refusedAt < NUDGE;
    const r = POWERS.ring;
    const share = Math.max(0, Math.min(1, p.charge ?? 1));
    let ring;
    if (p.state === 'cool' || refused) {
      ring = [{ role: refused ? 'amber' : 'ink', w: LOOK.line, arc: [0, 0, r, 0, 360 * share], tag: 'ring' }];
      if (share < 1) ring.push({ role: 'faint', w: LOOK.line, arc: [0, 0, r, 360 * share, 360], tag: 'ring' });
    } else ring = [{ role: p.state === 'on' ? 'accent' : 'ink', w: LOOK.line, arc: [0, 0, r, 0, 360], tag: 'ring' }];
    const glyph = {
      role: p.state === 'on' ? 'accent' : p.state === 'cool' ? 'faint' : 'ink',
      w: LOOK.line,
      glyph: p.glyph,
      at: [nudged ? 3 : 0, 0],
      size: POWERS.glyph,
    };
    const teach = (uses[p.id] ?? 0) < USES || now - handChangedAt < HAND;
    return { id: p.id, x, strokes: [...ring, glyph], cap: hand !== 'touch' && teach ? (p.key ?? null) : null };
  });
