// The nav map's stage, painted: one 2D canvas under the chart's names. Deep
// space behind (a haze of colour and three layers of stars that slide past
// one another as the chart turns), then the plane of sectors, which has no
// edge: its light is brightest under the focus and it runs out to a glow
// along its horizon, its grid (the squares, a finer one under them) fading
// with the distance; the focus's sector lit and named in its corner; the
// rings round the home system, the belt and the Curve, and the Maw's wake as a
// faint band (its discs, wake.js, filled as one: `regions`' 'wake'); a small needle for
// north; then every place: its stem and the foot it stands on, and the place
// itself as a light of its own kind (a world a lit bead, a station a
// diamond, a system a star with its reach round it, a nebula a cloud, a
// black hole its disc, a portal its ring), the far ones first and fainter.
// What goes where is stage.js's and place.js's; this only draws it, and
// draws nothing where there's no canvas to draw on (a server, a browser
// with no 2D context).
//
// paintStage(canvas, { frame, view, grid, dust, level, minor, regions, rings, captions, placed, dim, clear, horizon, north, lightOf, sectorName, ink })
//   (rings: stage.js's shipRings, each with the `text` of its distance; captions: the ids of the parts of space
//   whose names are captions over their places, which get no tick)
//   (dust: stage.js's stageDust; level: the chart's, which says how small a far place's light is; minor: the ids
//   of the places whose names have thinned out, each a smaller light on no stem; a placed one `under` another's
//   name or dot, place.js's, is drawn not at all, as its button isn't)
//   (clear: the boxes of the places' names, [{ x0, y0, x1, y1 }]: no sector's
//   name is written on one; horizon: the page's y the plane ends at, or null;
//   north: the way north points on the page; lightOf(placed) → 0…1, how
//   bright a place is for how far off it is; ink: inkOf's, the chart's own
//   colours, the HUD's skin's where it wears one)

const TAU = Math.PI * 2;
// The chart's ink: the dark it lies on (top, foot), its grid (line, major), the writing on the plane (text), the
// glow it runs out to (glow) and how much of the sky's haze shows through (haze). With no skin it's navigation's
// blue, as it always was; in a skin (navmap.css's --nm-chart-*), the HUD's own colours, so the chart reads as the
// same instrument as the cluster and the radar round it. The sun's warm rings are the sun's in every skin.
export const INK_DEFAULT = Object.freeze({ top: '4, 8, 23', foot: '1, 3, 10', line: '126, 196, 255', major: '168, 222, 255', text: '176, 220, 255', glow: '110, 160, 255', haze: 1 });
const WARM = '255, 214, 150';
let INK = INK_DEFAULT;
// a CSS colour as the canvas's "r, g, b": #rgb, #rrggbb, rgb(r g b) or rgb(r, g, b) (any alpha dropped); null for
// anything else, so a token not set (or set to something the canvas can't take) falls back to the default
export function tripletOf(value) {
  const v = String(value ?? '').trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((ch) => ch + ch).join('') : hex[1];
    return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
  }
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/][^)]*)?\)$/i.exec(v);
  if (rgb && rgb.slice(1, 4).every((n) => Number(n) <= 255)) return rgb.slice(1, 4).join(', ');
  return null;
}
// inkOf(read) → the chart's ink, read(name) giving each of navmap.css's custom properties (getComputedStyle's
// getPropertyValue); what's unset or unreadable keeps the default's
export function inkOf(read) {
  const get = (name) => (typeof read === 'function' ? read(name) : '');
  const out = { ...INK_DEFAULT };
  for (const key of ['top', 'foot', 'line', 'major', 'text', 'glow']) out[key] = tripletOf(get(`--nm-chart-${key}`)) ?? INK_DEFAULT[key];
  const haze = Number.parseFloat(get('--nm-chart-haze'));
  if (Number.isFinite(haze)) out.haze = Math.max(0, Math.min(1, haze));
  return Object.freeze(out);
}

// a small seeded generator (the same sky every time it's opened)
const seeded = (seed) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

