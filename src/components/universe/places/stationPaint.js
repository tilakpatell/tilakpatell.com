// The generated stations' colours: each family's paint (linear) under a part's material, and what gives light
// (a colour over 1, in the scene's own units: over the bloom's threshold where it should flare). Pure.
//
// PAINT, LIGHT; lin(hex) → a linear colour; times(c, k) → c scaled

export const lin = (hex) => {
  const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255);
  return c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
};
export const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export const PAINT = Object.freeze({
  white: lin(0xf0f1ec),
  bone: lin(0xcfcabb),
  graphite: lin(0x3a3e45),
  steel: lin(0x8a9098),
  dark: lin(0x24262b),
  teal: lin(0x1f8f88),
  amber: lin(0xd98a1e),
  red: lin(0xa8281e),
  hazard: lin(0xe0b020),
  rust: lin(0x8a5a3c),
  olive: lin(0x6f7460),
  navy: lin(0x2c3a52),
  violet: lin(0x5e4494), // (the Curve's: its stations painted like toys)
  orange: lin(0xe0702a),
  cream: lin(0xe8dec4),
});
// what gives light, in the scene's own units: over the bloom's threshold where it should flare
export const LIGHT = Object.freeze({
  window: times(lin(0xffe2b0), 3.2),
  cool: times(lin(0xcfe8ff), 3.6),
  strip: times(lin(0xdff0ff), 7),
  flood: times(lin(0xfff1d6), 9),
  red: times(lin(0xff3020), 8),
  green: times(lin(0x30ff60), 6),
  white: times(lin(0xffffff), 9),
  amber: times(lin(0xffa030), 7),
  forge: times(lin(0xff6a1a), 6),
  grow: times(lin(0x7dff8a), 2.4),
  lime: times(lin(0xb6ff6a), 5), // (the Curve's own light)
});
