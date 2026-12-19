// What everyone in the six home stations says aloud when you press E at them
// (home/<id>.js’s cast rows, shown by HomeSay.jsx), for scripts/voices to make
// in each speaker’s own voice. HomeSay.jsx resolves the bubble’s display name
// through homeVoice() so every station’s cast speaks in its character voice
// (including embassy row’s “<Name>, for <World>” envoys) while parked droids
// stay quiet.

import { FOLK, castRows } from './homeCast';
import { STATIONS } from './home/index';
import { homeInteriorOf } from './homePlan';

const VOICE_FOR = Object.freeze({
  // Star Wars species reuse the galaxy’s Outer Rim / Core voices; Mando is mando; droids don’t speak Basic
  twilek: 'rimlocal',
  rodian: 'rimlocal',
  bith: 'rimlocal',
  aqualish: 'rimlocal',
  ugnaught: 'rimlocal',
  tusken: 'rimlocal',
  mustafarian: 'rimlocal',
  neimoidian: 'corecitizen',
  lobot: 'corecitizen',
  dindjarin: 'mando',
  astromech: null,
  gonk: null,
  mousedroid: null,
  // Bree’s gatekeeper is already `harry`, so Harry Potter keeps his own voice id
  harry: 'harrypotter',
});

const voiceForId = (who) => {
  if (!who || !Object.hasOwn(FOLK, who)) return null;
  return Object.hasOwn(VOICE_FOR, who) ? VOICE_FOR[who] : who;
};

const BY_NAME = Object.freeze({
  ...Object.fromEntries(Object.entries(FOLK).map(([id, spec]) => [spec.name, voiceForId(id)])),
  'A protocol aide': 'corecitizen',
});

// The canonical voice id for a home station speaker (passed either their FOLK
// id or the bubble’s display name, including “<Name>, for <World>” envoys).
export function homeVoice(nameOrId) {
  if (!nameOrId || typeof nameOrId !== 'string') return null;
  if (Object.hasOwn(FOLK, nameOrId)) return voiceForId(nameOrId);
  const base = nameOrId.replace(/, for .+$/, '');
  return Object.hasOwn(BY_NAME, base) ? BY_NAME[base] : null;
}

const dedupe = (rows) => {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    if (!row.who || !row.text) continue;
    const key = `${row.who}|${row.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
};

export const VOICELINES = Object.freeze(
  dedupe(
    Object.values(STATIONS).flatMap((st) =>
      castRows(st, homeInteriorOf(st.id)).flatMap((r) => {
        const who = voiceForId(r.who);
        return who ? r.lines.map((text) => ({ who, text })) : [];
      }),
    ),
  ),
);
