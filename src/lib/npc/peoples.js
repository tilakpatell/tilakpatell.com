// The peoples of the generated universe: who lives past the authored map's
// rim, how their names sound, what they are built like, where they live, what
// they tend to be in a fight, and how each takes every other. Original to the
// site (the living cast's design, “Who”). A fandom's factions are not here:
// they reach the cast through their own adapter, unchanged.
//
// A relation is one of RELATIONS with a strength 0 … 1, read one way (how a
// takes b; b may take a otherwise). Two peoples that hunt each other fight
// when they meet, with or without you; the off-screen tick (offline.js) reads
// the same table.
//
// PEOPLES: [{ id, name, one, sounds: { starts, middles, ends }, body, ships,
//   homes: [region kind], roles: { role: weight }, kit: [piece], palettes,
//   voice, words: { [salient kind]: [epithet] }, takes: { [people]: [kind, strength] } }]
// ROLES, RELATIONS
// peopleOf(id) → the row, or null
// peoplesOf(regionKind) → the ids of those who live there (all, for a kind nobody claims)
// relation(a, b) → { kind, strength } ('kin' for a people and itself, 'ignores' for a stranger)
// rolesOf(id) → { role: weight }

export const ROLES = Object.freeze(['fodder', 'harasser', 'heavy', 'sniper', 'caller', 'ace', 'trader', 'watcher', 'drifter']);
export const RELATIONS = Object.freeze(['ignores', 'hunts', 'fears', 'trades']);

// Frozen all the way down, so no caller changes a people for every other.
const deep = (v) => {
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) deep(v[k]);
    Object.freeze(v);
  }
  return v;
};

