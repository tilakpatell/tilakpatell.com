// A flick can cross several sections. Each colour invalidates the whole
// document twice, including the guard against hundreds of transitions.
// On a phone keep the last section crossed and dress the page at rest.
export function sectionColour(wear, phone, page = document) {
  if (!phone) return { show: wear, reset: () => wear(null), dispose() {} };
  const nativeEnd = 'onscrollend' in page;
  let moving = false;
  let timer;
  let pending;
  const settle = () => {
    moving = false;
    if (pending !== undefined) wear(pending);
    pending = undefined;
  };
  // A long frame can put hundreds of milliseconds between scroll events.
  // Wait for the browser to signal a stop if it knows how.
  const stopped = () => {
    clearTimeout(timer);
    timer = setTimeout(settle, 220);
  };
  const scroll = () => {
    moving = true;
    if (nativeEnd) clearTimeout(timer);
    else stopped();
  };
  page.addEventListener('scroll', scroll, { passive: true });
  if (nativeEnd) page.addEventListener('scrollend', stopped);
  return {
    show(id) {
      if (moving) pending = id;
      else wear(id);
    },
    reset() {
      clearTimeout(timer);
      pending = null;
      settle();
    },
    dispose() {
      clearTimeout(timer);
      page.removeEventListener('scroll', scroll);
      if (nativeEnd) page.removeEventListener('scrollend', stopped);
    },
  };
}

// Wear a colour on <html>. A phone (data-handheld) has no colour fades
// (index.css), so it is one restyle. Elsewhere every colour transition is
// held off for two frames so the change is still one restyle, not hundreds
// of animations. Returns what undoes a pending release.
export function wearColour(root, theme, frame = requestAnimationFrame, cancel = cancelAnimationFrame) {
  if (root.hasAttribute('data-handheld')) {
    root.dataset.theme = theme;
    return () => {};
  }
  root.classList.add('theme-switching');
  root.dataset.theme = theme;
  let id = frame(() => {
    id = frame(() => root.classList.remove('theme-switching'));
  });
  return () => cancel(id);
}
