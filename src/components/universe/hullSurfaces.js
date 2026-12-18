// A home station's painted hull surfaces, made ahead (scripts/bake-home-hull-surfaces.mjs) rather than painted on
// the main thread as the ship comes near: the Home hull's plating alone held one frame 107 ms at Low and 195 ms at
// Ultra being painted. Each surface at each size a level gives it is three WebP files (the colour lossy; the
// normal and the ORM lossless), fetched as the hull starts to be made and decoded off the main thread
// (createImageBitmap). The kit's maps (lib/three/built/maps.js) take them through its `paint`, in place of the
// recipe; a surface or a size with no files is painted as it always was.
//
//   BAKED: { [surface]: [sizes] }, what scripts/bake-home-hull-surfaces.mjs wrote (hullSurfaces.test.js holds it to
//     the files and to the sizes the levels give)
//   surfaceUrl(name, size, kind) → its file, kind 'colour' | 'normal' | 'orm'
//   loadBaked(names, sizeOf, { fetch, decode }) → Promise<Map name → { size, colour, normal, orm, cut: null }>:
//     the baked ones of `names` at the size `sizeOf(name)` gives, decoded; one that fails to come is left out
//   bakedPaint(baked, paint) → (name, size) → the painter's build: the baked one when it is that size, else
//     `paint(name, size)`
//   decodeBitmap(blob) → an ImageBitmap the right way up for a texture left with flipY on (three leaves an
//     ImageBitmap as it is: a canvas is flipped as it is sent), its bytes untouched by colour management

export const BAKED = Object.freeze({
  plating: Object.freeze([512, 1024]),
  micro: Object.freeze([256, 512]),
  foil: Object.freeze([256, 512]),
  solar: Object.freeze([256, 512]),
  paint: Object.freeze([256, 512]),
});

export const KINDS = Object.freeze(['colour', 'normal', 'orm']);

export const surfaceUrl = (name, size, kind) => `/textures/universe/home/hull/${name}-${size}-${kind}.webp`;

export const decodeBitmap = (blob) => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

export async function loadBaked(names, sizeOf, { fetch = globalThis.fetch, decode = decodeBitmap } = {}) {
  const got = new Map();
  await Promise.all(
    names.map(async (name) => {
      const size = sizeOf(name);
      if (!BAKED[name]?.includes(size)) return;
      try {
        const [colour, normal, orm] = await Promise.all(
          KINDS.map(async (kind) => {
            const r = await fetch(surfaceUrl(name, size, kind));
            if (!r.ok) throw new Error(`${r.status}`);
            return decode(await r.blob());
          }),
        );
        got.set(name, { size, colour, normal, orm, cut: null });
      } catch {
        /* painted, as before */
      }
    }),
  );
  return got;
}

export const bakedPaint = (baked, paint) => (name, size) => {
  const b = baked.get(name);
  return b && b.size === size ? b : paint(name, size);
};
