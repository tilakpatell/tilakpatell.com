// The calm screen's parts, drawn by their own code for the runner (index.html says how to open it): every part alone,
// and the frames' own screens rebuilt from the parts (calm at rest, a prompt, the worst case, a refused act, a door
// on foot, a talk, the wheel held, a lesson), by skin and hand. What is not this piece's (the sight, what the nose is
// on, the plot's ghost: the combat UI's; the way out and the site's switch: the menu's) is stood in by a few marks in
// the same line, so the count is the screen's. Writes window.__calm: what was drawn, and the count of §3.11 read off
// the page (the ink's cover, words, caps, sizes, colours, panels, and by touch the controls and the least hit).
import { createRoot } from 'react-dom/client';
import { Calm, Mark, News, Prompt, Talk, Teach, Voice, Wheel, Word, placeOf, promptOf, queue, step, styleOf, tell, trackerNews } from '../../../src/runtime/hud/calm/index.js';
import { Cap, capOf, sheetLook } from '../../../src/runtime/hud/menu/index.js';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'parts';
const hand = q.get('hand') ?? 'keys';
const skin = q.get('skin') || null;
const [W, H] = (q.get('size') ?? '1920x1080').split('x').map(Number);
const touch = hand === 'touch';
const FOOT = ['door', 'talk', 'wheel'];
const stage = document.getElementById('stage');
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;
stage.dataset.scene = FOOT.includes(view) ? 'foot' : 'space';
const plate = window.__plateData ?? q.get('plate');
if (plate) stage.style.backgroundImage = `url(${plate})`;
document.getElementById('note').textContent = `the calm screen's parts · ${view} · ${skin ?? 'house'} · ${hand} · ${W}×${H} · ${plate ? 'over a plate' : 'a plate stood in'}, layout only`;

// a key's legend for the hand (the frames' table, until the parts read the hands' table)
const PAD = {
  letters: { confirm: 'A', other: 'Y', back: 'B', also: 'X' },
  shapes: { confirm: 'cross', other: 'triangle', back: 'circle', also: 'square' },
  diamond: { confirm: 's', other: 'n', back: 'e', also: 'w' },
};
const PAIR = { J: 'confirm', E: 'confirm', R: 'other', Esc: 'back', F: 'also' };
const legend = (key) => (hand === 'keys' ? key : (PAD[hand]?.[PAIR[key] ?? 'confirm'] ?? null));
const look = sheetLook({ skin, hand });
const { cut } = look;
const prompt = (key, verb, thing, extra = {}, second = null) =>
  promptOf({ act: { legend: legend(key), verb, thing, ...extra }, second: second && { legend: legend(second[0]), verb: second[1] }, hand });
const news = (items) => step(items.reduce((qq, it, i) => tell(qq, it, i), queue()), items.length);

