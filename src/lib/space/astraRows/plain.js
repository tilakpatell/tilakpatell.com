// An Astra place as plain numbers, for holding the port to Astra's own
// output: every own number, string and boolean of a star, planet or moon,
// a vector as [x, y, z], another place (its star, its primary, its galaxy)
// by its id alone, a list of places by their ids. Functions are left out.
//
// plain(place) → a JSON-able row; ADDRESSES → the fixed list the fixture is taken for

export const ADDRESSES = Object.freeze([
  // numbered systems: the opening one, hand-tuned, then a spread
  'u1:mw:0', 'u1:mw:0:2', 'u1:mw:0:3:0', 'u1:mw:1', 'u1:mw:7', 'u1:mw:42', 'u1:mw:42:1', 'u1:mw:1000003', 'u1:mw:99999999999', 'u1:mw:8589934591',
  // catalogue stars: Sirius, and stars with no planets known (a generated disc)
  'h32263', 'h30365', 'c1:h30365:0', 'h90979', 'c1:h90979:1', 'h70726', 'c1:h70726:2:0', 'h84693', 'h118947',
  // an archive host with its measured planets
  'tTRAPPIST-1', 'eTRAPPIST-1 e', 'tKepler-452', 'eKepler-452 b', 'etau Cet f',
  // field stars of 40-parsec cells, and their worlds
  's1:mw:0:0:0:0', 's1:mw:0:0:0:0:0', 's1:mw:1:-2:3:383', 's1:mw:-17:4:9:128', 's1:mw:-17:4:9:128:2', 's1:mw:200:0:-45:7',
  // the Solar System
  's0', 's3', 's4', 's5',
]);

const isVec = (v) => v && typeof v === 'object' && v.isVector3;
const isPlace = (v) => v && typeof v === 'object' && typeof v.id === 'string' && ('name' in v || 'kind' in v);

function value(v, depth) {
  if (v == null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (typeof v === 'function') return undefined;
  if (isVec(v)) return [v.x, v.y, v.z];
  if (isPlace(v)) return { id: v.id };
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, (x) => value(x, depth + 1));
  if (depth > 4) return undefined;
  const out = {};
  for (const key of Object.keys(v).sort()) {
    const x = value(v[key], depth + 1);
    if (x !== undefined) out[key] = x;
  }
  return out;
}

export function plain(place) {
  if (!place) return null;
  const out = {};
  for (const key of Object.keys(place).sort()) {
    const x = value(place[key], 0);
    if (x !== undefined) out[key] = x;
  }
  return out;
}
