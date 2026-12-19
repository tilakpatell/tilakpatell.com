/* global document */
// The focus shown or not: a control's box shot focused and unfocused (twice, so what moved behind it is not taken for
// a ring), decoded to RGBA for rules.mjs's focusVisible. Pads the box by PAD px so a ring drawn outside it is seen.
import sharp from 'sharp';

const PAD = 4;
const clipOf = (box, vp) => {
  const x = Math.max(0, Math.floor(box.left - PAD));
  const y = Math.max(0, Math.floor(box.top - PAD));
  const w = Math.min(vp.width - x, Math.ceil(box.width + PAD * 2));
  const h = Math.min(vp.height - y, Math.ceil(box.height + PAD * 2));
  return w > 2 && h > 2 ? { x, y, width: w, height: h } : null;
};
const rgba = async (png) => new Uint8Array(await sharp(png).ensureAlpha().raw().toBuffer());

// the box of the control marked `id`, as the screen has it now
export const viewBox = (page, id) =>
  page.evaluate((i) => {
    const r = document.querySelector(`[data-walk="${i}"]`)?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  }, id);

export async function shootBox(page, id) {
  const box = await viewBox(page, id);
  const clip = box && clipOf(box, page.viewportSize());
  if (!clip) return null;
  return { clip, img: await rgba(await page.screenshot({ clip, animations: 'disabled', caret: 'hide' })) };
}

export async function shootClip(page, clip) {
  return rgba(await page.screenshot({ clip, animations: 'disabled', caret: 'hide' }));
}
