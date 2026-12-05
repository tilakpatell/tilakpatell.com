/* global window, document, getComputedStyle, NodeFilter, CSS */
// What scripts/devices-check.mjs asks a page: run in the browser (Playwright
// serialises this one function, so it leans on nothing outside itself), it
// returns rectangles and numbers and judges nothing. scripts/lib/devices.mjs's
// `judge` reads them.
//
//   probe({ rest }) → { width, height, scrollWidth, coarse, wideEls, controls, fixed, clipped, small, prose }
//   (a control is { id, inside, box, hit, … }: what it draws, what takes its press, and the control it sits in)
//
// `rest` is the page with nothing open over it: only then are things below
// the fold counted (under a dialog they are not what the visitor is using).

export function probe({ rest = true } = {}) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const round = (r) => ({ x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
  const name = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter((c) => c && !/[[\]:/]/.test(c)).slice(0, 3) : [];
    // (an id React made up, _r_3_, is a different one on every page: left out)
    const id = el.id && !/^_r_|^:r/.test(el.id) ? `#${el.id}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls.length ? `.${cls.join('.')}` : ''}`;
  };
  // the element and what holds it, nearest first: enough to find it in the
  // code, and to say whose it is
  const trail = (el) => {
    const out = [];
    for (let e = el; e && e !== document.documentElement && out.length < 12; e = e.parentElement) out.push(name(e));
    return out;
  };
  const selector = (el) => trail(el).slice(0, 3).reverse().join(' > ');
  // (asked of every control and every run of text: each element's answer is kept)
  const veiled = new WeakMap();
  const hidden = (e) => {
    if (!e || e === document.documentElement) return false;
    if (veiled.has(e)) return veiled.get(e);
    const clip = getComputedStyle(e).clipPath;
    const is = (clip !== 'none' && /inset\((50|100)%\)/.test(clip)) || e.getAttribute('aria-hidden') === 'true' || !!e.inert || hidden(e.parentElement);
    veiled.set(e, is);
    return is;
  };
  const shown = (el) => {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 3 || r.height < 3) return false; // (a skip link, an .sr-only input)
    return !hidden(el);
  };
  const inView = (r) => r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
  // is the element what a tap at this point would land on?
  const onTop = (el, x, y) => {
    const hit = document.elementFromPoint(Math.min(W - 1, Math.max(0, x)), Math.min(H - 1, Math.max(0, y)));
    return !!hit && (el.contains(hit) || hit.contains(el));
  };
  const rows = new WeakMap();
  const scroller = (el) => {
    const e = el.parentElement;
    if (!e || e === document.body) return null;
    if (rows.has(e)) return rows.get(e);
    const s = getComputedStyle(e);
    const is = /(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 ? e : scroller(e);
    rows.set(e, is);
    return is;
  };

  // inside something that hides what runs out of it: not the page's overflow
  const cuts = new WeakMap();
  const cut = (el) => {
    const e = el.parentElement;
    if (!e || e === document.body) return false;
    if (cuts.has(e)) return cuts.get(e);
    const is = /(hidden|clip)/.test(getComputedStyle(e).overflowX) || cut(e);
    cuts.set(e, is);
    return is;
  };

  // ── sideways overflow, and what sticks out ──
  // (html and body clip sideways overflow, so their scrollWidth never says
  // there is any: the clip is lifted for the measurement and put back)
  const [html, body] = [document.documentElement, document.body];
  const kept = [html.style.overflowX, body.style.overflowX];
  html.style.overflowX = 'visible';
  body.style.overflowX = 'visible';
  const scrollWidth = Math.max(html.scrollWidth, body.scrollWidth);
  [html.style.overflowX, body.style.overflowX] = kept;
  const wideEls = [];
  if (scrollWidth > W + 1) {
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > W + 1 && getComputedStyle(el).position !== 'fixed' && !scroller(el) && !cut(el)) wideEls.push({ selector: selector(el), trail: trail(el), right: Math.round(r.right) });
    }
    wideEls.sort((a, b) => b.right - a.right);
    wideEls.length = Math.min(wideEls.length, 5);
  }

  // ── controls and their hit areas ──
  // A hit area may be wider than what is drawn: a ::before or ::after laid
  // over the control (inset: -8px 0) takes the tap too.
  const pseudoRect = (el, r, which) => {
    const s = getComputedStyle(el, which);
    if (s.content === 'none' || s.position !== 'absolute' || s.pointerEvents === 'none' || s.display === 'none') return null;
    const [l, t, w, h] = [s.left, s.top, s.width, s.height].map(parseFloat);
    if (![l, t, w, h].every(Number.isFinite)) return null;
    return { left: r.left + el.clientLeft + l, top: r.top + el.clientTop + t, right: r.left + el.clientLeft + l + w, bottom: r.top + el.clientTop + t + h };
  };
  const hitRect = (el) => {
    const r = el.getBoundingClientRect();
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    const grow = (b) => {
      if (b) box = { left: Math.min(box.left, b.left), top: Math.min(box.top, b.top), right: Math.max(box.right, b.right), bottom: Math.max(box.bottom, b.bottom) };
    };
    if (getComputedStyle(el).position !== 'static') {
      grow(pseudoRect(el, r, '::before'));
      grow(pseudoRect(el, r, '::after'));
    }
    // (an inline link that wraps: its first line's box)
    return { x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top };
  };
  // a link or a word-button in running text: inline, with the sentence's words beside it
  const inlineLink = (el) => {
    if (!/^(A|BUTTON)$/.test(el.tagName) || !/^inline(-block)?$/.test(getComputedStyle(el).display)) return false;
    const p = el.parentElement;
    if (!p || !(el.textContent ?? '').trim()) return false;
    // (words of the sentence beside it, or the next word of a list set as a line: "Java, Python, C")
    return [...p.childNodes].some((n) => n !== el && (n.nodeType === 3 ? n.textContent.trim().length > 0 : n.nodeType === 1 && /^inline(-block)?$/.test(getComputedStyle(n).display)));
  };
  const controls = [];
  const seenControls = new Map();
  const offEdge = [];
  for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=radio], [role=switch]')) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || !shown(el)) continue;
    if (getComputedStyle(el).pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    const seen = inView(r);
    if (seen ? !onTop(el, r.left + r.width / 2, r.top + r.height / 2) : !rest) continue;
    if (!seen && scroller(el)) continue; // (waiting off the edge of a swiping row)
    // (a button half off the side of the screen, where no row scrolls to it)
    if (seen && (r.right > W + 2 || r.left < -2) && getComputedStyle(el).position !== 'fixed' && !scroller(el)) offEdge.push({ selector: selector(el), trail: trail(el), why: 'runs off the screen' });
    const id = controls.length + 1;
    seenControls.set(el, id);
    let inside = null;
    for (let e = el.parentElement; e && !inside; e = e.parentElement) inside = seenControls.get(e) ?? null;
    // (a field's label takes the press for it too: its own size, kept apart,
    // since a box drawn round the two would lie over whatever sits beside the field)
    const lab = el.matches('input, select, textarea, [role=switch], [role=radio]') ? (el.closest('label') ?? (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null)) : null;
    const label = lab ? round(lab.getBoundingClientRect()) : null;
    // (in the bar or another fixed thing: a layer over the page, not beside what scrolls under it)
    let layer = 0;
    for (let e = el; e && e !== document.body && !layer; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) layer = 1;
    controls.push({ id, inside, layer, label, box: round(r), selector: selector(el), trail: trail(el), name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40), hit: round(hitRect(el)), inline: inlineLink(el) });
  }

  // ── fixed and sticky things ──
  // A fixed box that takes no taps but holds things that do (the bar's
  // wrapper) is measured as those things; a veil over the whole screen is
  // nothing to cross. Under a dialog only what a tap can reach counts.
  const fixed = [];
  const cover = (r) => r.width * r.height >= W * H * 0.95;
  const hasContent = (el) => (el.innerText ?? '').trim().length > 0 || !!el.querySelector('button, a[href], input, svg, img');
  const reachable = (el, r) => [0.5, 0.2, 0.8].some((f) => onTop(el, r.left + r.width * f, r.top + r.height * f));
  let n = 0;
  const add = (el, within = null) => {
    const r = el.getBoundingClientRect();
    if (!shown(el) || !inView(r) || cover(r)) return null;
    const s = getComputedStyle(el);
    const taps = s.pointerEvents !== 'none';
    if (taps && !reachable(el, r)) return null;
    if (!taps && !rest) return null;
    // where its words and buttons are, inside its padding (a bar may run its
    // ground under the notch as long as what is read stays clear)
    let inner = null;
    const kids = [...el.querySelectorAll('*')].filter((k) => (k.matches('button, a[href], input, svg, img') || [...k.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) && shown(k));
    for (const k of kids) {
      const kr = k.getBoundingClientRect();
      inner = inner ? { left: Math.min(inner.left, kr.left), top: Math.min(inner.top, kr.top), right: Math.max(inner.right, kr.right), bottom: Math.max(inner.bottom, kr.bottom) } : { left: kr.left, top: kr.top, right: kr.right, bottom: kr.bottom };
    }
    // (what its own box cuts off, scrolled away inside it, is not on the screen)
    if (inner && /(hidden|clip|auto|scroll)/.test(`${s.overflowX} ${s.overflowY}`)) inner = { left: Math.max(inner.left, r.left), top: Math.max(inner.top, r.top), right: Math.min(inner.right, r.right), bottom: Math.min(inner.bottom, r.bottom) };
    const id = ++n;
    // (a box that takes no taps, laid across the screen to place what is in
    // it, a toast's host, is where its contents are)
    const box = !taps && inner ? { x: inner.left, y: inner.top, width: inner.right - inner.left, height: inner.bottom - inner.top } : r;
    fixed.push({ id, within, selector: selector(el), trail: trail(el), rect: round(box), inner: inner ? round({ x: inner.left, y: inner.top, width: inner.right - inner.left, height: inner.bottom - inner.top }) : null, content: hasContent(el), taps });
    return id;
  };
  const ids = new Map();
  for (const el of document.body.querySelectorAll('*')) {
    const s = getComputedStyle(el);
    const stuck = s.position === 'sticky' && Math.abs(el.getBoundingClientRect().top - parseFloat(s.top)) < 1.5;
    if (s.position !== 'fixed' && !stuck) continue;
    let up = null;
    for (let e = el.parentElement; e; e = e.parentElement) if (ids.has(e)) { up = ids.get(e); break; }
    if (s.pointerEvents === 'none' && el.querySelector('*')) {
      // the things inside it that take a tap, each on its own
      const taking = [...el.querySelectorAll('*')].filter((k) => getComputedStyle(k).pointerEvents !== 'none' && getComputedStyle(k.parentElement).pointerEvents === 'none');
      if (taking.length) {
        for (const k of taking) { const id = add(k, up); if (id) ids.set(k, id); }
        continue;
      }
    }
    const id = add(el, up);
    if (id) ids.set(el, id);
  }

  // ── text: cut off, small, or a long line ──
  const clipped = [...offEdge];
  const small = [];
  const prose = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const done = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim();
    const el = node.parentElement;
    if (!text || !el || done.has(el) || el.closest('script, style, noscript, svg, canvas')) continue;
    done.add(el);
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    const seen = inView(r);
    if (seen ? !onTop(el, r.left + Math.min(r.width / 2, 20), r.top + Math.min(r.height / 2, 10)) && !rest : !rest) continue;
    const s = getComputedStyle(el);
    // cut off inside its own box with no ellipsis to say so, or off the
    // screen's edge where no row scrolls to it
    if (/(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2 && s.whiteSpace.includes('nowrap')) clipped.push({ selector: selector(el), trail: trail(el), why: `${el.scrollWidth - el.clientWidth}px hidden` });
    else if (seen && (r.right > W + 2 || r.left < -2) && s.position !== 'fixed' && !scroller(el) && !el.closest('[class*="marquee"], [class*="ticker"]')) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const tr = range.getBoundingClientRect();
      if (tr.width && (tr.right > W + 2 || tr.left < -2)) clipped.push({ selector: selector(el), trail: trail(el), why: 'runs off the screen' });
    }
    const size = parseFloat(s.fontSize);
    const own = [...el.childNodes].filter((c) => c.nodeType === 3).reduce((t, c) => t + c.textContent.trim().length, 0);
    // prose: a sentence's worth of words in one element
    if (own >= 60 && size < 14) small.push({ selector: selector(el), trail: trail(el), size });
    if (el.matches('p, li, dd, blockquote, figcaption') && (el.textContent ?? '').trim().length >= 120 && !el.closest('pre, code, table')) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = [...range.getClientRects()].filter((q) => q.width > 1);
      const longest = lines.reduce((m, q) => Math.max(m, q.width), 0);
      const rule = document.createElement('span');
      rule.style.cssText = 'position:absolute;visibility:hidden;height:0;padding:0;border:0;width:1ch';
      el.appendChild(rule);
      const ch = rule.getBoundingClientRect().width;
      rule.style.width = 'var(--measure)';
      const measure = rule.getBoundingClientRect().width;
      rule.remove();
      if (ch > 0 && measure > 0) prose.push({ selector: selector(el), trail: trail(el), ch: longest / ch, measure: measure / ch });
    }
  }

  return { width: W, height: H, scrollWidth, coarse: window.matchMedia('(pointer: coarse)').matches, wideEls, controls, fixed, clipped, small, prose };
}