// ── stand-ins for what is not this piece's: marks in the sight's line, words with the shadow ──
const u = (n) => `calc(var(--hm-u) * ${n})`;
const At = ({ x, y, children, style }) => <div style={{ position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, translate: '-50% -50%', ...style }}>{children}</div>;
const Ring = ({ r, size, children }) => (
  <svg className="hc-mark" viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} style={{ width: u(size), height: u(size), display: 'block' }} aria-hidden="true">
    {children ?? (
      <>
        <circle className="hc-k" r={r} />
        <circle className="hc-l" r={r} />
      </>
    )}
  </svg>
);
const sightD = 'M-13 -4A13.6 13.6 0 0 1 -4 -13M4 -13A13.6 13.6 0 0 1 13 -4M13 4A13.6 13.6 0 0 1 4 13M-4 13A13.6 13.6 0 0 1 -13 4';
const Sight = () => (
  <At x={0.5} y={0.5}>
    <Ring size={40}>
      <path className="hc-k" d={sightD} />
      <path className="hc-l" d={sightD} />
      <circle className="hc-dot" r="1" />
    </Ring>
  </At>
);
const Nose = ({ x, y, name, figure }) => (
  <At x={x} y={y}>
    <span style={{ position: 'absolute', left: '50%', bottom: u(14), translate: '-50% 0', display: 'flex', gap: u(6) }}>
      <Word role="name">{name}</Word>
      <Word>{figure}</Word>
    </span>
    <Ring size={16}>
      <path className="hc-k" d="M0 -5L5 0L0 5L-5 0Z" />
      <path className="hc-l" d="M0 -5L5 0L0 5L-5 0Z" />
    </Ring>
  </At>
);
const Ghost = () => (
  <At x={touch ? 0.16 : 0.5 - (0.53 * H) / W} y={touch ? 0.5 : 0.86}>
    <Ring r={44} size={100} />
  </At>
);
const Stick = () => (touch ? <At x={0.16} y={0.74}><Ring r={56} size={120} /></At> : null);
// the way out (top right): the site's switch, one word with the tab's hairline; the pause mark, its cap beside it
// while it is taught (A25: not while a lesson stands)
const Out = ({ taught = true }) => (
  <div style={{ ...styleOf(placeOf('out')), display: 'flex', alignItems: 'center', gap: u(16) }}>
    <button type="button" style={{ display: 'grid', placeContent: 'center', justifyItems: 'center', gap: u(2), minWidth: u(44), height: u(44) }}>
      <Word>Classic site</Word>
      <svg className="hc-mark" viewBox="0 0 60 2" style={{ width: u(60), height: u(2) }} aria-hidden="true"><path className="hc-l" d="M0 1H60" /></svg>
    </button>
    {taught && !touch && <Cap cap={capOf(hand === 'keys' ? 'Esc' : 'Start', hand)} cut={cut} />}
    <button type="button" aria-label="Pause" style={{ display: 'grid', placeItems: 'center', width: u(44), height: u(44) }}>
      <Ring size={20}>
        <path className="hc-k" d="M-3 -6v12M3 -6v12" />
        <path className="hc-l" d="M-3 -6v12M3 -6v12" />
      </Ring>
    </button>
  </div>
);
const Space = ({ taught = true, children }) => (
  <Calm look={look}>
    <Sight />
    <Nose x={0.56} y={0.42} name="Tau Ceti" figure="5.6k" />
    <Ghost />
    <Stick />
    <Out taught={taught} />
    {children}
  </Calm>
);
const Foot = ({ children }) => (
  <Calm look={look}>
    <Stick />
    <Out />
    {children}
  </Calm>
);

// ── the frames' words ──
const ARRIVED = { kind: 'arrived', words: 'Tau Ceti', second: 'A star like the Sun, 3.65 parsecs from home' };
const VOICE = { who: 'Earth control', words: 'You’re clear of the stations. The lanes are yours.', face: null };
const GESTURES = ['Wave', 'Bow', 'Point', 'Cheer', 'Clap', 'Shrug', 'Sit', 'Dance'].map((word) => ({ word }));
const TALK = { who: 'The keeper', words: 'Mind the step. The boats leave once the lanterns are lit.', answers: ['Where do the boats go?', 'I’ll walk up, thanks.', 'Who are you?'] };
const DOOR = [0.43 * W, 0.34 * H, 0.57 * W, 0.74 * H];

