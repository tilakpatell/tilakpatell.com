// The crew's talk on the screen: which person is held, the four keys and
// what each says, the hold winding round a key, and the one line spoken. The
// model mirrors Tatooine's (src/tatooine/ai/hudModel.js) and is pure; the
// renderer is plain DOM written through held elements, only when a value
// changes, so a frame costs no React commit and no layout it does not need.
//
// It is drawn as docs/health/GRAPHICS.md asks of a HUD: thin and quiet. No
// card, no glass, no blur, no box, no shadow: small monospaced key caps (the
// house cap, `kbd.hud-cap`, src/index.css), a hairline ring for a hold, a
// plain subtitle. Above the caps it says that the lock-on is held, so G, R, F
// and Q are words while a person is held and the Force's again once they are not.
//
//   crewHudModel({ focused, prompts, hold, dialogue, now, force }) → { lockOn, subtitle }
//     focused: { id, name, title?, mood?, routine?, meters? } | null
//     prompts: getCrewPrompts's list;  hold: { key, t } | null (seconds held)
//     dialogue: { speaker, playerLine, line, at } | null (the newest line spoken)
//     force: { readyAt } in the same seconds as `now`
//   subtitleSeconds(text) → how long a line stays up
//   createCrewHud(container, { doc }) → { root, update(model), dispose() }

import { HOLD_SECONDS } from './crewDialogue.js';

export const LOCK_BADGE = 'NPC lock-on';
export const LOCK_HINT = 'Keys speak while held · look away for the Force';
// Seconds the Force rests after a probe: the cap's ring winds back over it
export const FORCE_COOLDOWN = 12;

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

const SUBTITLE_BASE = 2.6;
const SUBTITLE_PER_CHAR = 1 / 16;
const FADE_IN = 0.2;
const FADE_OUT = 0.8;
export const subtitleSeconds = (text = '') => SUBTITLE_BASE + String(text).length * SUBTITLE_PER_CHAR;

const pct = (v) => Math.round(clamp01(v) * 100);

export function lockOnModel(focused, prompts = [], { hold = null, now = 0, force = { readyAt: -Infinity } } = {}) {
  if (!focused || !prompts.length) return null;
  const resting = now < (force?.readyAt ?? -Infinity);
  const cooldown = resting ? clamp01((force.readyAt - now) / FORCE_COOLDOWN) : 0;
  const m = focused.meters;
  return {
    active: true, badge: LOCK_BADGE, hint: LOCK_HINT,
    id: focused.id, name: focused.name ?? '', title: focused.title ?? '', mood: focused.mood ?? null,
    readout: m ? `Fear ${pct(m.fear)} · Morale ${pct(m.morale)} · Loyalty ${pct(m.loyalty)}` : '',
    prompts: prompts.map((p) => {
      const cooling = Boolean(p.cooling) || (resting && (p.action === 'force_probe' || p.action === 'force_warning'));
      return {
        key: p.key, action: p.action, label: p.label, hold: Boolean(p.hold), cooling,
        progress: hold && hold.key === p.key && p.hold && !cooling ? clamp01(hold.t / HOLD_SECONDS) : 0,
        cooldown: cooling ? cooldown : 0,
      };
    }),
  };
}

export function subtitleModel(dialogue, now = 0) {
  if (!dialogue || (!dialogue.line && !dialogue.playerLine) || !(dialogue.at <= now)) return null;
  const spoken = [dialogue.playerLine, dialogue.line].filter(Boolean).join(' ');
  const age = now - dialogue.at;
  const span = subtitleSeconds(spoken);
  if (age > span) return null;
  const opacity = Math.min(clamp01(age / FADE_IN), clamp01((span - age) / FADE_OUT));
  return { speaker: dialogue.speaker ?? '', playerLine: dialogue.playerLine ?? null, line: dialogue.line ?? null, opacity };
}

export function crewHudModel({ focused = null, prompts = [], hold = null, dialogue = null, now = 0, force } = {}) {
  return { now, lockOn: lockOnModel(focused, prompts, { hold, now, force }), subtitle: subtitleModel(dialogue, now) };
}

// --- the renderer

const SVG = 'http://www.w3.org/2000/svg';
const RING_R = 11;
const RING_C = 2 * Math.PI * RING_R;
// ink: warm ivory at low opacity; the edge acts a shade warmer
const INK = 'rgb(236 232 222 / 0.86)';
const DIM = 'rgb(236 232 222 / 0.5)';
const EDGE_INK = 'rgb(232 176 120 / 0.9)';
const HAIR = 'rgb(236 232 222 / 0.24)';
const EDGE = new Set(['force_warning', 'bark_order']);

const style = (node, rules) => Object.assign(node.style, rules);
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};
const setHidden = (node, hidden) => {
  if (node.hidden !== hidden) node.hidden = hidden;
};
const setAttr = (node, name, value) => {
  const v = value === null || value === false ? null : String(value);
  if (node.getAttribute(name) === v) return;
  if (v === null) node.removeAttribute(name);
  else node.setAttribute(name, v);
};

