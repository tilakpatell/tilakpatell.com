/* global window, document */
// Two to a ship, in two browsers (online-check.mjs --crew): Alpha and Bravo
// made allies on the map (the crew pack's scope is mates), Alpha offers Bravo
// the gunner's seat and Bravo takes it, then each side's seat is read through
// the scene's own (__universeDebug.gunner(): ride/ride.js's debug, `role` and
// `ridden`). Bravo rides: its ship is Alpha's, from Alpha's poses, so as Alpha
// flies Bravo's ship goes with it. Then Bravo asks for the controls and Alpha
// hands over: Bravo flies on from where the ship was, Alpha on its guns. The
// crewed-ships hand-off's "Two browsers seated on the real relays", on the
// fake ones. Between the ride and the swap, a hunter is set on Alpha and Bravo
// turns the gun on it: the hit is Alpha's (hhit) and Alpha's seat carries
// Bravo's target, the bracket. With `cruiser`, both fly cruisers, Alpha as
// Rick and Bravo as Morty: Alpha's seat says Morty is beside them, and
// Bravo's HUD shows Morty's face and line.
//
// crewCheck({ a, b, check, waitFor }) → { seated, ride, fired, swapped } (seconds)

const net = (page, fn, arg) => page.evaluate(([fn, arg]) => new Function('net', 'arg', `return (${fn})(net, arg)`)(window.__universeDebug.net(), arg), [fn.toString(), arg]);
const seat = (page) => page.evaluate(() => {
  const d = window.__universeDebug.gunner();
  return { role: d.role ?? null, ridden: d.ridden, shots: d.shots };
});
const shipOf = (page) => page.evaluate(() => {
  const s = window.__universeDebug.state.ship;
  return s ? { x: s.x, y: s.y, z: s.z, speed: s.speed } : null;
});
const secs = (t) => (Date.now() - t) / 1000;

