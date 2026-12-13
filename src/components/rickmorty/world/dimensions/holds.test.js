import { describe, expect, it } from 'vitest';
import { HOLDS, HOLD_VERB } from './holds';
import { DESTINATIONS, destinationById } from './destinations';
import { HOTSPOTS } from '../rules';
import { TUNING } from '../games/hold';

const GAMES = ['power', 'deal', 'freeze', 'find', 'sequence', 'rhythm', 'climb'];

describe('the rings to hold', () => {
  it('stand at places reached past hunters, with no game of their own, and leave the story’s tasks as they were', () => {
    for (const id of Object.keys(HOLDS)) {
      const d = destinationById(id);
      expect(d, id).toBeTruthy();
      expect(GAMES.some((k) => d[k]), id).toBe(false);
      expect(d.people.some((p) => p.ai?.hunt && !p.ai.hunt.duel) || d.extras.some((e) => e.ai?.hunt), `${id} has hunters`).toBe(true);
      expect(d.tasks.map((t) => t.id), id).not.toContain(d.hold.spot);
    }
    expect(DESTINATIONS.filter((d) => d.hold).map((d) => d.id).sort()).toEqual(Object.keys(HOLDS).sort());
  });

  it('give each its spot, pressed to start, among the world’s hotspots', () => {
    for (const id of Object.keys(HOLDS)) {
      const d = destinationById(id);
      const h = d.hotspots.find((s) => s.id === d.hold.spot);
      expect(h, id).toMatchObject({ verb: HOLD_VERB, x: d.hold.x, z: d.hold.z, area: id });
      expect(d.acts[d.hold.spot], id).toBe('hold-start');
      expect(HOTSPOTS.filter((s) => s.id === d.hold.spot), id).toHaveLength(1);
    }
  });

  it('lay each ring clear of its place’s solids, spots, people and way in and out, inside its box', () => {
    const R = TUNING.r + 0.5;
    for (const id of Object.keys(HOLDS)) {
      const d = destinationById(id);
      const { x, z } = d.hold;
      const { x0, x1, z0, z1 } = d.area;
      expect(x - R > x0 && x + R < x1 && z - R > z0 && z + R < z1, `${id} in its box`).toBe(true);
      for (const s of d.solids) {
        if (s.r != null) expect(Math.hypot(x - s.x, z - s.z), `${id}: ${s.id}`).toBeGreaterThan(s.r + R);
        else {
          const across = Math.abs(Math.sin(s.turn ?? 0)) > 0.5;
          const hw = (across ? s.d : s.w) / 2 + R;
          const hd = (across ? s.w : s.d) / 2 + R;
          expect(Math.abs(x - s.x) >= hw || Math.abs(z - s.z) >= hd, `${id}: ${s.id}`).toBe(true);
        }
      }
      for (const h of d.hotspots) if (h.id !== d.hold.spot) expect(Math.hypot(x - h.x, z - h.z), `${id}: ${h.id}`).toBeGreaterThan(R + 1);
      for (const p of [...d.people, ...d.extras]) expect(Math.hypot(x - p.x, z - p.z), `${id}: someone`).toBeGreaterThan(R);
      for (const p of [d.arrive, d.back]) expect(Math.hypot(x - p.x, z - p.z), `${id}: the way`).toBeGreaterThan(4);
    }
  });
});
