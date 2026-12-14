// A photograph of the view: key I on the universe map and in the planet
// flight draws the frame once more at 3840 × 2160, one device pixel a CSS
// one, 16:9 whatever the window's shape or the level's ratio, and saves it
// as a PNG. Astra's own key and size (astra:src/main.js:45-58, 98-103: "the
// current frame once more at 3840x2160, dpr 1 … regardless of window or
// graphics mode"), which the site had only inside the embedded Explorer
// page (the parity audit's pipeline 14).
//
// How: the runtime is asked for that size (its resize is taken at the next
// frame's start), the frame is copied as it is drawn (rt.snapshotTo, the
// copy a handover's still is made from), the size and ratio are put back,
// and the copy is saved. The world is drawn at the level in force: nothing
// is raised for the picture but its pixels. A chip whose longest side is
// under 3840 is drawn a hair under its limit by the renderer's own fit, and
// the file is the size that came out.
//
// PHOTO
// wantsPhoto(event, world) → whether this key press asks for one   (pure)
// fileName(world, date) → 'tilakpatell-universe-2026-12-14-213005.png'   (pure)
// photograph(rt, { doc, frame, now, w, h, wait }) → Promise<{ blob, w, h } | null>
// save(doc, blob, name)   (a download)
// bindPhoto(rt, win) → undo   (the key, on the worlds that take it)

// (`wait`: ms the frame at that size is waited for, by the clock: a weak
// chip's frame at 3840 × 2160 can take seconds)
export const PHOTO = Object.freeze({ w: 3840, h: 2160, key: 'KeyI', worlds: Object.freeze(['universe', 'flight']), wait: 20000 });

const typing = (el) => Boolean(el) && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? ''));

export function wantsPhoto(e, world, p = PHOTO) {
  if (!e || e.code !== p.key || e.repeat) return false;
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
  if (typing(e.target)) return false;
  return p.worlds.includes(world);
}

const two = (n) => String(n).padStart(2, '0');
export function fileName(world = 'view', date = new Date()) {
  const d = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  const t = `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
  return `tilakpatell-${String(world).replace(/[^a-z0-9-]/gi, '') || 'view'}-${d}-${t}.png`;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

let busy = false;
export async function photograph(rt, { doc = document, frame = nextFrame, now = () => performance.now(), w = PHOTO.w, h = PHOTO.h, wait = PHOTO.wait } = {}) {
  const gfx = rt?.gfx;
  const world = rt?.current;
  if (busy || !gfx || !world || rt.loading) return null;
  busy = true;
  const was = { w: gfx.size.w, h: gfx.size.h, ratio: gfx.ratio };
  const host = doc.createElement('div');
  let release = null;
  try {
    gfx.setRatio(1);
    rt.resize(w, h);
    release = rt.snapshotTo(host);
    // (the copy lands in the frame the new size is drawn in)
    const t0 = now();
    while (!host.firstChild && now() - t0 < wait && rt.current === world) await frame();
    const still = host.firstChild;
    // (left meanwhile, or never drawn: nothing to save)
    if (!still || rt.current !== world) return null;
    const blob = await new Promise((resolve) => still.toBlob(resolve, 'image/png'));
    return blob ? { blob, w: still.width, h: still.height } : null;
  } catch {
    return null;
  } finally {
    release?.();
    if (rt.current === world) {
      gfx.setRatio(was.ratio);
      rt.resize(was.w, was.h);
    }
    busy = false;
  }
}

export function save(doc, blob, name) {
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function bindPhoto(rt, win) {
  if (!rt || !win?.addEventListener) return () => {};
  const onKey = async (e) => {
    const id = rt.current?.module?.id ?? null;
    if (!wantsPhoto(e, id)) return;
    e.preventDefault?.();
    const shot = await photograph(rt, { doc: win.document });
    if (!shot) return;
    save(win.document, shot.blob, fileName(id));
    rt.events?.emit?.('toast', { text: `Photograph saved, ${shot.w} × ${shot.h}` });
    if (import.meta.env?.DEV) win.__tpPhoto = { w: shot.w, h: shot.h, bytes: shot.blob.size };
  };
  // (on the way down: a world's own key handling stops a press before it
  // comes back up to the window)
  win.addEventListener('keydown', onKey, true);
  return () => win.removeEventListener('keydown', onKey, true);
}
