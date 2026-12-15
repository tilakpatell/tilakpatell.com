// Several role or project titles can mount together. Inserting, measuring
// and removing a probe for each in turn forces a layout for every title.
export function fitTitles(titles, styleOf = getComputedStyle) {
  const work = [];
  for (const title of titles) {
    const el = title.element;
    const width = el.clientWidth;
    if (!width || width === title.width) continue;
    title.width = width;
    const words = el.textContent.split(/[\s/\-–—]+/).filter(Boolean);
    if (!words.length) continue;
    const probe = el.cloneNode(false);
    probe.removeAttribute('id');
    probe.setAttribute('aria-hidden', 'true');
    probe.textContent = words.reduce((a, b) => (b.length > a.length ? b : a));
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;width:auto;max-width:none;left:0;top:0;margin:0';
    work.push({ el, probe, width });
  }
  for (const { el, probe } of work) el.parentElement.appendChild(probe);
  for (const item of work) {
    item.need = item.probe.getBoundingClientRect().width;
    item.size = parseFloat(styleOf(item.probe).fontSize);
  }
  for (const { el, probe, width, need, size } of work) {
    probe.remove();
    if (need > width) el.style.fontSize = `${(size * width * 0.98) / need}px`;
    else el.style.removeProperty('font-size');
  }
}