export async function crewCheck({ a, b, check, waitFor, cruiser = false }) {
  const ids = await Promise.all([a, b].map((p) => p.evaluate(() => window.__universeDebug.net().selfId)));
  // allies first: the crew pack's words go between mates
  await net(a, (n, id) => n.ally(id, 'ask'), ids[1]);
  await waitFor(() => net(b, (n, id) => n.peers.get(id)?.ally === 'got', ids[0]), 60000, 'Bravo is asked to be allies');
  await net(b, (n, id) => n.ally(id, 'accept'), ids[0]);
  await waitFor(() => net(a, (n, id) => n.peers.get(id)?.ally === 'ally', ids[1]), 60000, 'Alpha and Bravo are allies');

  // (in cruisers, who each is: Alpha at the wheel as Rick, Bravo boarded as Morty, as the foot swap leaves it)
  if (cruiser) for (const [p, who] of [[a, 'rick'], [b, 'morty']]) await p.evaluate((w) => window.__universeDebug.crewAs(w), who);

  // the offer and the yes
  const t0 = Date.now();
  await waitFor(() => net(a, (n, id) => n.x.act('crew', 'offer', id), ids[1]), 60000, 'Alpha can offer Bravo the gun');
  await waitFor(() => net(b, (n) => n.x.snapshot().find((p) => p.id === 'crew')?.view?.call?.acts?.length > 0), 60000, 'Bravo hears the offer');
  await net(b, (n) => n.x.act('crew', 'answer', true));
  const both = await waitFor(async () => {
    const [x, y] = [await seat(a), await seat(b)];
    return x.role === 'pilot' && y.role === 'gunner' && y.ridden ? [x, y] : null;
  }, 60000, 'Alpha flies with Bravo on the gun');
  const seated = secs(t0);
  check(true, `seated in ${seated.toFixed(1)} s: Alpha ${JSON.stringify(both[0])}, Bravo ${JSON.stringify(both[1])}`);
  if (cruiser) {
    // Morty beside Rick in Alpha's cockpit (the seat's gw is what ride.js's gunnerWho gives cabs.js's cabCrew),
    // and Morty's face and line on Bravo's HUD (ride.js writes them: data-g "face" and "who")
    const crewed = await waitFor(async () => {
      const pilot = await a.evaluate(() => window.__universeDebug.gunner().seat);
      const hud = await b.evaluate(() => ({ face: document.querySelector('[data-g="face"]')?.dataset.face ?? null, who: document.querySelector('[data-g="who"]')?.textContent ?? null }));
      return pilot?.pw === 'rick' && pilot?.gw === 'morty' && hud.face === 'morty' && /Morty/.test(hud.who ?? '') ? { pilot: { pw: pilot.pw, gw: pilot.gw }, hud } : null;
    }, 30000, 'Morty on Rick’s guns, each side');
    check(true, `the cruiser’s crew: Alpha’s seat ${JSON.stringify(crewed.pilot)}, Bravo’s HUD ${JSON.stringify(crewed.hud)}`);
  }

  // Alpha flies on; Bravo's ship is Alpha's
  await a.evaluate(() => Object.assign(window.__universeDebug.state.ship, { speed: 30 }));
  const t1 = Date.now();
  const near = await waitFor(async () => {
    const [p, g] = [await shipOf(a), await shipOf(b)];
    if (!p || !g) return null;
    const d = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);
    return d < 20 && p.speed > 1 ? { d, speed: p.speed } : null;
  }, 60000, 'Bravo rides where Alpha flies');
  const ride = secs(t1);
  check(true, `Bravo rides with Alpha, ${near.d.toFixed(1)} units off, Alpha at ${near.speed.toFixed(0)}, in ${ride.toFixed(1)} s`);

  // a hunter after Alpha; Bravo, on the gun, picks it, aims and fires: the hit is Alpha's (hhit),
  // and Alpha's seat carries Bravo's target, the bracket on it
  const t3 = Date.now();
  await a.evaluate(() => {
    const d = window.__universeDebug;
    d.hunters.pack('empire', d.state.ship, { size: 1, ace: false });
    const hit = d.hunters.damage;
    window.__crewHits = [];
    d.hunters.damage = (id, n) => (window.__crewHits.push({ id, n }), hit(id, n)); // (a probe: the scene's hunterHit lands here)
  });
  const ghost = await waitFor(() => b.evaluate(() => window.__universeDebug.pilots.targets.find((t) => !t.peer) ?? null), 60000, 'Bravo sees the hunter after Alpha');
  await b.evaluate(() => window.dispatchEvent(new CustomEvent('tp:gunner', { detail: { what: 'fire', on: true } })));
  let bracket = null;
  const hits = await waitFor(async () => {
    await b.evaluate(() => {
      // (the gun turned on the hunter: its way from the ship, into the ship's frame, R·d's inverse)
      const d = window.__universeDebug;
      const s = d.state.ship;
      const t = d.pilots.targets.find((x) => !x.peer);
      if (!s || !t) return;
      const w = [t.at.x - s.x, t.at.y - s.y, t.at.z - s.z];
      const [ch, sh, cp, sp, cb, sb] = [Math.cos(s.heading ?? 0), Math.sin(s.heading ?? 0), Math.cos(s.pitch ?? 0), Math.sin(s.pitch ?? 0), Math.cos(-(s.bank ?? 0)), Math.sin(-(s.bank ?? 0))];
      const x1 = ch * w[0] - sh * w[2];
      const z2 = sh * w[0] + ch * w[2];
      const y1 = cp * w[1] + sp * z2;
      const z1 = -sp * w[1] + cp * z2;
      const v = [cb * x1 + sb * y1, -sb * x1 + cb * y1, z1];
      const l = Math.hypot(...v) || 1;
      d.gunner(null, { y: Math.atan2(-v[0], -v[2]), p: Math.asin(v[1] / l) });
      window.dispatchEvent(new CustomEvent('tp:gunner', { detail: { what: 'pick', on: true } }));
    });
    bracket ||= await net(a, (n) => n.x.snapshot().find((p) => p.id === 'crew')?.view?.seat?.aim?.x ?? null);
    const got = await a.evaluate(() => window.__crewHits);
    return got.length && bracket ? got : null;
  }, 60000, 'Alpha takes Bravo’s hit on its hunter, bracketed');
  await b.evaluate(() => window.dispatchEvent(new CustomEvent('tp:gunner', { detail: { what: 'fire', on: false } })));
  const fired = secs(t3);
  check(bracket === ghost.id, `Bravo’s hit is Alpha’s in ${fired.toFixed(1)} s: ${JSON.stringify(hits[0])} on ${ghost.id}; Alpha brackets ${bracket}, Bravo fired ${(await seat(b)).shots ?? '?'}`);

  // a swap: Bravo asks for the controls, Alpha hands over, flying at 30 till it does
  await a.evaluate(() => {
    const d = window.__universeDebug;
    const held = setInterval(() => (d.gunner().role === 'pilot' && d.state.ship ? (d.state.ship.speed = 30) : clearInterval(held)), 50);
  });
  const t2 = Date.now();
  // (Bravo's role and speed read every 20 ms, for the speed as Bravo takes the ship: still moving, not reset. Not held
  // to the rider's last speed: a starved page's timers fire about every half second, so Alpha's held 30 sags between,
  // the last reading as a rider can be half a second before the first as the pilot, and the ship coasts between)
  await b.evaluate(() => {
    const d = window.__universeDebug;
    window.__crewSpeeds = [];
    const iv = setInterval(() => {
      const role = d.gunner().role;
      window.__crewSpeeds.push([role, d.state.ship?.speed ?? 0, performance.now()]);
      if (role === 'pilot' || window.__crewSpeeds.length > 3000) clearInterval(iv);
    }, 20);
  });
  check(await net(b, (n) => n.x.act('crew', 'swap')), 'Bravo’s ask for the controls is taken');
  await waitFor(() => net(a, (n) => n.x.snapshot().find((p) => p.id === 'crew')?.view?.call?.acts?.some((x) => x.name === 'swap')), 60000, 'Alpha hears Bravo ask for the controls');
  await net(a, (n) => n.x.act('crew', 'swap', true));
  const flipped = await waitFor(async () => {
    const [x, y] = [await seat(a), await seat(b)];
    return x.role === 'gunner' && x.ridden && y.role === 'pilot' ? [x, y] : null;
  }, 60000, 'Bravo flies with Alpha on the gun');
  const swapped = secs(t2);
  const [rode, took, gap] = await b.evaluate(() => {
    const l = window.__crewSpeeds;
    const i = l.findIndex(([r]) => r === 'pilot');
    return [l[i - 1]?.[1] ?? 0, l[i]?.[1] ?? 0, (l[i]?.[2] ?? 0) - (l[i - 1]?.[2] ?? 0)];
  });
  check(took > 5, `swapped in ${swapped.toFixed(1)} s: Alpha ${JSON.stringify(flipped[0])}, Bravo ${JSON.stringify(flipped[1])}; the ship at ${rode.toFixed(0)} as Bravo rode, ${took.toFixed(0)} as Bravo took it ${(gap / 1000).toFixed(2)} s on`);
  await net(a, (n) => n.x.act('crew', 'leave'));
  return { seated, ride, fired, swapped };
}