// (every sheet is made by the stage's own document: `doc`, set as each painting begins)
let doc = null;
const sheet = (w, h) => {
  const c = doc.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

// ── the sky, made once ──
let sky = null;
function skyOf() {
  if (sky) return sky;
  const TILE = 512;
  const layer = (seed, count, bright, big) => {
    const c = sheet(TILE, TILE);
    const g = c.getContext('2d');
    const rand = seeded(seed);
    for (let i = 0; i < count; i++) {
      const x = rand() * TILE;
      const y = rand() * TILE;
      const b = bright * (0.35 + rand() * 0.65);
      const warm = rand();
      g.fillStyle = `rgba(${warm > 0.82 ? '255, 226, 190' : warm < 0.3 ? '178, 205, 255' : '226, 236, 255'}, ${b.toFixed(3)})`;
      const r = rand() < big ? 1.15 : 0.6;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      if (r > 1 && rand() < 0.35) {
        const halo = g.createRadialGradient(x, y, 0, x, y, 5);
        halo.addColorStop(0, `rgba(190, 215, 255, ${(b * 0.4).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(190, 215, 255, 0)');
        g.fillStyle = halo;
        g.fillRect(x - 5, y - 5, 10, 10);
      }
    }
    return c;
  };
  // the haze: a few soft clouds of colour, drawn big and blurred by their own gradients
  const haze = sheet(256, 256);
  const g = haze.getContext('2d');
  const rand = seeded(90210);
  const CLOUDS = ['24, 72, 150', '70, 40, 150', '14, 104, 122', '120, 44, 110', '30, 60, 140', '150, 84, 30'];
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const x = 20 + rand() * 216;
    const y = 20 + rand() * 216;
    const r = 50 + rand() * 80;
    const cloud = g.createRadialGradient(x, y, 0, x, y, r);
    const col = CLOUDS[i % CLOUDS.length];
    cloud.addColorStop(0, `rgba(${col}, ${(0.14 + rand() * 0.12).toFixed(3)})`);
    cloud.addColorStop(0.55, `rgba(${col}, 0.045)`);
    cloud.addColorStop(1, `rgba(${col}, 0)`);
    g.fillStyle = cloud;
    g.fillRect(0, 0, 256, 256);
  }
  sky = { tile: TILE, haze, layers: [{ c: layer(271828, 260, 0.5, 0.02), slide: 0.035 }, { c: layer(314159, 150, 0.72, 0.08), slide: 0.07 }, { c: layer(161803, 46, 0.95, 0.5), slide: 0.12 }] };
  return sky;
}

// ── the lights, one a colour and kind, kept ──
const sprites = new Map();
function sprite(kind, color) {
  const key = `${kind}|${color}`;
  const had = sprites.get(key);
  if (had) return had;
  const S = 128;
  const c = sheet(S, S);
  const g = c.getContext('2d');
  const m = S / 2;
  const glow = (r, stops) => {
    const grad = g.createRadialGradient(m, m, 0, m, m, r);
    for (const [at, col, a] of stops) grad.addColorStop(at, tint(col, a));
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  };
  if (kind === 'wash') {
    glow(m, [[0, color, 0.2], [0.5, color, 0.11], [0.85, color, 0.03], [1, color, 0]]);
  } else if (kind === 'halo') {
    glow(m, [[0, color, 0.7], [0.22, color, 0.3], [0.55, color, 0.08], [1, color, 0]]);
  } else if (kind === 'sun') {
    glow(m, [[0, '#ffffff', 1], [0.1, '#fff4d6', 1], [0.2, color, 0.75], [0.5, color, 0.16], [1, color, 0]]);
  } else if (kind === 'star') {
    glow(m, [[0, '#ffffff', 1], [0.07, '#ffffff', 0.95], [0.16, color, 0.6], [0.42, color, 0.13], [1, color, 0]]);
    // (four fine rays, as a lens gives a bright point)
    g.globalCompositeOperation = 'lighter';
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const ray = g.createLinearGradient(m - dx * m, m - dy * m, m + dx * m, m + dy * m);
      ray.addColorStop(0, tint(color, 0));
      ray.addColorStop(0.5, tint('#ffffff', 0.85));
      ray.addColorStop(1, tint(color, 0));
      g.fillStyle = ray;
      g.fillRect(dx ? 0 : m - 0.75, dy ? 0 : m - 0.75, dx ? S : 1.5, dy ? S : 1.5);
    }
  } else if (kind === 'cloud') {
    const rand = seeded(4099 + color.length * 131 + color.charCodeAt(1) * 7 + color.charCodeAt(3));
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const x = m + (rand() - 0.5) * m * 0.9;
      const y = m + (rand() - 0.5) * m * 0.7;
      const r = m * (0.3 + rand() * 0.32);
      const puff = g.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, tint(color, 0.3));
      puff.addColorStop(0.5, tint(color, 0.1));
      puff.addColorStop(1, tint(color, 0));
      g.fillStyle = puff;
      g.fillRect(0, 0, S, S);
    }
  }
  sprites.set(key, c);
  return c;
}

// '#rrggbb' or '#rgb' (or anything else, as it is) at an alpha
const hexes = new Map();
function rgbOf(color) {
  const had = hexes.get(color);
  if (had) return had;
  let out = '159, 216, 255';
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color ?? '');
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((ch) => ch + ch).join('') : m[1];
    out = `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
  }
  hexes.set(color, out);
  return out;
}
const tint = (color, a) => `rgba(${rgbOf(color)}, ${a})`;

const poly = (g, points, close = false) => {
  if (points.length < 2) return false;
  g.beginPath();
  g.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
  if (close) g.closePath();
  return true;
};

function paintSky(g, frame, view) {
  const { w, h } = frame;
  const { tile, haze, layers } = skyOf();
  const back = g.createLinearGradient(0, 0, 0, h);
  back.addColorStop(0, `rgb(${INK.top})`);
  back.addColorStop(1, `rgb(${INK.foot})`);
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  // (the haze, far bigger than the stage, sliding a little as the chart turns and tips; in a skin, only a little
  // of it, so its clouds' blues and violets don't fight the skin's own colour)
  const big = Math.max(w, h) * 1.7;
  g.globalCompositeOperation = 'lighter';
  g.imageSmoothingEnabled = true;
  g.globalAlpha = INK.haze;
  g.drawImage(haze, (w - big) / 2 - Math.sin(view.yaw) * w * 0.08, (h - big) / 2 + (view.pitch - 0.74) * h * 0.12, big, big);
  g.globalAlpha = 1;
  for (const { c, slide } of layers) {
    const ox = (((-view.yaw * slide * tile * 4) % tile) + tile) % tile;
    const oy = (((view.pitch * slide * tile * 2) % tile) + tile) % tile;
    for (let x = ox - tile; x < w; x += tile) for (let y = oy - tile; y < h; y += tile) g.drawImage(c, x, y);
  }
  g.globalCompositeOperation = 'source-over';
}

// The sky only moves when the chart turns or tips, and every name, pick, drag
// and zoom painted it again: a gradient, the haze drawn 1.7 times the stage's
// size and three layers of tiled stars, in a blend, forty-odd big images a
// painting. So it's kept on a sheet the stage's size, painted again only for
// a new turn, tilt, size or ink; a painting copies it in once. And only kept
// once the same sky is asked for twice: while the chart turns or tips, each
// painting a new sky, a sheet would be a sky painted and then copied, more
// than the sky painted straight on.
let kept = null; // { key, doc, c }
let asked = null; // (the last sky asked for, kept or not)
function skyLayer(W, H, dpr, frame, view) {
  const key = `${W}x${H}@${dpr}|${view.yaw}|${view.pitch}|${INK.top}|${INK.foot}|${INK.haze}`;
  if (kept?.key === key && kept.doc === doc) return kept.c;
  const again = asked === key;
  asked = key;
  if (!again) return null;
  const c = kept?.doc === doc && kept.c.width === W && kept.c.height === H ? kept.c : sheet(W, H);
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  paintSky(g, frame, view);
  kept = { key, doc, c };
  return c;
}

const meets = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function paintPlane(g, frame, view, grid, regions, { clear, horizon, north, sectorName, rings = [] }) {
  const { w, h } = frame;
  // the plane's own light: brightest under the focus, and a glow along the horizon it runs out to
  // (the horizon is above the stage unless the chart is tipped right over: its glow comes down from the top)
  const line = horizon === null ? -h : Math.max(-h * 0.22, horizon);
  // (a glow, not a wash: at the old strength it turned the whole chart one blue, and the places' own colours,
  // which are what the chart is for, read faint on it)
  const glow = g.createLinearGradient(0, line, 0, line + h * 0.8);
  glow.addColorStop(0, `rgba(${INK.glow}, 0.24)`);
  glow.addColorStop(0.2, `rgba(${INK.glow}, 0.09)`);
  glow.addColorStop(1, `rgba(${INK.glow}, 0)`);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = glow;
  g.fillRect(0, Math.max(0, line), w, h);
  g.save();
  g.translate(frame.cx, frame.cy);
  g.scale(1.5, Math.max(0.3, Math.cos(view.pitch)));
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, frame.r * 1.3);
  pool.addColorStop(0, `rgba(${INK.glow}, 0.1)`);
  pool.addColorStop(1, `rgba(${INK.glow}, 0)`);
  g.fillStyle = pool;
  g.beginPath();
  g.arc(0, 0, frame.r * 1.3, 0, TAU);
  g.fill();
  g.restore();
  g.globalCompositeOperation = 'source-over';
  if (horizon !== null && horizon > 0) {
    // (the horizon itself, in sight: a line of light where the plane ends and the sky begins)
    const edge = g.createLinearGradient(0, 0, w, 0);
    edge.addColorStop(0, `rgba(${INK.major}, 0)`);
    edge.addColorStop(0.5, `rgba(${INK.major}, 0.5)`);
    edge.addColorStop(1, `rgba(${INK.major}, 0)`);
    g.fillStyle = edge;
    g.fillRect(0, horizon - 0.5, w, 1);
  }

  // the focus's sector, lit
  const here = grid.cells.find((c) => c.here);
  if (here && poly(g, here.corners, true)) {
    g.fillStyle = `rgba(${INK.glow}, 0.06)`;
    g.fill();
  }

  // the grid: a few strokes, each for the lines about as bright as one another
  g.lineCap = 'round';
  // (a little brighter than they were, now the plane's glow no longer lights them from under)
  const INKS = [[INK.line, 0.08, 1], [INK.line, 0.18, 1], [INK.major, 0.34, 1]];
  for (let weight = 0; weight < 3; weight++) {
    const [ink, most, width] = INKS[weight];
    for (let b = 1; b <= 5; b++) {
      g.beginPath();
      let any = false;
      for (const l of grid.lines) {
        if (l.weight !== weight || Math.min(5, Math.ceil(l.alpha * 5)) !== b) continue;
        g.moveTo(l.x0, l.y0);
        g.lineTo(l.x1, l.y1);
        any = true;
      }
      if (!any) continue;
      g.strokeStyle = `rgba(${ink}, ${((b / 5) * most).toFixed(3)})`;
      g.lineWidth = width;
      g.stroke();
    }
  }
  if (here && poly(g, here.corners, true)) {
    g.strokeStyle = `rgba(${INK.major}, 0.62)`;
    g.lineWidth = 1.4;
    g.stroke();
  }

  // the sectors named in their corners: the focus's, and close in the ones round it
  g.font = `500 10.5px ${monoOf()}`;
  g.textBaseline = 'alphabetic';
  const written = []; // (what's written on the plane: the ship's rings keep their distances off it)
  for (const c of grid.cells) {
    const text = sectorName(c.at, c.here);
    const box = { x0: c.x + 3, y0: c.y - 16, x1: c.x + 9 + g.measureText(text).width, y1: c.y - 2 };
    if (clear.some((b) => meets(b, box))) continue;
    written.push(box);
    g.fillStyle = `rgba(${INK.text}, ${(c.here ? 0.95 : 0.3 + 0.3 * c.alpha).toFixed(3)})`;
    g.fillText(text, c.x + 6, c.y - 5);
  }

  // the rings round the home system, the belt and the Curve
  for (const r of regions) {
    if (r.id === 'wake') {
      // (the Maw's wake: its discs as one shape, each the same way round, so where they overlap it's no deeper: chart/wake.js)
      g.beginPath();
      for (const d of r.discs) {
        if (d.length < 3) continue;
        g.moveTo(d[0][0], d[0][1]);
        for (let i = 1; i < d.length; i++) g.lineTo(d[i][0], d[i][1]);
        g.closePath();
      }
      g.fillStyle = 'rgba(255, 140, 80, 0.075)';
      g.fill();
      continue;
    }
    if (r.id === 'cloud') {
      // (a volume of bodies, the belt's or the Kuiper belt's: its points, faint, so where many lie it reads thick)
      g.fillStyle = r.tone === 'kuiper' ? 'rgba(170, 190, 215, 0.38)' : 'rgba(205, 188, 160, 0.42)';
      for (const [x, y] of r.points) g.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      continue;
    }
    if (!poly(g, r.points, r.id !== 'orbit' && r.id !== 'heliopause')) continue;
    if (r.id === 'home') {
      g.fillStyle = 'rgba(255, 200, 120, 0.055)';
      g.fill();
      g.strokeStyle = `rgba(${WARM}, 0.5)`;
      g.lineWidth = 1;
      g.setLineDash([]);
    } else if (r.id === 'group') {
      // (a part of space that's one name: a faint ring as far as it reaches, what the name stands for)
      g.fillStyle = 'rgba(255, 200, 120, 0.035)';
      g.fill();
      g.strokeStyle = `rgba(${WARM}, 0.34)`;
      g.lineWidth = 1;
      g.setLineDash([2, 4]);
    } else if (r.id === 'orbit') {
      g.strokeStyle = `rgba(${INK.major}, 0.36)`;
      g.lineWidth = 1;
      g.setLineDash([]);
    } else if (r.id === 'heliopause') {
      g.strokeStyle = 'rgba(140, 200, 255, 0.22)';
      g.lineWidth = 1;
      g.setLineDash([6, 6]);
    } else if (r.id === 'belt') {
      g.strokeStyle = 'rgba(190, 176, 150, 0.26)';
      g.lineWidth = 5;
      g.setLineDash([1, 5]);
    } else {
      g.strokeStyle = `rgba(${INK.major}, 0.42)`;
      g.lineWidth = 1.25;
      g.setLineDash([3, 6]);
    }
    g.stroke();
  }
  g.setLineDash([]);

  // the ship's reach: a ring or two round it at round distances, each with its distance written on its near side
  g.font = `500 10.5px ${monoOf()}`;
  for (const r of rings) {
    if (!(r.alpha > 0.05) || !poly(g, r.points, true)) continue;
    g.strokeStyle = `rgba(${INK.text}, ${(0.26 * r.alpha).toFixed(3)})`;
    g.lineWidth = 1;
    g.setLineDash([2, 6]);
    g.stroke();
    g.setLineDash([]);
    if (!r.text) continue;
    const [x, y] = r.at;
    const wide = g.measureText(r.text).width;
    const box = { x0: x - wide / 2 - 4, y0: y - 8, x1: x + wide / 2 + 4, y1: y + 8 };
    if (box.x0 < frame.box.x0 || box.x1 > frame.box.x1 || box.y0 < frame.box.y0 || box.y1 > frame.box.y1 || clear.some((b) => meets(b, box)) || written.some((b) => meets(b, box))) continue;
    written.push(box);
    // (a gap in the ring for its words, then the words)
    g.fillStyle = `rgba(${INK.top}, 0.82)`;
    g.fillRect(box.x0, box.y0 + 1, box.x1 - box.x0, 14);
    g.fillStyle = `rgba(${INK.text}, ${(0.72 * r.alpha).toFixed(3)})`;
    g.textAlign = 'center';
    g.fillText(r.text, x, y + 4);
    g.textAlign = 'left';
  }

  // which way is north, in the clear part's corner: a dial, its four ticks and a needle that turn with the chart,
  // the north half lit (the HUD radar's own way of saying it)
  const cx = frame.box.x0 + 30;
  const cy = frame.box.y0 + 34;
  const R = 13;
  const [nx, ny] = north;
  const [px, py] = [-ny, nx];
  g.fillStyle = `rgba(${INK.top}, 0.72)`;
  g.beginPath();
  g.arc(cx, cy, R, 0, TAU);
  g.fill();
  g.strokeStyle = `rgba(${INK.major}, 0.45)`;
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  for (const [dx, dy] of [[nx, ny], [-nx, -ny], [px, py], [-px, -py]]) {
    g.moveTo(cx + dx * (R - 3.5), cy + dy * (R - 3.5));
    g.lineTo(cx + dx * R, cy + dy * R);
  }
  g.strokeStyle = `rgba(${INK.major}, 0.7)`;
  g.stroke();
  const needle = (sign, fill) => {
    g.beginPath();
    g.moveTo(cx + nx * sign * (R - 4), cy + ny * sign * (R - 4));
    g.lineTo(cx + px * 3.2, cy + py * 3.2);
    g.lineTo(cx - px * 3.2, cy - py * 3.2);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  needle(-1, `rgba(${INK.text}, 0.32)`);
  needle(1, `rgba(${INK.major}, 0.95)`);
  g.fillStyle = `rgba(${INK.text}, 0.9)`;
  g.font = `600 10px ${monoOf()}`;
  g.textAlign = 'center';
  g.fillText('N', cx + nx * (R + 9), cy + ny * (R + 9) + 3.5);
  g.textAlign = 'left';
}

let mono = null;
function monoOf() {
  if (mono) return mono;
  const set = doc.defaultView?.getComputedStyle?.(doc.documentElement).getPropertyValue('--font-mono').trim() ?? '';
  mono = set || 'ui-monospace, monospace';
  return mono;
}

// the stars strewn through space (stage.js's stageDust): points, the brightest with a little light round them
function paintDust(g, dust) {
  g.globalCompositeOperation = 'lighter';
  for (const d of dust) {
    g.fillStyle = `rgba(${d.warm ? '255, 226, 190' : '200, 222, 255'}, ${Math.min(1, d.alpha).toFixed(3)})`;
    if (d.r < 0.9) g.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
    else {
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, TAU);
      g.fill();
    }
  }
  g.globalCompositeOperation = 'source-over';
}

const KIND_R = { world: 9, moon: 6, wonder: 6, station: 7 };
// (a hand-made world's or station's own radius, of its reach: layout.js's REACH is about 1.9 of its size, its moons
// and rings out to there. Close in, it's drawn that big: bigger than the ship beside it, as it is)
const BODY = 0.52;
// (and bigger than life, as the ship is (helm.js's SHIP_AS, a little over twice a station's width): the board's
// pieces grow together, so the ship is never a giant among specks. A station by as much as the ship; a world and
// its moons by less, or a world would swallow the moons that go round it)
const GROW = { station: 2.2, world: 1.6, moon: 1.6 };
// bodyReach(mark, size) → how far a hand-made world, moon or station is drawn from its middle, in px, once the
// chart is close enough to show it at its own size (`size`: place.js's, its reach on the page); 0 for what's only
// ever a light. NavChart.jsx stands a name clear of it.
export const bodyReach = (mark, size) => (mark.generated || !KIND_R[mark.kind] || mark.kind === 'wonder' ? 0 : size * BODY * (GROW[mark.kind] ?? 1));
// (from far out a place is a far light, small on a great deal of space; close in, it has its size)
const FAR_SIZE = { universe: 0.62, neighbourhood: 0.8, system: 1 };
// the Expanse's major areas (chart/areaMarks.js), each a wash of its colour on the plane, as wide as it is
function paintAreas(g, view, placed, lightOf) {
  const flat = Math.max(0.3, Math.cos(view.pitch));
  g.globalCompositeOperation = 'lighter';
  for (const p of placed) {
    if (p.mark.kind !== 'area') continue;
    const r = Math.min(p.size * 1.25, 1400);
    if (!(r > 6)) continue;
    g.globalAlpha = 0.5 * lightOf(p);
    g.drawImage(sprite('wash', p.mark.color), p.x - r, p.y - r * flat, r * 2, r * 2 * flat);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
// Close in, a place is what it is, not a light of its kind: a world a lit globe with its own weather across it
// and its far limb in shadow, a station a wheel lying on the plane round the diamond that marked it, its lights
// in its colour. It comes in from CLOSE px across the half of it and is all there at twice that, so a cluster
// seen at a slant is never half lights and half things; smaller, it's the bead or the diamond it was, which is
// all a far light can say.
const CLOSE = 9;
export const closeness = (own) => Math.max(0, Math.min(1, (own - CLOSE) / CLOSE));
const hashOf = (id) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
};
// (a colour toward white, k over 0, or toward black, under it)
const shade = (color, k) => {
  const [r, g, b] = rgbOf(color).split(',').map(Number);
  const to = k > 0 ? 255 : 0;
  const a = Math.abs(k);
  return `rgb(${Math.round(r + (to - r) * a)}, ${Math.round(g + (to - g) * a)}, ${Math.round(b + (to - b) * a)})`;
};
function paintWorld(g, x, y, r, color, seed) {
  const alpha = g.globalAlpha;
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.clip();
  g.fillStyle = shade(color, -0.12);
  g.fillRect(x - r, y - r, r * 2, r * 2);
  // its weather or its lands: a few soft bands across it, each world its own (by its id)
  const n = 3 + (seed % 3);
  g.globalAlpha = alpha * 0.5;
  for (let i = 0; i < n; i++) {
    const t = ((seed >>> (i * 5)) & 31) / 31;
    g.fillStyle = shade(color, (i + seed) % 2 ? 0.3 : -0.42);
    g.beginPath();
    g.ellipse(x + (t - 0.5) * r * 0.5, y - r + (i + 0.5 + (t - 0.5) * 0.6) * ((r * 2) / n), r * (1.1 + t * 0.4), r * (0.09 + t * 0.12), (t - 0.5) * 0.25, 0, TAU);
    g.fill();
  }
  // lit from the upper left, as everything on the chart is: its day side bright, its far limb in shadow
  const lit = g.createRadialGradient(x - r * 0.45, y - r * 0.5, r * 0.1, x - r * 0.1, y - r * 0.1, r * 1.25);
  lit.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  lit.addColorStop(0.3, 'rgba(255, 255, 255, 0.04)');
  lit.addColorStop(0.6, 'rgba(0, 0, 0, 0.3)');
  lit.addColorStop(0.85, 'rgba(0, 0, 0, 0.72)');
  lit.addColorStop(1, 'rgba(0, 0, 0, 0.9)');
  g.globalAlpha = alpha;
  g.fillStyle = lit;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
  // its air: a thin line of its colour round it
  g.strokeStyle = tint(color, 0.7);
  g.lineWidth = Math.max(1, r * 0.06);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
  g.lineWidth = 1;
}
function paintStation(g, x, y, r, color, flat) {
  const ry = r * flat; // (the wheel lies on the plane, so it flattens as the plane does)
  const wide = Math.max(2, r * 0.2);
  // its spokes, its rim, the shadow inside the rim's near edge
  g.strokeStyle = 'rgba(214, 226, 245, 0.85)';
  g.lineWidth = Math.max(1, r * 0.08);
  g.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = (k * TAU) / 4 + 0.4;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * ry);
  }
  g.stroke();
  g.strokeStyle = '#dfe8f6';
  g.lineWidth = wide;
  g.beginPath();
  g.ellipse(x, y, r, ry, 0, 0, TAU);
  g.stroke();
  g.strokeStyle = 'rgba(8, 14, 30, 0.5)';
  g.lineWidth = Math.max(1, wide * 0.35);
  g.beginPath();
  g.ellipse(x, y, Math.max(1, r - wide * 0.45), Math.max(1, ry - wide * 0.45), 0, 0, Math.PI);
  g.stroke();
  // its lights round the rim, in its colour (its hub is its diamond, drawn after)
  g.fillStyle = color;
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    g.beginPath();
    g.arc(x + Math.cos(a) * r, y + Math.sin(a) * ry, Math.max(1.1, wide * 0.3), 0, TAU);
    g.fill();
  }
  g.lineWidth = 1;
}

function paintMarks(g, view, placed, dim, lightOf, level, minor, captions = null) {
  const flat = Math.max(0.3, Math.cos(view.pitch));
  const far = FAR_SIZE[level] ?? 1;
  // (a place whose name has thinned out is a small far light among the named ones: no stem, half the size)
  const small = (p) => (minor?.has(p.id) ? 0.5 : 1);
  // (a place's light gives out with the distance, as the plane's does; one filtered out goes faint)
  const shine = (p) => (dim?.has(p.id) ? 0.3 : 1) * lightOf(p);
  // the stems, and the foot each stands on (none for a place hidden under another's name or dot: lane 6b's)
  for (const p of placed) {
    if (p.under || Math.hypot(p.x - p.footX, p.y - p.footY) < 1.5 || minor?.has(p.id)) continue;
    const up = p.y < p.footY;
    const fade = shine(p);
    const stem = g.createLinearGradient(p.footX, p.footY, p.x, p.y);
    stem.addColorStop(0, tint(p.mark.color, 0.12 * fade));
    stem.addColorStop(1, tint(p.mark.color, 0.6 * fade));
    g.strokeStyle = stem;
    g.lineWidth = 1;
    g.setLineDash(up ? [] : [2, 3]);
    g.beginPath();
    g.moveTo(p.footX, p.footY);
    g.lineTo(p.x, p.y);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = tint(p.mark.color, 0.4 * fade);
    g.beginPath();
    g.ellipse(p.footX, p.footY, 3.4, 3.4 * flat, 0, 0, TAU);
    g.stroke();
  }
  // the places, the far ones first
  // (the near ones bigger, the far ones smaller, and all of them by how far out the chart is)
  const near = (p) => (1 + Math.max(-0.6, Math.min(0.7, p.depth * 0.34))) * far * small(p);
  for (const p of [...placed].sort((a, b) => a.depth - b.depth)) {
    const { mark, x, y } = p;
    const shape = mark.shape ?? 'dot';
    if (shape === 'pilot' || shape === 'fight' || shape === 'traffic' || shape === 'event' || shape === 'hunter') continue; // (the SVG's: they move)
    if (p.under) continue; // (hidden under another's name or dot, as its button is, till the list lights it)
    const k = near(p);
    g.globalAlpha = shine(p);
    if (shape === 'sun') {
      // (the home sun: its own size once the chart is close enough to show it, a warm light before)
      const r = Math.max(view.solar ? 38 : 26 * far, p.size * 3.2);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sprite('sun', '#ffb347'), x - r, y - r, r * 2, r * 2);
      g.globalCompositeOperation = 'source-over';
    } else if (shape === 'cloud') {
      const r = Math.max(20 * far, p.size * 1.25);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sprite('cloud', mark.color), x - r, y - r * 0.85, r * 2, r * 1.7);
      g.globalCompositeOperation = 'source-over';
    } else if (shape === 'hole') {
      const r = Math.max(9 * far, p.size);
      g.strokeStyle = 'rgba(255, 176, 112, 0.34)';
      g.setLineDash([2, 4]);
      g.beginPath();
      g.ellipse(x, y, r, r * flat, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      const d = Math.max(7, r * 0.5);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sprite('halo', '#ff9a4a'), x - d * 2.2, y - d * 2.2, d * 4.4, d * 4.4);
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#ffc48a';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(x, y, d, d * 0.36, -0.3, 0, TAU);
      g.stroke();
      g.fillStyle = '#000';
      g.beginPath();
      g.arc(x, y, d * 0.42, 0, TAU);
      g.fill();
      g.lineWidth = 1;
    } else if (shape === 'star') {
      // (a system: its reach round it once that's wider than its light)
      if (p.size > 13) {
        g.fillStyle = tint(mark.color, 0.05);
        g.strokeStyle = tint(mark.color, 0.3);
        g.beginPath();
        g.ellipse(x, y, p.size, p.size * flat, 0, 0, TAU);
        g.fill();
        g.stroke();
      }
      const r = (mark.generated ? 9 : 12) * k;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sprite('star', mark.color), x - r, y - r, r * 2, r * 2);
      g.globalCompositeOperation = 'source-over';
    } else if (shape === 'portal') {
      const r = Math.max(8, p.size) * k;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sprite('halo', mark.color), x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = tint(mark.color, 0.95);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.stroke();
      g.lineWidth = 1;
      g.strokeStyle = tint(mark.color, 0.6);
      g.beginPath();
      g.arc(x, y, r * 0.55, 0.4, 0.4 + Math.PI * 1.2);
      g.stroke();
    } else if (shape === 'torn') {
      // (a place the Maw has torn up, picked: a hollow ring where it was, no light: NavMap.jsx)
      g.strokeStyle = tint(mark.color, 0.7);
      g.setLineDash([3, 3]);
      g.beginPath();
      g.arc(x, y, 7 * k, 0, TAU);
      g.stroke();
      g.setLineDash([]);
    } else if (mark.kind === 'area' || mark.kind === 'wake') {
      continue; // (a major area of the Expanse: its wash on the plane and its name are the mark; the Maw's wake: its band and its name)
    } else if (mark.kind === 'region') {
      // (a part of space's name: a small tick where it stands, its words the mark; no words, no tick)
      // (nor under a caption: an open part of space is its places, its name over them)
      if (p.side === null || captions?.has(p.id)) continue;
      g.strokeStyle = `rgba(${WARM}, 0.75)`;
      g.beginPath();
      g.moveTo(x - 4, y);
      g.lineTo(x + 4, y);
      g.moveTo(x, y - 4);
      g.lineTo(x, y + 4);
      g.stroke();
    } else {
      const dot = (KIND_R[mark.kind] ?? (mark.generated ? 3.6 : 5)) * k;
      // (its own size once the chart is close enough to show it, a light of its kind before)
      const own = bodyReach(mark, p.size);
      const r = Math.max(dot, mark.kind === 'station' ? own / 1.2 : own);
      // (its glow keeps to a light's size: round a body drawn big it's a rim, not a fog over the chart)
      const glow = Math.min(r * 3.2, r + 28);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(sprite('halo', mark.color), x - glow, y - glow, glow * 2, glow * 2);
      g.globalCompositeOperation = 'source-over';
      // (how far its moons and rings reach, once that's well wider than its light)
      if (own > dot * 1.6 && p.size > r + 6) {
        g.strokeStyle = tint(mark.color, 0.22);
        g.setLineDash([2, 5]);
        g.beginPath();
        g.ellipse(x, y, p.size, p.size * flat, 0, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      }
      const near = closeness(own);
      const alpha = g.globalAlpha;
      if (mark.kind === 'station') {
        if (near > 0) {
          g.globalAlpha = alpha * near;
          paintStation(g, x, y, own, mark.color, flat);
          g.globalAlpha = alpha;
        }
        // a station: a diamond, lit from its upper left (the wheel's hub, once the wheel is drawn round it)
        const d = r * 1.2 * (1 - 0.66 * near);
        g.fillStyle = mark.color;
        g.beginPath();
        g.moveTo(x, y - d);
        g.lineTo(x + d, y);
        g.lineTo(x, y + d);
        g.lineTo(x - d, y);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        g.stroke();
      } else {
        // a world: a bead, lit from its upper left, a thin line of light round it
        const bead = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
        bead.addColorStop(0, '#ffffff');
        bead.addColorStop(0.3, mark.color);
        bead.addColorStop(1, tint(mark.color, 0.55));
        g.fillStyle = bead;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        g.lineWidth = 0.8;
        g.stroke();
        // (a scanned rich field, marks.js's `named` ore mark: a ring of its gold round it, so it reads among the stars)
        if (mark.named) {
          g.strokeStyle = mark.color;
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(x, y, r + 3, 0, TAU);
          g.stroke();
        }
        g.lineWidth = 1;
        if (near > 0) {
          g.globalAlpha = alpha * near;
          paintWorld(g, x, y, r, mark.color, hashOf(mark.id));
          g.globalAlpha = alpha;
        }
      }
    }
  }
  g.globalAlpha = 1;
}

