// The physics on the screen, for whoever wants to see it (P, or `physics` in
// the address): which solver runs, what the ground underfoot is and what it
// does, and what the wind is doing here and why (the lee, the canyon, the
// ridge), with the sand's threshold and flux. A small scrim at the top left,
// repainted six times a second, never in the pointer's way.

const f = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—')
const bearing = (v) => ((Math.atan2(v[0], -v[2]) * 180) / Math.PI + 360) % 360

/** The overlay's lines for a telemetry() reading (pure, so a test can read them). */
export function overlayLines(tm, { regional = null, haboob = 0, storm = 0, ribbons = 0, cloths = 0 } = {}) {
  const s = tm.surface
  const w = tm.wind
  const lines = [
    `PHYSICS  ${tm.backend === 'rapier' ? `rapier ${tm.version ?? ''}`.trim() : 'analytic fallback'} · ${tm.chunks} chunks · ${tm.bodies} bodies (${tm.rolling} rolling, ${tm.awake} awake) · ${tm.statics} rocks`,
    `GROUND   ${s.name} · μs ${f(s.muS)} μk ${f(s.muK)} · e ${f(s.restitution)} · Crr ${f(s.rolling, 3)}`,
    `SLOPE    ${f(tm.slopeDeg, 1)}° of ${f(s.slideDeg, 1)}° ${s.name.includes('sand') || s.name === 'gravel' || s.name === 'mud' ? 'repose' : 'grip'} · ${tm.holds ? 'holds' : `slides ${f(tm.slideAccel, 1)} m/s²`}`,
  ]
  if (w) {
    const from = regional ? regional.fromDeg : (bearing(w.vector) + 180) % 360
    lines.push(
      `WIND     from ${f(from, 0)}° · ${f(w.u10, 1)} m/s at 10 m (gust +${f(w.gust, 1)}) · ${f(w.speed, 1)} at the eye, toward ${f(bearing(w.vector), 0)}°`,
      `LAND     lee ${f(w.shelter)} · channel ${f(w.channel)} · ridge ${w.speedUp >= 0 ? '+' : ''}${f(w.speedUp * 100, 0)}%`,
      `SAND     u* ${f(w.uStar)} m/s · ${w.saltating ? `saltating, flux ${f(w.flux)}` : 'still'} · ${ribbons} ribbons · ${cloths} cloths`,
      `STORM    ${f(storm)} · haboob ${f(haboob)}`,
    )
  }
  if (tm.warning) lines.push(`NOTE     ${tm.warning}`)
  return lines
}

export function createPhysicsOverlay({ parent = globalThis.document?.body, visible = false } = {}) {
  if (!parent) return { paint() {}, toggle() {}, show() {}, dispose() {}, get visible() { return false } }
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.dataset.tatooine = 'physics-overlay'
  Object.assign(el.style, {
    position: 'fixed', left: '16px', top: '16px', zIndex: '42', pointerEvents: 'none', whiteSpace: 'pre',
    font: '500 11px/1.5 ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace', letterSpacing: '0.02em',
    color: '#f4e7cf', background: 'rgba(24, 16, 9, 0.58)', backdropFilter: 'blur(6px)', padding: '10px 13px',
    borderRadius: '6px', border: '1px solid rgba(255, 226, 180, 0.16)', textShadow: '0 1px 1px rgba(0,0,0,0.45)',
    display: visible ? 'block' : 'none',
  })
  parent.appendChild(el)
  let shown = visible
  let last = 0
  return {
    get visible() {
      return shown
    },
    /** `read` → a telemetry reading, asked for only when the overlay is shown and due (six times a second). */
    paint(read, extra, now = performance.now()) {
      if (!shown || now - last < 160) return
      last = now
      el.textContent = overlayLines(typeof read === 'function' ? read() : read, typeof extra === 'function' ? extra() : extra).join('\n')
    },
    show(on) {
      shown = Boolean(on)
      el.style.display = shown ? 'block' : 'none'
      last = 0
    },
    toggle() {
      this.show(!shown)
    },
    dispose() {
      el.remove()
    },
  }
}
