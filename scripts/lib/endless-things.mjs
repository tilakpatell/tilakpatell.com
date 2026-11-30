/* global window */
// The endless check's `kinds` and `act` steps (universe-endless-check.mjs,
// lane 4a's): the things out in generated space, drawn near and acted on.
// Moved out of the check as they were (lane 6b), so the check stays under 800
// lines.
//
// kindsStep({ page, until, fail }): every kind of thing drawn near (lane 4a's
//   dev sweep): the nearest of each in the 3 × 3 × 3, from inside its reach,
//   till its drawer shows it. (The lattice's kinds in THING_KINDS' order.)
// actStep({ page, until, fail }): what you can do: E at a debris field
//   salvages it; an ion storm drains the shields.
//   until(fn, arg, ms) and fail(what) are the check's.

export async function kindsStep({ page, until, fail }) {
  const LATTICE = ['rock', 'ice', 'derelict', 'rogue', 'outpost', 'beacon', 'relay', 'monolith'];
  const KINDS = ['outpost', 'beacon', 'relay', 'monolith', 'comet', 'field', 'icefield', 'rig', 'debris', 'fleet', 'shipyard', 'storm', 'herd', 'swarm', 'pulsar', 'magnetar', 'protostar', 'wormhole'];
  for (const kind of KINDS) {
    const spot = await page.evaluate(
      ([kind, lattice]) => {
        const s = window.__universeDebug.state.ship;
        const k = lattice.indexOf(kind);
        // (where a mover is now: gen/paths.js's pathAt, restated, on the shared clock)
        const t = Date.now() / 1000;
        const frac = (x) => x - Math.floor(x);
        const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const now = (r) => {
          const p = r.path;
          if (!p) return r.at;
          if (p.type === 'kepler') {
            const M = 2 * Math.PI * (frac(t / p.period) + p.phase);
            let E = M + p.e * Math.sin(M);
            for (let i = 0; i < 30; i++) E -= (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E));
            const a = p.q / (1 - p.e);
            const x = a * (Math.cos(E) - p.e);
            const y = a * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
            const side = cross(p.normal, p.peri);
            return [0, 1, 2].map((i) => p.focus[i] + x * p.peri[i] + y * side[i]);
          }
          const th = 2 * Math.PI * frac(p.revs * frac(t / 65536) + p.phase);
          const side = cross(p.normal, p.ref);
          return [0, 1, 2].map((i) => p.centre[i] + Math.cos(th) * p.radius * p.ref[i] + Math.sin(th) * p.radius * side[i]);
        };
        let best = null;
        const take = (at, size, reach) => {
          const d = Math.hypot(at[0] - s.x, at[1] - s.y, at[2] - s.z);
          if (!best || d < best.d) best = { at, size, reach, d };
        };
        for (const sec of window.__universeDebug.expanse.sectors().values()) {
          if (k >= 0) {
            const t = sec.things;
            for (let i = 0; i < t.count; i++) if (t.kind[i] === k) take([0, 1, 2].map((a) => sec.origin[a] + t.at[i * 3 + a]), t.size[i], 30 * t.size[i]);
          } else for (const rows of Object.values(sec.extras ?? {})) for (const r of rows) if (r.kind === kind) take(now(r), r.size, 8 * r.size);
        }
        return best;
      },
      [kind, LATTICE],
    );
    if (!spot) {
      console.log(`kind      ${kind}: none in the 3 × 3 × 3`);
      continue;
    }
    await page.evaluate((p) => window.__universeDebug.teleport(p.at[0], p.at[1], p.at[2] + Math.max(p.size * 2.5, p.reach * 0.4), 0, 0), spot);
    const drawn = await until(
      (kind) => {
        let n = 0;
        window.__universeDebug.scene.traverse((o) => {
          if (o.name?.startsWith(`things:${kind}:`) && o.visible) n += o.count ?? 1;
        });
        return n > 0;
      },
      kind,
      90000,
    );
    console.log(`kind      ${kind.padEnd(9)} ${drawn ? 'drawn' : 'NOT drawn'}`);
    if (!drawn) fail(`kind: ${kind} never drawn near`);
  }
}

export async function actStep({ page, until, fail }) {
  const nearest = (kind) =>
    page.evaluate((kind) => {
      const s = window.__universeDebug.state.ship;
      let best = null;
      for (const sec of window.__universeDebug.expanse.sectors().values())
        for (const r of sec.extras?.[kind] ?? []) {
          const d = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
          if (!best || d < best.d) best = { at: r.at, size: r.size, path: r.path ?? null, d };
        }
      return best;
    }, kind);
  const debris = await nearest('debris');
  if (debris) {
    await page.evaluate((p) => window.__universeDebug.teleport(p.at[0], p.at[1], p.at[2], 0, 0), debris);
    const said = await until(() => /^E: /.test(window.__universeDebug.state.note?.text ?? ''), null, 60000);
    await page.keyboard.press('e');
    const done = said && (await until(() => /^Salvaged /.test(window.__universeDebug.state.note?.text ?? ''), null, 30000));
    console.log(`act       salvage ${done ? 'ok' : 'NOT done'}`);
    if (!done) fail('act: E at debris never salvaged it');
  }
  const storm = await nearest('storm');
  if (storm) {
    // (its middle on its loop now, as the sweep works it out; the drain is 4 a second)
    await page.evaluate((p) => {
      const q = p.path;
      const fr = (x) => x - Math.floor(x);
      const th = 2 * Math.PI * fr(q.revs * fr(Date.now() / 1000 / 65536) + q.phase);
      const side = [q.normal[1] * q.ref[2] - q.normal[2] * q.ref[1], q.normal[2] * q.ref[0] - q.normal[0] * q.ref[2], q.normal[0] * q.ref[1] - q.normal[1] * q.ref[0]];
      const c = [0, 1, 2].map((i) => q.centre[i] + Math.cos(th) * q.radius * q.ref[i] + Math.sin(th) * q.radius * side[i]);
      window.__universeDebug.state.shield = 100;
      window.__universeDebug.teleport(c[0], c[1], c[2], 0, 0);
    }, storm);
    const drained = await until(() => window.__universeDebug.state.shield < 99, null, 60000);
    console.log(`act       storm drain ${drained ? 'ok' : 'NOT seen'}`);
    if (!drained) fail('act: an ion storm never drained the shields');
  }
}
