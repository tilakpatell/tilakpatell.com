// Seamless, painted 12 m ground tiles for the planetary settlements. The large
// colour patches read at walking distance, with finer marks visible underfoot.
import { seeded } from '../../../../lib/seeded';

const SURFACES = {
  squanch: ['#a64d58', '#82424d', '#c76b67', 'grass'],
  birdworld: ['#ada85e', '#817f4d', '#d0c589', 'grass'],
  purge: ['#79704c', '#595844', '#ad9566', 'field'],
  cronenberg: ['#8a765f', '#695e53', '#b59a75', 'dust'],
  resort: ['#78a17c', '#587f71', '#b6bf88', 'grass'],
  gearworld: ['#ac8966', '#7d6655', '#d3ac7b', 'dust'],
  pluto: ['#9cb2c5', '#74889f', '#cce0e2', 'ice'],
  snakeplanet: ['#977678', '#705c68', '#c29485', 'dust'],
  nuptia: ['#988aaa', '#766f90', '#c2a9c2', 'grass'],
};

// Stamps are repeated over the tile edge exactly where the repeat needs them.
function stamp(g, x, y, width, radius, draw) {
  const xs = [x], ys = [y];
  if (x < radius) xs.push(x + width);
  if (x > width - radius) xs.push(x - width);
  if (y < radius) ys.push(y + width);
  if (y > width - radius) ys.push(y - width);
  for (const u of xs) for (const v of ys) draw(g, u, v);
}

export function surfacePaint(id) {
  const [base, shadow, light, kind] = SURFACES[id];
  return (g, size) => {
    const random = seeded(123 + id.charCodeAt(0));
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 98; i++) {
      const x = random() * size, y = random() * size;
      const w = 3 + 22 * random(), h = 2 + 7 * random();
      g.fillStyle = i % 3 ? shadow : light;
      g.globalAlpha = 0.07 + random() * 0.08;
      stamp(g, x, y, size, w + 2, (ctx, u, v) => {
        ctx.beginPath();
        ctx.ellipse(u, v, w, h, -0.3, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    g.lineCap = 'round';
    for (let i = 0; i < 310; i++) {
      const x = random() * size, y = random() * size, length = 1.6 + random() * 4;
      g.globalAlpha = 0.15 + random() * 0.24;
      g.strokeStyle = i % 3 ? light : shadow;
      g.lineWidth = 0.6 + random() * 0.65;
      stamp(g, x, y, size, 9, (ctx, u, v) => {
        ctx.beginPath();
        ctx.moveTo(u, v);
        if (kind === 'grass') {
          ctx.lineTo(u + length * 0.3, v - length * 0.4);
          ctx.lineTo(u + length, v - length * 0.66);
        } else if (kind === 'ice') {
          ctx.lineTo(u + length * 0.5, v - length * 0.25);
          ctx.lineTo(u + length, v - length * 0.17);
        } else {
          ctx.lineTo(u + length, v + length * 0.16);
        }
        ctx.stroke();
      });
    }
    if (kind === 'field') {
      g.strokeStyle = shadow;
      g.globalAlpha = 0.12;
      g.lineWidth = 1.4;
      for (let i = -size; i < size * 2; i += 16) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i - size, size); g.stroke();
      }
    }
    g.globalAlpha = 1;
  };
}