const SCREENS = {
  rest: () => <Space />,
  prompt: () => (
    <Space>
      <Prompt prompt={prompt('J', 'Jump', 'Tau Ceti', {}, ['R', 'Scan'])} cut={cut} />
    </Space>
  ),
  worst: () => (
    <Space>
      <Voice {...VOICE} />
      <News queue={news([ARRIVED])} hand={hand} cut={cut} />
      <Prompt prompt={prompt('J', 'Jump', 'Tau Ceti', { hold: 0.35 }, ['R', 'Scan'])} cut={cut} />
    </Space>
  ),
  refused: () => (
    <Space>
      <Prompt prompt={prompt('E', 'Dock', 'Home', { why: 'too large for this bay' })} cut={cut} />
    </Space>
  ),
  door: () => (
    <Foot>
      <Mark box={DOOR} />
      <News queue={news([trackerNews('Find the boathouse')])} hand={hand} cut={cut} />
      <Prompt prompt={prompt('E', 'Open', 'The boathouse door')} cut={cut} />
    </Foot>
  ),
  talk: () => (
    <Foot>
      <Talk {...TALK} hand={hand} confirm={legend('E')} focus={0} cut={cut} />
    </Foot>
  ),
  wheel: () => (
    <Foot>
      <Wheel items={GESTURES} lean={{ x: 0.9, y: 0 }} />
    </Foot>
  ),
  lesson: () => (
    <Space taught={false}>
      <Teach lesson={{ id: 'throttle', caps: hand === 'keys' ? ['W', 'S'] : ['RT', 'LT'], verb: 'Throttle', thing: 'up and down' }} uses={1} hand={hand} cut={cut} />
    </Space>
  ),
};

// every part alone, on a board: no part inside another's frame
const Label = ({ children }) => <div style={{ font: '500 11px/1.2 ui-monospace, monospace', color: 'rgb(255 255 255 / 0.62)', margin: `${u(4)} 0` }}>{children}</div>;
const Cell = ({ label, h = 120, children }) => (
  <div style={{ position: 'relative', height: u(h) }}>
    <Label>{label}</Label>
    <div style={{ position: 'absolute', inset: `${u(20)} 0 0 0` }}>{children}</div>
  </div>
);
const Parts = () => (
  <Calm look={look}>
    <div style={{ position: 'absolute', inset: `${u(32)} ${u(48)}`, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: `${u(8)} ${u(48)}`, alignContent: 'start' }}>
      {[
        ['The prompt, a second act beside it', () => <Prompt prompt={prompt('J', 'Jump', 'Tau Ceti', {}, ['R', 'Scan'])} cut={cut} />],
        ['Refused: the cap an outline, the why at the ink', () => <Prompt prompt={prompt('E', 'Dock', 'Home', { why: 'too large for this bay' })} cut={cut} />],
        ['Held: the cap’s own outline closing (A28)', () => <Prompt prompt={prompt('F', 'Leave', 'the ship', { hold: 0.6 })} cut={cut} />],
        ['A lesson: two caps, how far it is learnt', () => <Teach lesson={{ id: 't', caps: hand === 'keys' ? ['W', 'S'] : ['RT', 'LT'], verb: 'Throttle' }} uses={2} hand={hand} cut={cut} />],
        ['The line of news, its second line', () => <News queue={news([ARRIVED])} hand={hand} cut={cut} />],
        ['News to act on: one cap, one verb; three more told', () => <News queue={news([{ kind: 'changed', words: 'A new order at Home', act: { cap: legend('R'), verb: 'Look' } }, ...[1, 2, 3, 4, 5].map((i) => ({ kind: 'site', words: `Note ${i}` }))])} hand={hand} cut={cut} />],
      ].map(([label, part]) => (
        <Cell key={label} label={label} h={touch ? 200 : 110}>
          <div style={{ position: 'absolute', inset: 0 }} className="calm-cell">
            {part()}
          </div>
        </Cell>
      ))}
      <Cell label="The voice: the name in the accent, a face when calm" h={110}>
        <div className="calm-cell" style={{ position: 'absolute', inset: 0 }}>
          <Voice {...VOICE} />
        </div>
      </Cell>
      <Cell label="The mark: the pick’s corners at the thing’s size" h={110}>
        <div className="calm-cell" style={{ position: 'absolute', inset: 0 }}>
          <Mark box={[40, 10, 200, 90]} />
        </div>
      </Cell>
      <Cell label="A talk: who speaks, the line, the answers above" h={260}>
        <div className="calm-cell" style={{ position: 'absolute', inset: 0 }}>
          <Talk {...TALK} hand={hand} confirm={legend('E')} focus={1} cut={cut} />
        </div>
      </Cell>
      <Cell label="The wheel held, leaned to the right" h={380}>
        <div className="calm-cell" style={{ position: 'absolute', inset: 0 }}>
          <Wheel items={GESTURES} lean={{ x: 0.9, y: 0 }} />
        </div>
      </Cell>
    </div>
  </Calm>
);