export const PEOPLES = deep([
  {
    id: 'warden',
    name: 'the Wardens',
    one: 'Warden',
    // hard and short: a name that is a command
    sounds: { starts: ['Kor', 'Dra', 'Tav', 'Brun', 'Hask', 'Grom'], middles: ['', '', 'a', 'o'], ends: ['ek', 'un', 'ald', 'oth', 'ric', 'and'] },
    body: 'biped',
    ships: 'blunt plated cutters, slow to turn and hard to stop',
    homes: ['forge', 'cradle'],
    roles: { heavy: 3, caller: 2, fodder: 3, sniper: 1, ace: 1, watcher: 1 },
    kit: ['pauldron', 'visor', 'shield-plate', 'tabard', 'rivet-crown'],
    palettes: 6,
    voice: 'low',
    words: {
      maimed: ['Riveted', 'Patched', 'Half-Plated'],
      downedYou: ['Breaker', 'Gatekeeper', 'Iron-Handed'],
      humiliated: ['Unbuckled', 'Dented', 'Hollow'],
      fled: ['Tactful', 'Withdrawn', 'Recalled'],
      youFled: ['Unbudged', 'Standing', 'Bulwark'],
      met: ['Watchful', 'Square', 'Steady'],
    },
    takes: { rime: ['hunts', 0.9], lumen: ['trades', 0.7], ashkin: ['ignores', 0.3], chorus: ['hunts', 0.6] },
  },
  {
    id: 'rime',
    name: 'the Rime raiders',
    one: 'Rimer',
    // breathy and cold: long vowels after a hiss
    sounds: { starts: ['Sk', 'Hje', 'Vael', 'Isk', 'Frae', 'Sva'], middles: ['', 'a', 'i'], ends: ['ith', 'aal', 'ren', 'veth', 'yrr', 'oss'] },
    body: 'quadruped',
    ships: 'long-legged hunters with ice on their hulls, quick and thin-skinned',
    homes: ['ice', 'deep'],
    roles: { harasser: 4, ace: 2, fodder: 2, caller: 1, sniper: 1 },
    kit: ['frost-mane', 'tusk-rings', 'hide-cloak', 'claw-caps', 'bone-tally'],
    palettes: 6,
    voice: 'rasp',
    words: {
      maimed: ['Frostbitten', 'Cracked', 'Thrice-Thawed'],
      downedYou: ['Pack-Leader', 'Long-Tooth', 'Cold-Eyed'],
      humiliated: ['Hungry', 'Thin', 'Pelt-Less'],
      fled: ['Quick-Foot', 'Snow-Gone', 'Far-Runner'],
      youFled: ['Tracker', 'Scent-Holder', 'Patient'],
      met: ['Grey', 'Pale', 'Restless'],
    },
    takes: { warden: ['fears', 0.6], lumen: ['hunts', 0.8], ashkin: ['trades', 0.4], chorus: ['hunts', 0.5] },
  },
  {
    id: 'lumen',
    name: 'the Lumen',
    one: 'Lumen',
    // soft and open: all vowel and hum
    sounds: { starts: ['Oo', 'Lu', 'Mi', 'Ae', 'Nyl', 'Wey'], middles: ['', 'la', 'ri'], ends: ['ae', 'ou', 'il', 'ena', 'um', 'ue'] },
    body: 'floater',
    ships: 'glass bladders lit from inside, that drift and then dart',
    homes: ['reef', 'cradle', 'deep'],
    roles: { trader: 4, watcher: 3, drifter: 3, caller: 1, sniper: 1 },
    kit: ['veil', 'lamp-crown', 'trailing-fronds', 'pearl-rings', 'seed-sac'],
    palettes: 6,
    voice: 'chime',
    words: {
      maimed: ['Dimmed', 'Torn-Veiled', 'Flickering'],
      downedYou: ['Bright', 'Unkind', 'Wakeful'],
      humiliated: ['Guttered', 'Spilled', 'Quiet'],
      fled: ['Far-Drifted', 'Fading', 'Tide-Taken'],
      youFled: ['Patient Light', 'Lingering', 'Even'],
      met: ['Gentle', 'Curious', 'Warm'],
    },
    takes: { warden: ['trades', 0.8], rime: ['fears', 0.9], ashkin: ['trades', 0.5], chorus: ['fears', 0.7] },
  },
  {
    id: 'ashkin',
    name: 'the Ashkin',
    one: 'Ashkin',
    // clipped and gritty: names that sound like a part number
    sounds: { starts: ['Grub', 'Mok', 'Zat', 'Rusk', 'Teb', 'Okk'], middles: ['', '-', 'i'], ends: ['ket', 'az', 'umb', 'it', 'olt', 'ex'] },
    body: 'biped',
    ships: 'patchwork salvage, three wrecks welded into one',
    homes: ['grave', 'haven'],
    roles: { sniper: 3, fodder: 3, harasser: 2, trader: 2, heavy: 1, drifter: 1 },
    kit: ['goggles', 'cable-coil', 'scrap-plate', 'hook-arm', 'lamp-hood'],
    palettes: 6,
    voice: 'grit',
    words: {
      maimed: ['Spare-Parts', 'Rewired', 'One-Lamp'],
      downedYou: ['Scrapper', 'Salvage-King', 'Strip-Down'],
      humiliated: ['Junked', 'Short-Circuit', 'Stripped'],
      fled: ['Slippery', 'Out-the-Back', 'Hatch-Runner'],
      youFled: ['Collector', 'Claimant', 'Finders-Keeper'],
      met: ['Rusty', 'Bargainer', 'Squinting'],
    },
    takes: { warden: ['ignores', 0.4], rime: ['trades', 0.5], lumen: ['trades', 0.6], chorus: ['fears', 0.8] },
  },
  {
    id: 'chorus',
    name: 'the Chorus',
    one: 'Voice of the Chorus',
    // clicks and buzz: a swarm names a voice in it, not a body
    sounds: { starts: ['Tsi', 'Kri', 'Zzh', 'Chk', 'Ixi', 'Trr'], middles: ['', 'k', 'x'], ends: ['ix', 'ka', 'zze', 'tik', 'eek', 'rra'] },
    body: 'swarm',
    ships: 'a cloud of small hard hulls that close round a target',
    homes: ['haven', 'deep', 'grave'],
    roles: { fodder: 5, caller: 2, harasser: 2, heavy: 1 },
    kit: ['hum-spines', 'shell-bands', 'feeler-crown', 'glow-sacs', 'wing-cases'],
    palettes: 6,
    voice: 'buzz',
    words: {
      maimed: ['Thinned', 'Half-Choir', 'Off-Key'],
      downedYou: ['Swelling', 'Many-Mouthed', 'Loud'],
      humiliated: ['Hushed', 'Scattered', 'Broken Note'],
      fled: ['Dispersed', 'Elsewhere', 'Drifting Hum'],
      youFled: ['Pursuing Song', 'Insistent', 'Echo'],
      met: ['Humming', 'Busy', 'Watching'],
    },
    takes: { warden: ['fears', 0.5], rime: ['ignores', 0.5], lumen: ['hunts', 0.7], ashkin: ['hunts', 0.8] },
  },
]);

const BY_ID = new Map(PEOPLES.map((p) => [p.id, p]));
const ALL = Object.freeze(PEOPLES.map((p) => p.id));

export const peopleOf = (id) => BY_ID.get(id) ?? null;

export function peoplesOf(regionKind) {
  const here = PEOPLES.filter((p) => p.homes.includes(regionKind)).map((p) => p.id);
  return here.length ? here : [...ALL];
}

export function relation(a, b) {
  if (a === b && BY_ID.has(a)) return { kind: 'kin', strength: 1 };
  const t = BY_ID.get(a)?.takes?.[b];
  return t ? { kind: t[0], strength: t[1] } : { kind: 'ignores', strength: 0 };
}

export const rolesOf = (id) => BY_ID.get(id)?.roles ?? {};