function paintLens(g, frame) {
  const { w, h } = frame;
  // the corners fall off, and the top and the foot darken a little for what's over them
  const edge = g.createRadialGradient(frame.cx, frame.cy, Math.min(w, h) * 0.35, frame.cx, frame.cy, Math.hypot(w, h) * 0.72);
  edge.addColorStop(0, `rgba(${INK.foot}, 0)`);
  edge.addColorStop(1, `rgba(${INK.foot}, 0.78)`);
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
}

export function paintStage(canvas, { frame, view, grid, dust = [], level = 'system', minor = null, regions = [], rings = [], captions = null, placed = [], dim = null, clear = [], horizon = null, north = [0, -1], lightOf = () => 1, sectorName = String, ink = INK_DEFAULT }) {
  if (!canvas?.ownerDocument || !frame) return;
  doc = canvas.ownerDocument;
  INK = ink ?? INK_DEFAULT;
  const dpr = Math.min(2, doc.defaultView?.devicePixelRatio || 1);
  const W = Math.round(frame.w * dpr);
  const H = Math.round(frame.h * dpr);
  if (!W || !H) return;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  const back = skyLayer(W, H, dpr, frame, view);
  if (back) {
    // (the kept sky, copied in at the canvas's own pixels)
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(back, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  } else paintSky(g, frame, view);
  paintPlane(g, frame, view, grid, regions, { clear, horizon, north, sectorName, rings });
  paintAreas(g, view, placed, lightOf);
  paintDust(g, dust);
  paintMarks(g, view, placed, dim, lightOf, level, minor, captions);
  paintLens(g, frame);
}
