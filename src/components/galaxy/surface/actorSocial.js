// Deliberate attention borrows a few seconds, never a destination or a place.
// Pure rules; actors.js supplies presence, danger, the clock and the exact ray.
export const SOCIAL = Object.freeze({ reach: 3.2, floor: 3, eyes: 1.6, attention: 4, resume: 4, reply: 1.5 });
const point = (p) => p && [p.x, p.y, p.z].every(Number.isFinite);

export function reachable(person, you, { zone = null, reach = SOCIAL.reach, clear = null } = {}) {
  if (!person?.available || !point(person) || !point(you) || !Number.isFinite(person.eye)) return false;
  const distance = Number.isFinite(person.reach) ? person.reach : reach;
  if (!Number.isFinite(distance) || distance <= 0 || (person.zone ?? null) !== zone) return false;
  if (Math.abs(person.y - you.y) > SOCIAL.floor || Math.hypot(person.x - you.x, person.z - you.z) > distance) return false;
  return Boolean(clear?.({ x: person.x, y: person.eye, z: person.z }, { x: you.x, y: you.y + SOCIAL.eyes, z: you.z }));
}

export function beginAttention(previous, clock) {
  if (!Number.isFinite(clock)) return previous ?? null;
  if (previous && clock < previous.ready) return previous;
  return { until: clock + SOCIAL.attention, ready: clock + SOCIAL.attention + SOCIAL.resume };
}

export const attentionAt = (lease, clock, eligible) => Boolean(eligible && lease && Number.isFinite(clock) && clock < lease.until);

export function socialChoices(feeling, ready = true) {
  if (!ready) return [];
  return [
    ...(feeling.canGreet ? [{ intent: 'greet', label: 'Greet' }] : []),
    { intent: 'work', label: 'Ask about their day' },
    ...(feeling.canApologise ? [{ intent: 'apologise', label: 'Apologise' }] : []),
  ];
}

const USING = Object.freeze({ work: "I’m working here. Still a bit to do.", rest: "I’m taking a rest.", food: "I’m stopping for something to eat.", drink: "I’m having a drink.", shop: "I’m looking over the goods.", social: "I’m spending a little time with the others." });
const GOING = Object.freeze({ work: "I’m on my way to do some work.", rest: "I’m going to find a place to rest.", food: "I’m going to get something to eat.", drink: "I’m going to get a drink.", shop: "I’m on my way to the shops.", social: "I’m going to meet the others." });
const activityKind = (want) => want?.clip === 'drink' ? 'drink' : want?.kind;

export function contextLine(intent, spec = {}, brain = {}, feeling = {}) {
  if (intent === 'apologise') return feeling.mood === 'wary' ? "I heard you. That doesn’t mean I forget. Give me some room." : "All right. Just be more careful around us.";
  if (intent === 'greet') {
    if (feeling.mood === 'wary') return feeling.helped ? 'I remember your help. Be careful around us.' : "You can talk. Just don’t bring more trouble.";
    if (feeling.helped) return 'Good to see you. I remember your help.';
    return feeling.mood === 'familiar' ? 'Good to see you again.' : 'Hello there.';
  }
  if (intent !== 'work') return null;
  if (feeling.stress > 0.25) return 'I’m still shaken. Give me a moment.';
  const activity = brain.use?.want;
  const line = activity ? USING[activityKind(activity)] ?? "I’m occupied here for a moment."
    : brain.want ? GOING[activityKind(brain.want)] ?? "I’m on my way to something."
      : spec.path ? "I’m making my rounds."
        : brain.to ? "I’m heading on. Walk with me a little."
          : spec.sit ? "I’m taking a seat for a while." : 'Just taking a moment.';
  return feeling.mood === 'wary' ? `${line} Please give me some room.` : line;
}
