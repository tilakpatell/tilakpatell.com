// Sim 4: how much of the aiming targeting.js's assist does. A target `d` away, a shot whose nose error is uniform in a disc of X degrees
// round the lead direction: does the shot pass within the hit radius of the lead point, with the real assist() bend and without it.
import { tg, seeded } from './lib.mjs';
const { assist, AIM } = tg;
const rand = seeded(11);
const N = 40000;
const hitFrac = (d, r, X, strength) => {
  let hit = 0;
  const want = [0, 0, -1];
  for (let i = 0; i < N; i++) {
    const rho = (X * Math.PI / 180) * Math.sqrt(rand()); const phi = rand() * 2 * Math.PI;
    const dir = [Math.sin(rho) * Math.cos(phi), Math.sin(rho) * Math.sin(phi), -Math.cos(rho)];
    const out = strength > 0 ? assist(dir, want, strength) : dir;
    const miss = Math.acos(Math.min(1, -out[2])) ;
    if (Math.tan(miss) * d < r) hit += 1;
  }
  return hit / N;
};
console.log(`AIM.assist ${AIM.assist} rad (${(AIM.assist * 57.3).toFixed(1)}°), assistEdge ${AIM.assistEdge} rad (${(AIM.assistEdge * 57.3).toFixed(1)}°), vertical x${AIM.vertical}`);
for (const r of [0.39, 0.29]) for (const d of [6, 12, 20, 40]) {
  const ang = (Math.atan(r / d) * 57.3).toFixed(1);
  const row = [2, 5, 8, 12, 16, 20].map((X) => `±${X}°: ${(100 * hitFrac(d, r, X, 0)).toFixed(0)}%→${(100 * hitFrac(d, r, X, 1)).toFixed(0)}%`).join('  ');
  console.log(`hit radius ${r} at ${d} u (target is ±${ang}° wide)  off→on  ${row}`);
}
// the solid angle the assist makes "a hit": its full cone against the target's own disc
for (const d of [6, 12, 20, 40]) console.log(`at ${d} u: full-bend cone is ${((AIM.assist * AIM.assist * AIM.vertical) / Math.atan(0.39 / d) ** 2).toFixed(0)}x the area of a TIE's hit disc`);
