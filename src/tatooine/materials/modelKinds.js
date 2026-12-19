// What a model's material is, read from the glTF material alone, pure: is
// it a flat stand-in (no colour map, one colour), and which of the town's
// sets dresses it then. The material check (check.js) asks the same.

const METAL = /metal|steel|iron|pipe|tank|vapor|gx8|engine|hull|wreck|crawler|pod|rail|bolt|plate|drum|barrel/i
const PAINT = /paint|panel|door|sign|hatch/i
const STUCCO = /stucco|plaster|render|wash/i
const ADOBE = /adobe|mud|clay|dome|house|hut|wall|arch|tower|court|stall|honey|bay|shelter|tent|footing|box/i

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

// The town's sets drawn at measured albedo, linear: each set's scan is brought to this
// colour (its colour over its own mean), as the land's sets are brought to their look's
// palette. Mos Eisley's adobe and lime plaster are pale, warm and matte (the films; the
// Tunisian ksour of Medenine and Tataouine), the bare metal worn steel under dust. The
// painted metal is drawn as scanned (paint is any colour).
export const TOWN_PALETTE = Object.freeze({
  adobe: [0.46, 0.37, 0.27],
  stucco: [0.58, 0.52, 0.43],
  paintedmetal: null,
  baremetal: [0.52, 0.48, 0.44],
})

/**
 * A material's flat colour, linear [r, g, b], when it is a stand-in: no
 * colour map and no vertex colours (glass and emissive-only materials are
 * left alone). Otherwise null.
 */
export function flatColour(m) {
  if (!m || m.map || m.vertexColors) return null
  if ((m.transmission ?? 0) > 0.5 || (m.transparent && (m.opacity ?? 1) < 0.6)) return null
  const c = m.color
  return c ? [c.r, c.g, c.b] : [1, 1, 1]
}

/** Which town set dresses a flat material: by its name first, then by its colour (grey reads as metal, warm as adobe). */
export function townSetFor(name, colour = [0.5, 0.45, 0.4]) {
  if (PAINT.test(name)) return 'paintedmetal'
  if (METAL.test(name)) return 'baremetal'
  if (STUCCO.test(name)) return 'stucco'
  if (ADOBE.test(name)) return 'adobe'
  const [r, , b] = colour
  const warm = r / Math.max(1e-3, b)
  if (warm < 1.15) return 'baremetal'
  return lum(colour) > 0.45 ? 'stucco' : 'adobe'
}

/** Is a colour flat grey or white (no hue, or nearly no hue): what the check forbids on a stand-in. */
export function greyOrWhite(c) {
  const mx = Math.max(...c)
  const mn = Math.min(...c)
  return mx < 1e-3 || (mx - mn) / mx < 0.06
}
