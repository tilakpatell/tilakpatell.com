// A horizon on three planes inside each tear. These silhouettes stay legible
// when a whole reality is only a few dozen pixels across.
export const LANDSCAPE = `
float maskBelow(float distanceAbove) {
  float w = max(fwidth(distanceAbove), 0.002);
  return 1. - smoothstep(-w, w, distanceAbove);
}
float ridge(float x) {
  return 0.48 * sin(3.6 * x) + 0.29 * sin(7. * x + 1.3) + 0.11 * sin(17. * x);
}
float peak(float x) {
  return 1. - 2. * abs(fract(x) - 0.5);
}
vec3 landscape(vec2 q, vec2 look, int kind, float seed, vec3 sky, vec3 land, vec3 lip) {
  vec2 back = q + look * 0.22;
  vec2 mid = q + look * 0.10;
  float x = mid.x + seed * 3.;
  vec3 ink = mix(land, vec3(0.006, 0.010, 0.025), 0.76);
  vec3 col = mix(sky * 0.44, mix(sky, lip, 0.45), 1. - smoothstep(-0.25, 0.98, back.y));
  vec2 moon = back - vec2(0.25 - 0.54 * seed, 0.32 + seed * 0.17);
  float moonSize = 0.18 + seed * 0.11;
  float disc = maskBelow(length(moon) - moonSize);
  if (kind == 3) disc *= 1. - maskBelow(length(moon + vec2(0.092, -0.053)) - moonSize);
  col = mix(col, lip, disc);
  if (kind == 2) col = mix(col, lip, maskBelow(length(moon + vec2(0.38, -0.16)) - 0.065));
  float distanceHill = back.y + 0.08 - ridge(back.x + seed * 6.) * 0.20;
  col = mix(col, mix(land, sky, 0.52), maskBelow(distanceHill));
  float ground = -0.36 + 0.14 * ridge(q.x - seed);

  if (kind == 0) {
    // Bulbous rock chimneys on the pink flats, with a cool turquoise shadow.
    float slope = pow(max(0., cos(x * 7.1 + 0.15 * sin(mid.y * 16.))), 3.);
    float chimney = -0.26 + slope * (0.47 + 0.12 * sin(2.1 * x));
    float pillar = maskBelow(mid.y - chimney);
    col = mix(col, mix(land * 0.48, land, smoothstep(-0.62, 0.2, sin(x * 7.1))), pillar);
    ink = vec3(0.015, 0.095, 0.107);
  } else if (kind == 1) {
    // A stepped city, narrow antennas and rows of lit windows.
    float block = floor(x * 4.6);
    float lot = fract(x * 4.6);
    float height = fract(sin(block * 37.13 + seed) * 782.56);
    float tower = -0.14 + 0.51 * height
      - 0.10 * step(0.31, abs(lot - 0.5)) - 0.48 * step(0.42, abs(lot - 0.5));
    tower += 0.17 * (1. - smoothstep(0.018, 0.045, abs(lot - 0.5)));
    float pixel = max(fwidth(mid.y), 0.002);
    float city = 1. - smoothstep(-pixel, pixel, mid.y - tower);
    float deck = sin((mid.y - tower) * 64.);
    float lamps = smoothstep(0.48, 0.83, deck) * (1. - smoothstep(0.14, 0.27, abs(lot - 0.48)));
    col = mix(col, mix(land * 0.31, lip, lamps * 0.48), city);
  } else if (kind == 2) {
    // Broad-capped, crooked mushrooms over a luminous marsh.
    float stem = fract(x * 1.8 + 0.15 * mid.y) - 0.5;
    float top = 0.09 + 0.19 * sin(floor(x * 1.8 + 0.15 * mid.y) * 4.);
    float stalk = max(abs(stem) - 0.035, mid.y - top);
    float cap = max(length(vec2(stem * 1.9, (mid.y - top) * 4.4)) - 0.65, top - mid.y - 0.032);
    col = mix(col, land * 0.43, maskBelow(min(stalk, cap)));
    ground += 0.065 * sin(q.x * 7.);
  } else if (kind == 3) {
    // The sharp light and shade on triangular ice spires share a ridgeline.
    float facet = fract(x * 2.6);
    float spire = -0.26 + peak(x * 2.6) * (0.60 + 0.19 * sin(x * 3.));
    vec3 ice = mix(land * 0.46, mix(sky, lip, 0.38), smoothstep(0.49, 0.51, facet));
    col = mix(col, ice, maskBelow(mid.y - spire));
    ground += 0.12 * peak(q.x * 2.);
  } else {
    // A ring passes in front of the planet on its near side and behind on its far side.
    vec2 ring = vec2(moon.x + 0.36 * moon.y, 3.1 * (moon.y - 0.31 * moon.x));
    float band = maskBelow(abs(length(ring) - 0.48) - 0.038);
    col = mix(col, mix(lip, sky, 0.27), band * max(1. - disc, step(ring.y, 0.)));
    col = mix(col, land * 0.70, maskBelow(mid.y + 0.24 - 0.19 * peak(x * 1.8)));
  }
  col = mix(col, ink, maskBelow(q.y - ground));
  float shelf = -0.56 + 0.08 * ridge(1.6 * q.x + 2.);
  col = mix(col, ink * 0.58, maskBelow(q.y - shelf));
  return col;
}`;
