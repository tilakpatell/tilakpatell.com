// Personal history is separate from a task: a scare passes, a witnessed
// encounter changes the next greeting. Original rules informed by the
// RDR2/enRage investigation (docs/research/2026-12-11-rdr2-enrage-npc-systems.md).
// No storage, clock or scene dependency; all time is supplied by step().
import { seeded } from '../seeded';

export const DISPOSITION = Object.freeze({ quiet: 8, friendlyEvery: 30, memories: 8 });
const SEVERITY = Object.freeze({ shot: 0.35, blast: 0.65 });
const unit = (x, fallback = 0) => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback;
const decay = (value, rate, dt) => Math.max(0, value - rate * dt);
const increase = (value, gain) => Math.min(1, value + gain);
const validMemory = (m) => m && (m.kind === 'shot' || m.kind === 'blast' || m.kind === 'greet') && (m.by === 'player' || m.by === null);

// The storage boundary takes only these fields, never arbitrary saved objects.
export function readDisposition(value) {
  return {
    grievance: unit(value?.grievance),
    familiarity: unit(value?.familiarity),
    memories: Array.isArray(value?.memories)
      ? value.memories.slice(-DISPOSITION.memories).filter(validMemory).map(({ kind, by }) => ({ kind, by }))
      : [],
  };
}

export function createDisposition({ seed = 1, saved = null, traits: given = null } = {}) {
  const rand = seeded(seed);
  const traits = Object.freeze({
    nerve: unit(given?.nerve, 0.2 + rand() * 0.6),
    sociability: unit(given?.sociability, 0.2 + rand() * 0.6),
    forgiving: unit(given?.forgiving, 0.2 + rand() * 0.6),
  });
  const history = readDisposition(saved);
  let { grievance, familiarity } = history;
  const memories = history.memories;
  let stress = 0;
  let clock = 0;
  let lastThreat = -Infinity;
  let lastFriendly = -Infinity;
  let witnessed = 0;
  let episode = null;
  const remember = (kind, by) => {
    const entry = { kind, by };
    memories.push(entry);
    if (memories.length > DISPOSITION.memories) memories.splice(0, memories.length - DISPOSITION.memories);
    return entry;
  };
  const snapshot = () => ({ grievance, familiarity, memories: memories.map((m) => ({ ...m })) });

  return {
    traits,
    step(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      clock += dt;
      stress = decay(stress, 0.025 + 0.035 * traits.nerve, dt);
      grievance = decay(grievance, 0.0002 + 0.0005 * traits.forgiving, dt);
      familiarity = decay(familiarity, 0.00005, dt);
    },
    notice({ kind, by = null, witnessed: recognised = false } = {}) {
      if (kind === 'greet') {
        if (clock - lastFriendly < DISPOSITION.friendlyEvery || stress > 0.25) return false;
        lastFriendly = clock;
        familiarity = increase(familiarity, 0.16 + 0.08 * traits.sociability);
        // A friendly word matters; it cannot buy forgiveness on demand.
        remember('greet', 'player');
        return true;
      }
      if (!Object.hasOwn(SEVERITY, kind)) return false;
      const severity = SEVERITY[kind];
      const fresh = clock - lastThreat >= DISPOSITION.quiet;
      if (fresh) {
        witnessed = 0;
        episode = remember(kind, null);
      }
      lastThreat = clock;
      stress = Math.max(stress, unit(severity + 0.3 * (1 - traits.nerve)));
      // A bang may be heard first and its source recognised later. Only
      // the newly witnessed severity counts; alternating shot/blast cannot
      // turn one sustained incident into an unlimited grievance.
      const blame = by === 'player' && recognised === true;
      const extra = blame ? Math.max(0, severity - witnessed) : 0;
      if (extra > 0) {
        grievance = increase(grievance, extra * (0.7 + 0.3 * (1 - traits.forgiving)));
        witnessed = Math.max(witnessed, severity);
        episode.by = 'player';
        episode.kind = kind;
      }
      // Hearing a stronger event does not identify its culprit. Once the
      // episode has a witnessed source, its diary records only that evidence.
      if (episode?.by === null && severity > SEVERITY[episode.kind]) episode.kind = kind;
      return fresh || extra > 0;
    },
    view({ history: includeHistory = true } = {}) {
      const wary = grievance >= 0.25;
      return {
        grievance, familiarity, stress,
        ...(includeHistory ? { memories: memories.map((m) => ({ ...m })) } : {}),
        mood: wary ? 'wary' : familiarity >= 0.3 ? 'familiar' : 'calm',
        greets: !wary && stress < 0.25,
        startle: 0.8 + 0.4 * (1 - traits.nerve),
        recover: 0.85 + 0.4 * (1 - traits.forgiving) + 0.25 * stress,
      };
    },
    save: snapshot,
  };
}
