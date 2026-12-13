

import { emptyFollow, follow, emptyRide, pushPose, rideAt, stepRide } from '../../../../src/lib/flight/ride.js';
import { sample } from '../../../../src/components/universe/online/protocol.js';
const along = (t, speed, rate) => { const r = speed / rate; const h = rate * t; return { x: r * (Math.cos(h) - 1), y: 0, z: -r * Math.sin(h), heading: h, pitch: 0, bank: 0, speed, vy: 0, shield: 100, hidden: false, boost: false, lane: false, safe: false }; };
{
  for (const [speed, rate, jitter] of [[300, 1.2, 0], [300, 1.2, 40], [600, 1.5, 40], [2000, 0.6, 60]]) {
    let r = 7; const rand = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
    const arr = []; for (let i = 0; i < 80; i++) arr.push({ i, at: 1000 + i * 100 + rand() * jitter }); arr.sort((a, b) => a.at - b.at);
    let b = emptyRide(); const snaps = []; let k = 0; let lastR = null; let lastS = null; let wr = 0; let ws = 0; let wf = 0; let f = emptyFollow(); let lastF = null; let aheadN = 0; let n = 0; const dt = 1 / 120;
    for (let now = 1500; now < 8500; now += dt * 1000) {
      while (k < arr.length && arr[k].at <= now) { const p = along(arr[k].i / 10, speed, rate); b = pushPose(b, p, arr[k].at); snaps.push({ ...p, at: arr[k].at }); if (snaps.length > 12) snaps.shift(); k++; }
      b = stepRide(b, dt);
      const a = rideAt(b, now); const s = sample(snaps, now); n++; if (a && a.ahead) aheadN++; let fa = null; if (a) { const o = follow(f, a, dt); f = o.f; fa = { x: o.at[0], z: o.at[2] }; if (lastF && lastF.prev) wf = Math.max(wf, Math.hypot(fa.x - 2 * lastF.x + lastF.prev.x, fa.z - 2 * lastF.z + lastF.prev.z) / dt / dt); lastF = { ...fa, prev: lastF && { x: lastF.x, z: lastF.z } }; }
      // second difference of position: the jolt a camera feels, units/s²
      if (a && lastR && lastR.prev) wr = Math.max(wr, Math.hypot(a.x - 2 * lastR.x + lastR.prev.x, a.z - 2 * lastR.z + lastR.prev.z) / dt / dt);
      if (s && lastS && lastS.prev) ws = Math.max(ws, Math.hypot(s.x - 2 * lastS.x + lastS.prev.x, s.z - 2 * lastS.z + lastS.prev.z) / dt / dt);
      lastR = a ? { x: a.x, z: a.z, prev: lastR && { x: lastR.x, z: lastR.z } } : null;
      lastS = s ? { x: s.x, z: s.z, prev: lastS && { x: lastS.x, z: lastS.z } } : null;
    }
    console.log(`speed ${speed} turn ${rate} jitter ${jitter}ms: true accel ${(speed * rate).toFixed(0)}; worst felt: ride ${wr.toFixed(0)}, linear sample ${ws.toFixed(0)}, camera (follow) ${wf.toFixed(0)}, ahead ${(100*aheadN/n).toFixed(1)}%`);
  }
}
