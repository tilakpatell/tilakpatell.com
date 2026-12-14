// Astra plates are spherical Voronoi cells driven by Euler rotations.
// Speeds are mm/year in the model. Streamed ground and the orbital worker
// use the same distances in body coordinates, independent of tessellation.
const TAU = 2 * Math.PI;
const EARTH = 6371;
const solid = new Set([0, 1, 2, 5, 6]);
const cache = new WeakMap();
const clamp = (k) => Math.min(1, Math.max(0, k));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const length = (v) => Math.hypot(v[0], v[1], v[2]);
const unit = (v) => scale(v, 1 / Math.max(1e-10, length(v)));

function stream(key) {
  let state = 2166136261;
  for (const c of key) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let x = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
}

export { stream as tectonicStream };

function randomAxis(next) {
  const y = next() * 2 - 1;
  const angle = TAU * next();
  const r = Math.sqrt(1 - y * y);
  return [r * Math.cos(angle), y, r * Math.sin(angle)];
}

function platesFor(id, a) {
  const next = stream(id + '/' + a.seed);
  const count = Math.min(25, 6 + Math.round(10 * Math.sqrt(a.radiusKm / EARTH) + 4 * next()));
  const heat = clamp((a.tidalHeating ?? 0) * .9 + ((a.eq ?? a.temp ?? 0) > 1100 ? .8 : 0));
  const interior = a.k === 1 ? 1 : a.k === 6 ? .28 : a.k === 0 ? .13 : .52;
  const mobility = Math.min(1.4, interior + heat) * Math.min(1, Math.sqrt(a.radiusKm / 3200));
  const plates = [];
  for (let i = 0; i < count; i++) {
    let chosen, best = 2;
    // Pick the site furthest from the existing cells out of five candidates.
    for (let j = 0; j < 5; j++) {
      const direction = randomAxis(next);
      let score = -1;
      for (const plate of plates) score = Math.max(score, dot(plate.site, direction));
      if (score < best) {
        chosen = direction;
        best = score;
      }
    }
    plates.push({ site: chosen, velocity: scale(randomAxis(next), mobility * (14 + 68 * next())) });
  }
  const faces = plates.map((plate, i) => plates.map((other, j) => {
    if (i === j) return null;
    const normal = unit(sub(plate.site, other.site));
    const rotation = sub(plate.velocity, other.velocity);
    const convergenceAxis = cross(rotation, normal);
    return { normal, rotation, convergenceAxis, neighbour: j + 1 };
  }));
  return { plates, faces, mobility };
}

export function plateGeology(spec) {
  const a = spec?.astra;
  if (!spec?.round || !a || !solid.has(a.k) || !(a.radiusKm > 0)) return null;
  if (cache.has(spec)) return cache.get(spec);
  const { plates, faces, mobility } = platesFor(String(spec.id ?? '').toLowerCase(), a);
  const width = a.k === 6 ? .028 : .035;
  const height = (a.k === 1 ? 380 : a.k === 6 ? 240 : 310) * Math.min(1.22, Math.sqrt(9.81 / Math.max(2, a.gravity)));
  function primary(n) {
    let best = -2, found = 0;
    for (let i = 0; i < plates.length; i++) {
      const d = dot(n, plates[i].site);
      if (d > best) {
        best = d;
        found = i;
      }
    }
    return found;
  }
  const sample = (dir) => {
    const n = unit(dir);
    const i = primary(n);
    let gap = 2, boundary;
    // Measure the nearest bisecting plane. The second closest site alone
    // can give the wrong boundary where two plates have unequal widths.
    for (const face of faces[i]) if (face) {
      const d = Math.max(0, dot(n, face.normal));
      if (d < gap) {
        gap = d;
        boundary = face;
      }
    }
    const direction = unit(sub(n, scale(boundary.normal, gap)));
    const convergence = dot(boundary.convergenceAxis, direction);
    const shear = Math.abs(dot(cross(boundary.rotation, direction), cross(direction, boundary.normal)));
    const rate = Math.hypot(convergence, shear);
    const distance = a.radiusKm * Math.asin(clamp(gap));
    const type = shear > Math.abs(convergence) * 1.32 ? 'Transform' : convergence >= 0 ? 'Convergent' : 'Divergent';
    const activity = clamp(.046 * mobility + (.16 * mobility + .84 * rate / 95)
      * Math.exp(-distance / Math.min(240, a.radiusKm * .041)));
    return { plate: i + 1, neighbour: boundary.neighbour, type, direction, convergence, shear, rate, distance, activity };
  };
  // Consider every face whose two sites both compete for this point. Their
  // weights reach zero at the cutoff, so a three-cell junction has no seam.
  const scores = new Float64Array(plates.length);
  const nearby = new Uint8Array(plates.length);
  const offset = (n) => {
    let top = -2, count = 0;
    for (let i = 0; i < plates.length; i++) {
      scores[i] = dot(n, plates[i].site);
      top = Math.max(top, scores[i]);
    }
    for (let i = 0; i < plates.length; i++) if (top - scores[i] < .17) nearby[count++] = i;
    let uplift = 0, mass = 1;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = nearby[i], b = nearby[j];
        const face = faces[a][b];
        const edge = Math.abs(dot(n, face.normal)) / width;
        if (edge >= 2) continue;
        const dominance = 1 - (top - Math.min(scores[a], scores[b])) / .17;
        const convergence = dot(face.convergenceAxis, n) / 90;
        const blend = 1 - edge * .5;
        const weight = blend * blend * (3 - 2 * blend) * dominance * dominance * (3 - 2 * dominance);
        const raised = Math.max(0, convergence);
        const spread = Math.max(0, -convergence);
        // Broad uplift on a collision margin and a narrower rift with
        // flanking shoulders on a spreading margin. Both decay to zero.
        const rift = Math.max(0, 1 - 2.7 * edge);
        const shoulder = Math.max(0, 1 - 2.2 * Math.abs(edge - .53));
        uplift += (raised * (.54 + .46 * blend) + spread * (.31 * shoulder - .46 * rift * rift)) * weight;
        mass += weight * .5;
      }
    }
    return height * uplift / mass;
  };
  const geology = { sample, offset };
  cache.set(spec, geology);
  return geology;
}
