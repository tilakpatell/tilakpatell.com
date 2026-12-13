// A town's gauges, written straight into the elements that show them
// (docs/health/RULES.md, "The worlds' HUDs": numbers through refs), as
// components/cybertron/game/hudWrite.js does for Cybertron: a meter's fill
// and the value a screen reader hears, a needle's place, a count that runs.
// A town's frame calls these with what its rules hold; an element is written
// only when what it shows has changed (the last value is kept on the
// element, so one React has just made is written at once), and what changes
// the HUD's structure (a mode, a phase, a count that adds a row) still goes
// through React state. The strings are the ones React wrote before: the
// same pixels, the same words read out.
//
//   gaugeEls(root, into) → into, { name: element } for each [data-g="name"] under root
//   meter(el, now, k): a .shire-meter: aria-valuenow, and its bar at scaleX(k)
//   style(el, prop, value) · attr(el, name, value) · flag(el, name, on) · text(el, words)
//
// ./useGauges.js is the hook that finds them after each render and calls a
// town's writer.

const moved = (el, slot, v) => {
  const had = el.__g ?? (el.__g = {});
  if (had[slot] === v) return false;
  had[slot] = v;
  return true;
};

export function gaugeEls(root, into = {}) {
  for (const k of Object.keys(into)) delete into[k];
  const found = root?.querySelectorAll?.('[data-g]') ?? [];
  for (const el of found) into[el.getAttribute('data-g')] = el;
  return into;
}

export function meter(el, now, k) {
  if (!el) return;
  if (moved(el, 'now', now)) el.setAttribute('aria-valuenow', String(now));
  if (moved(el, 'k', k)) {
    const bar = el.__bar ?? (el.__bar = el.querySelector('.shire-meter-bar > span'));
    if (bar) bar.style.transform = `scaleX(${k})`;
  }
}

export function style(el, prop, value) {
  if (el && moved(el, prop, value)) el.style[prop] = value;
}

export function attr(el, name, value) {
  if (el && moved(el, name, value)) el.setAttribute(name, String(value));
}

// (a data attribute that is there or not, as React writes `x || undefined`)
export function flag(el, name, on) {
  if (!el || !moved(el, name, Boolean(on))) return;
  if (on) el.setAttribute(name, 'true');
  else el.removeAttribute(name);
}

export function text(el, words) {
  if (el && moved(el, 'text', words)) el.textContent = words;
}
