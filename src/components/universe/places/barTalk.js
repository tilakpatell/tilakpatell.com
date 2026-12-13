// What a station's bartender tells you (docks lane 4d, places/BarTalk.jsx):
// a tip, the best price a station you've docked at pays now for a good over
// what this one does (market/tips.js), and where a good is wanted, the
// nearest area paying more for it (market/wanted.js). Your hold's goods
// first, then what the station trades, then (for a want) anything; the
// biggest gain, the nearest want, a good's id between equals. Pure.
//
// barTalk({ tips, here, wants, held, sells }) → { tip, want }
//   tips: tipsFor's { [good]: { stationId, label, sell, d, pocket } | null }; here: { [good]: this
//     station's sell }; wants: wantsNear's { [good]: { id, name, sector, d } } or null (not yet
//     worked out, or from a pocket); held: the hold's good ids; sells: the station's
//   tip: { good, stationId, label, sell, d, pocket, gain } | null (gain: its sell over here's)
//   want: { good, area, d } | null (area: the area's name)

// the best of ids by score (higher better; null left out), the first id between equals
function best(ids, score) {
  let out = null;
  let top = -Infinity;
  for (const id of [...new Set(ids)].sort()) {
    const s = score(id);
    if (s === null || s === undefined || !(s > top)) continue;
    out = id;
    top = s;
  }
  return out;
}

export function barTalk({ tips = {}, here = {}, wants = null, held = [], sells = [] } = {}) {
  const gain = (good) => (tips[good] ? tips[good].sell / Math.max(1, here[good] ?? 0) : null);
  const tipGood = best(held, gain) ?? best(sells, gain);
  const tip = tipGood ? { good: tipGood, ...tips[tipGood], gain: gain(tipGood) } : null;
  const near = (good) => (wants?.[good] ? -wants[good].d : null);
  const wantGood = best(held, near) ?? best(sells, near) ?? best(Object.keys(wants ?? {}), near);
  const want = wantGood ? { good: wantGood, area: wants[wantGood].name, d: wants[wantGood].d } : null;
  return { tip, want };
}