export function createCrewHud(container, { doc = globalThis.document } = {}) {
  const el = (tag, parent) => {
    const e = doc.createElement(tag);
    parent?.append(e);
    return e;
  };
  const svg = (tag, attrs, parent) => {
    const e = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    parent?.append(e);
    return e;
  };

  const root = el('div');
  root.className = 'crew-hud';
  root.setAttribute('aria-live', 'polite');
  style(root, { position: 'absolute', inset: '0', pointerEvents: 'none', color: INK, fontFamily: 'var(--font-sans, system-ui, sans-serif)' });

  const lock = el('section', root);
  lock.className = 'crew-hud-lock';
  lock.setAttribute('aria-label', 'Talking to');
  style(lock, {
    position: 'absolute', right: 'max(28px, env(safe-area-inset-right))', bottom: 'max(64px, calc(env(safe-area-inset-bottom) + 48px))',
    display: 'grid', justifyItems: 'end', gap: '3px',
  });
  const badge = el('p', lock);
  style(badge, { margin: '0', font: '500 var(--hud-fs-label, 12px)/1.3 var(--font-mono, ui-monospace, monospace)', letterSpacing: '0.12em', textTransform: 'uppercase', color: EDGE_INK });
  const name = el('p', lock);
  style(name, { margin: '0', fontSize: 'var(--hud-fs-value, 13px)', letterSpacing: '0.04em' });
  const title = el('p', lock);
  style(title, { margin: '0', fontSize: 'var(--hud-fs-label, 12px)', color: DIM });
  const readout = el('p', lock);
  style(readout, { margin: '0 0 4px', paddingBottom: '5px', borderBottom: `1px solid ${HAIR}`, font: 'var(--hud-fs-label, 12px)/1.3 var(--font-mono, ui-monospace, monospace)', color: DIM });
  const list = el('ul', lock);
  style(list, { margin: '0', padding: '0', listStyle: 'none', display: 'grid', gap: '2px' });
  const caps = Array.from({ length: 4 }, () => {
    const row = el('li', list);
    style(row, { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', minHeight: '26px' });
    const label = el('span', row);
    style(label, { fontSize: 'var(--hud-fs-label, 12px)' });
    const cap = el('span', row);
    style(cap, { position: 'relative', display: 'inline-grid', placeItems: 'center', width: '26px', height: '26px' });
    const ring = svg('svg', { viewBox: '-13 -13 26 26', width: '26', height: '26', 'aria-hidden': 'true' }, cap);
    style(ring, { position: 'absolute', inset: '0' });
    svg('circle', { r: RING_R, fill: 'none', stroke: HAIR, 'stroke-width': '1' }, ring);
    const hold = svg('circle', { r: RING_R, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', transform: 'rotate(-90)', 'stroke-dasharray': `0 ${RING_C.toFixed(1)}` }, ring);
    const key = el('kbd', cap);
    key.className = 'hud-cap';
    return { row, label, key, hold };
  });
  const hint = el('p', lock);
  style(hint, { margin: '4px 0 0', fontSize: 'var(--hud-fs-label, 12px)', color: DIM });
  lock.hidden = true;

  const sub = el('figure', root);
  sub.className = 'crew-hud-sub';
  style(sub, { position: 'absolute', left: '50%', bottom: 'max(40px, calc(env(safe-area-inset-bottom) + 24px))', transform: 'translateX(-50%)', margin: '0', maxWidth: 'min(72ch, 86vw)', textAlign: 'center', display: 'grid', gap: '3px' });
  const subPlayer = el('p', sub);
  style(subPlayer, { margin: '0', fontSize: 'var(--hud-fs-prompt, 16px)', color: DIM });
  const subLine = el('p', sub);
  style(subLine, { margin: '0', fontSize: 'var(--hud-fs-prompt, 16px)' });
  const subSpeaker = el('span', subLine);
  style(subSpeaker, { marginRight: '0.5em', font: '500 var(--hud-fs-label, 12px) var(--font-mono, ui-monospace, monospace)', letterSpacing: '0.1em', textTransform: 'uppercase', color: DIM });
  const subText = el('span', subLine);
  sub.hidden = true;
  container?.append(root);

  function paintLock(m) {
    setHidden(lock, !m);
    if (!m) return;
    setText(badge, m.badge);
    setText(name, m.name);
    setText(title, m.title);
    setHidden(title, !m.title);
    setText(readout, m.readout);
    setHidden(readout, !m.readout);
    setText(hint, m.hint);
    caps.forEach((c, i) => {
      const p = m.prompts[i];
      setHidden(c.row, !p);
      if (!p) return;
      setText(c.key, p.key);
      setText(c.label, p.hold ? `${p.label} (hold)` : p.label);
      const ink = p.cooling ? DIM : EDGE.has(p.action) ? EDGE_INK : INK;
      if (c.row.style.color !== ink) c.row.style.color = ink;
      setAttr(c.row, 'data-cooling', p.cooling ? '' : null);
      const wound = p.cooling ? p.cooldown : p.progress;
      setAttr(c.hold, 'stroke-dasharray', `${(wound * RING_C).toFixed(1)} ${RING_C.toFixed(1)}`);
    });
  }

  function paintSub(s) {
    setHidden(sub, !s);
    if (!s) return;
    setHidden(subPlayer, !s.playerLine);
    setText(subPlayer, s.playerLine ? `“${s.playerLine}”` : '');
    setHidden(subLine, !s.line);
    setText(subSpeaker, s.speaker);
    setText(subText, s.line ?? '');
    const o = s.opacity < 1 ? s.opacity.toFixed(2) : '';
    if (sub.style.opacity !== o) sub.style.opacity = o;
  }

  return {
    root,
    update(model) {
      paintLock(model?.lockOn ?? null);
      paintSub(model?.subtitle ?? null);
    },
    dispose() {
      root.remove();
    },
  };
}