// the count of §3.11, read off the page as drawn
const countOf = () => {
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    for (let p = el; p && p !== document.body; p = p.parentElement) if (Number(getComputedStyle(p).opacity) === 0) return false;
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden';
  };
  const all = [...document.querySelectorAll('#root *')];
  const texts = all.filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && seen(el));
  const words = texts.filter((el) => !el.closest('.hm-cap, svg'));
  // a word a visitor reads; a figure is counted apart (A2)
  const tokens = words.flatMap((el) => el.textContent.trim().split(/\s+/)).filter((t) => t !== '·');
  const figures = tokens.filter((t) => /\d/.test(t));
  const sizes = new Set(words.map((el) => getComputedStyle(el).fontSize));
  const ROLE = { 'rgb(255, 70, 50)': 'warn', 'rgb(255, 179, 71)': 'warn', 'rgb(109, 255, 154)': 'friend' };
  const roleOf = (c) => (/^rgba?\(255, 255, 255/.test(c) ? 'ink' : (ROLE[c] ?? 'accent'));
  const colours = new Set(words.map((el) => roleOf(getComputedStyle(el).color)));
  // a panel: anything painted behind (a background or a border) that is not a cap, a face or a mark
  const panels = all.filter((el) => {
    if (el.closest('svg') || el.matches('.hc-face') || !seen(el)) return false;
    const s = getComputedStyle(el);
    const bg = s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent';
    return bg || parseFloat(s.borderTopWidth) > 0 || parseFloat(s.borderLeftWidth) > 0;
  });
  // the ink's cover: cells of 8 px touched by a word's box, a cap or a face, or by a mark's line where it runs
  const C = 8;
  const cells = new Set();
  const mark = (x, y) => x >= 0 && y >= 0 && x < W && y < H && cells.add(`${Math.floor(x / C)},${Math.floor(y / C)}`);
  const box = (r) => {
    for (let x = r.left; x < r.right; x += C / 2) for (let y = r.top; y < r.bottom; y += C / 2) mark(x, y);
  };
  for (const el of words) for (const r of el.getClientRects()) box(r);
  for (const el of document.querySelectorAll('#root .hm-cap, #root .hc-face')) if (seen(el)) box(el.getBoundingClientRect());
  for (const g of document.querySelectorAll('#root svg.hc-mark :is(path, circle)')) {
    if (!seen(g.closest('svg'))) continue;
    const m = g.getScreenCTM();
    const n = g.getTotalLength();
    for (let d = 0; d <= n; d += 2) {
      const p = g.getPointAtLength(d);
      mark(m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f);
    }
  }
  const controls = all.filter((el) => el.matches('button') && seen(el));
  const hits = controls.map((c) => c.getBoundingClientRect()).map((r) => Math.min(r.width, r.height));
  return {
    cover: Number(((cells.size * C * C) / (W * H)).toFixed(4)),
    words: tokens.length - figures.length,
    figures: figures.length,
    caps: [...document.querySelectorAll('#root .hm-cap')].filter(seen).length,
    sizes: sizes.size,
    colours: colours.size,
    panels: panels.length,
    controls: controls.length,
    leastHit: hits.length ? Math.round(Math.min(...hits)) : null,
  };
};

const Page = SCREENS[view] ?? Parts;
createRoot(document.getElementById('root')).render(<Page />);
(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await document.fonts.ready;
  await new Promise((r) => setTimeout(r, 200)); // (the prompt's 150 ms in)
  window.__calm = { view, hand, skin, size: `${W}x${H}`, cut, scale: look.scale, count: countOf() };
  document.body.dataset.ready = '';
})();
