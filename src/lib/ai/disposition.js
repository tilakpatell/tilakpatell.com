// Personal history is separate from a task: a scare passes, a witnessed
// encounter changes the next greeting. Original rules informed by the
// RDR2/enRage investigation (docs/research/2026-12-11-rdr2-enrage-npc-systems.md).
// No storage, clock or scene dependency; all time is supplied by step().
import { seeded } from '../seeded';

export const DISPOSITION = Object.freeze({ quiet: 8, friendlyEvery: 30, memories: 8, helpLimit: 32 });
const SEVERITY = Object.freeze({ shot: 0.35, blast: 0.65 });
const REPAIR_WAIT = 30; // maximum time for unit stress to settle at the slowest recovery rate
const unit = (x, fallback = 0) => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback;
const seconds = (x, limit) => Number.isFinite(x) ? Math.min(limit, Math.max(0, x)) : 0;
const decay = (value, rate, dt) => Math.max(0, value - rate * dt);
const increase = (value, gain) => Math.min(1, value + gain);
const soften = (value, cap, fraction) => value - Math.min(cap, fraction * value);
const validMemory = (m) => m && (m.kind === 'shot' || m.kind === 'blast' || m.kind === 'greet' || m.kind === 'apologise' || m.kind === 'help') && (m.by === 'player' || m.by === null);
const validHelp = (id) => {
  if (typeof id !== 'string' || !id.length || id.length > 128 || id.trim() !== id) return false;
  for (let i = 0; i < id.length; i++) if (id.charCodeAt(i) < 32 || id.charCodeAt(i) === 127) return false;
  return true;
};

// The storage boundary takes only these fields, never arbitrary saved objects.
export function readDisposition(value) {
  return {
    grievance: unit(value?.grievance),
    familiarity: unit(value?.familiarity),
    memories: Array.isArray(value?.memories)
      ? value.memories.slice(-DISPOSITION.memories).filter(validMemory).map(({ kind, by }) => ({ kind, by }))
      : [],
    repair: value?.repair === true,
    repairWait: value?.repair === true ? seconds(value.repairWait, REPAIR_WAIT) : 0,
    friendlyWait: seconds(value?.friendlyWait, DISPOSITION.friendlyEvery),
    helped: Array.isArray(value?.helped) ? [...new Set(value.helped.slice(0, DISPOSITION.helpLimit).filter(validHelp))] : [],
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
  let { grievance, familiarity, repair, repairWait, friendlyWait } = history;
  const memories = history.memories;
  const helped = history.helped;
  const stressRate = 0.025 + 0.035 * traits.nerve;
  let stress = 0;
  let clock = 0;
  let lastThreat = -Infinity;
  let witnessed = 0;
  let episode = null;
  const remember = (kind, by) => {
    const entry = { kind, by };
    memories.push(entry);
    if (memories.length > DISPOSITION.memories) memories.splice(0, memories.length - DISPOSITION.memories);
    return entry;
  };
  const canGreet = () => friendlyWait <= 0 && stress <= 0.25;
  const canApologise = () => repair && grievance > 0 && repairWait <= 0 && clock - lastThreat >= DISPOSITION.quiet && stress <= 0.25;
  // Save the wait to become receptive, not the panic itself. Returning to
  // the scene cannot bypass the quiet interval or the last scare's recovery.
  const remainingRepair = () => repair ? Math.min(REPAIR_WAIT, Math.max(repairWait, DISPOSITION.quiet - (clock - lastThreat), (stress - 0.25) / stressRate, 0)) : 0;
  const snapshot = () => ({ grievance, familiarity, memories: memories.map((m) => ({ ...m })), repair, repairWait: remainingRepair(), friendlyWait, helped: [...helped] });

  return {
    traits,
    step(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      clock += dt;
      stress = decay(stress, stressRate, dt);
      grievance = decay(grievance, 0.0002 + 0.0005 * traits.forgiving, dt);
      familiarity = decay(familiarity, 0.00005, dt);
      repairWait = decay(repairWait, 1, dt);
      friendlyWait = decay(friendlyWait, 1, dt);
    },
    notice({ kind, by = null, witnessed: recognised = false, id = null } = {}) {
      if (kind === 'greet') {
        if (!canGreet()) return false;
        friendlyWait = DISPOSITION.friendlyEvery;
        familiarity = increase(familiarity, 0.16 + 0.08 * traits.sociability);
        // A friendly word matters; it cannot buy forgiveness on demand.
        remember('greet', 'player');
        return true;
      }
      if (kind === 'apologise') {
        if (!canApologise()) return false;
        grievance = soften(grievance, 0.12, 0.25);
        repair = false;
        repairWait = 0;
        remember('apologise', 'player');
        return true;
      }
      if (kind === 'help') {
        if (!validHelp(id) || helped.includes(id) || helped.length >= DISPOSITION.helpLimit) return false;
        // Keep the credited IDs even after their diary entries fade. A full
        // record refuses new rewards instead of forgetting what already paid.
        helped.push(id);
        familiarity = increase(familiarity, 0.18);
        grievance = soften(grievance, 0.12, 0.2);
        remember('help', 'player');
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
        repair = true;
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
        canApologise: canApologise(), canGreet: canGreet(), helped: helped.length, lastHelp: helped.at(-1) ?? null,
        mood: wary ? 'wary' : familiarity >= 0.3 ? 'familiar' : 'calm',
        greets: !wary && stress < 0.25,
        startle: 0.8 + 0.4 * (1 - traits.nerve),
        recover: 0.85 + 0.4 * (1 - traits.forgiving) + 0.25 * stress,
      };
    },
    save: snapshot,
  };
}
