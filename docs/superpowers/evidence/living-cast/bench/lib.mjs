// shared helpers for the combat audit sims (read-only use of the repo's pure rules)
const R = new URL('../../../../../src', import.meta.url).pathname + '';
export const hr = await import(`${R}/components/universe/hunterRules.js`);
export const shipjs = await import(`${R}/components/universe/ship.js`);
export const diffjs = await import(`${R}/components/universe/difficulty.js`);
export const tg = await import(`${R}/lib/combat/flight/targeting.js`);
export const sightjs = await import(`${R}/lib/combat/flight/sight.js`);
export const gunsjs = await import(`${R}/lib/combat/flight/guns.js`);
export const bucketjs = await import(`${R}/lib/combat/bucket.js`);
export const squad = await import(`${R}/lib/ai/squad.js`);
// the repo's own LCG (harness.js), its seed scrambled first: small seeds 1..N otherwise give nearly the same first draw
export const seeded = (k = 7) => {
  let seed = (Math.imul(k | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < 3; i++) seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
};
export const DT = 1 / 60;
export const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
export const sd = (a) => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)) : 0; };
export const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
export const fmt = (a, d = 1) => !a.length ? "-" : `${mean(a).toFixed(d)} ±${sd(a).toFixed(d)} [p10 ${pct(a, 0.1).toFixed(d)}, p50 ${pct(a, 0.5).toFixed(d)}, p90 ${pct(a, 0.9).toFixed(d)}]`;
// a simple kinematic ship as the repo's own tests fly it (hunterSkills.test.js)
export const start = (over = {}) => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 0, vy: 0, ...over });
export const move = (s, dt = DT) => {
  const level = Math.cos(s.pitch);
  const vy = Math.sin(s.pitch) * s.speed;
  return { ...s, x: s.x - Math.sin(s.heading) * level * s.speed * dt, y: s.y + vy * dt, z: s.z - Math.cos(s.heading) * level * s.speed * dt, vy };
};
// the player's shield as scene.js runs it: 100, hurt() takes damage*armor(1), regen 12/s*regen after `delay` 5 s without a hit (scene.js:4475), fire bucket 0.3 s (scene.js:4021)
export function createShield({ regen = 1, bucket = true, delay = 5, regenOn = true } = {}) {
  const b = bucketjs.createBucket();
  const st = { shield: 100, hitAt: -Infinity, dead: null, taken: 0, raw: 0, hits: 0, min: 100 };
  return {
    st,
    hit(damage, now) {
      if (st.dead !== null) return;
      st.raw += damage;
      const d = bucket ? b.take(damage, now) : damage;
      if (d <= 0) return;
      st.hits += 1;
      st.taken += d;
      st.shield = Math.max(0, st.shield - d);
      st.min = Math.min(st.min, st.shield);
      st.hitAt = now;
      if (st.shield <= 0) st.dead = now;
    },
    tick(dt, now) {
      if (st.dead !== null) return;
      if (regenOn && now - st.hitAt > delay && st.shield < 100) st.shield = Math.min(100, st.shield + dt * 12 * regen);
    },
  };
}
