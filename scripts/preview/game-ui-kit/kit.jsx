// The sheet's kit, drawn by its own code for the runner (index.html says how to open it): every part alone, a sheet at
// a side, a dialog, and two covers built from the parts with the frames' own words (Settings with a row in focus; the
// Ship tab's rows without her picture), by skin and hand. Nothing here draws a part of its own: the caps a hand is
// shown stand in for the hands' table, which is the menu's piece to read. Writes window.__kit: what was drawn, and the
// count of §3.11 read off the page (panels, sizes, colours, tabs, the legend's acts, controls by touch, the least hit).
import { createRoot } from 'react-dom/client';
import { Act, Back, Bar, Cap, Choice, Cover, Dialog, Legend, List, Rail, Row, Rule, Sheet, Slider, Switch, Tabs, EDGES, capOf, legendFor, sheetLook, sheetWidth } from '../../../src/runtime/hud/menu/index.js';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'parts';
const hand = q.get('hand') ?? 'keys';
const skin = q.get('skin') || null;
const [W, H] = (q.get('size') ?? '1920x1080').split('x').map(Number);
const touch = hand === 'touch';
const upright = touch && W < H;
const stage = document.getElementById('stage');
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;
document.getElementById('note').textContent = `the sheet's kit · ${view} · ${skin ?? 'house'} · ${hand} · ${W}×${H} · software GL, layout only`;

// a verb's legend for the hand (the frames' table, frames.mjs's capFor, until the menu reads the hands' table)
const PAD = {
  keys: { back: 'Esc', confirm: 'Enter', other: 'R', last: 'Q', next: 'T' },
  letters: { back: 'B', confirm: 'A', other: 'Y', last: 'LB', next: 'RB' },
  shapes: { back: 'circle', confirm: 'cross', other: 'triangle', last: 'L1', next: 'R1' },
  diamond: { back: 'e', confirm: 's', other: 'n', last: 'L', next: 'R' },
};
const cap = (verb) => capOf(PAD[hand]?.[verb] ?? null, hand);
const look = sheetLook({ skin, hand });
const { edge, cut } = look;
const act = (verb, words) => ({ verb, words, cap: cap(verb) });

const TABS = ['Ship', 'Cargo', 'Map', 'Online', 'Settings', 'Help', 'Site'];
const SECTIONS = ['General', 'Graphics', 'The picture', 'Sound', 'Controls', 'Accessibility', 'Data', 'This device'];
const tabs = (open) => {
  // upright by touch the tabs scroll sideways, the open one kept in view, the rule fading at the edge with more (A16)
  const shift = upright ? Math.max(0, TABS.indexOf(open) - 2) * 92 : 0;
  return <Tabs tabs={TABS} open={open} last={cap('last')} next={cap('next')} cut={cut} edge={edge} width={1120} shift={shift} more={upright ? { after: true } : null} />;
};

const graphics = (focus) => [
  <Choice key="q" name="Quality" values={['Auto · High', 'Low', 'Medium', 'High', 'Ultra']} at={0} edge={edge} focus={focus === 0} />,
  <Choice key="3d" name="3D" values={['Auto', 'On', 'Off']} at={0} edge={edge} focus={focus === 1} />,
  <Switch key="b" name="Bloom" on edge={edge} focus={focus === 2} />,
  <Slider key="r" name="Render resolution" note="Sharper costs frames: 1× draws a pixel for each of the screen’s." value={0.35} figure="1×" edge={edge} focus={focus === 3} />,
  <Act key="p" name="Put this section back" edge={edge} focus={focus === 4} />,
];

const Settings = () => {
  const legend = legendFor({ acts: [act('confirm', 'Change'), act('back', 'Back'), act('other', 'As it came')], hand, live: true });
  if (upright)
    return (
      <Cover title="Graphics" look={look} live legend={legend} touch={touch} tabs={tabs('Settings')}>
        <div className="hm-list">{graphics(touch ? null : 3)}</div>
      </Cover>
    );
  return (
    <Cover title="Tau Ceti" note="Flying alone · online off" look={look} live legend={legend} touch={touch} tabs={tabs('Settings')}>
      <div className="hm-split">
        <Rail sections={SECTIONS} open="Graphics" edge={edge} />
        <div className="hm-list">
          <span className="hm-section">Graphics</span>
          {graphics(touch ? null : 3)}
        </div>
      </div>
    </Cover>
  );
};

const SHIP = [
  ['Crew', 'You, flying alone'],
  ['Arms', 'Blaster, secondary and heavy ordnance'],
  ['Systems', 'Hull, shields, engines and the drive'],
  ['Powers', 'Your crew’s power, and the big one'],
  ['Skills', 'What your kills have taught'],
  ['Paint', 'Stock paint'],
  ['Shipyard', 'Every ship you can fly'],
];
const Ship = () => (
  <Cover title="Tau Ceti" note="Flying alone · online off" held={window.__heldData ?? null} look={look} legend={legendFor({ acts: [act('confirm', 'Open'), act('back', 'Back')], hand })} touch={touch} tabs={tabs('Ship')}>
    <div className="hm-split" data-one={upright || undefined} style={upright ? undefined : { gridTemplateColumns: '1fr calc(var(--hm-u) * 520)' }}>
      {!upright && <div />}
      <div className="hm-list">
        {SHIP.map(([n, note], i) => (
          <Row key={n} name={n} note={note} opens edge={edge} focus={!touch && i === 1} />
        ))}
      </div>
    </div>
  </Cover>
);

const TODO = [
  ['Wait for nightfall', 'In hand · the lamps are lit at dusk', false],
  ['Find the way under the old tree', null, false],
  ['Take a turn at the helm', null, false],
  ['The arrival', null, true],
];
const ToDo = ({ width = 440 }) => (
  <Sheet title="Things to do" width={width} look={look} touch={touch} legend={legendFor({ acts: [act('back', 'Back'), act('confirm', 'Track')], hand, live: true })}>
    {TODO.map(([n, note, done], i) => (
      <Row key={n} name={n} note={note} done={done} end={done ? 'Done' : null} edge={edge} focus={!touch && i === 0} />
    ))}
  </Sheet>
);

const Ask = () => (
  <Dialog
    title="Start over?"
    line="Your ship, its cargo and where you are go back to the start."
    held={window.__heldData ?? null}
    look={look}
    focus={touch ? null : Number(q.get('at') ?? 0)}
    confirm={cap('confirm')}
    answers={[
      { words: 'Keep playing', cap: cap('back') },
      { words: 'Start over', warn: true, hold: Number(q.get('hold') ?? 0) },
    ]}
  />
);

// every part alone, on a board: no part inside another's frame
const Label = ({ children }) => <div style={{ fontSize: 'var(--hm-fs-note)', color: 'var(--hm-quiet)', margin: 'calc(var(--hm-u) * 16) 0 calc(var(--hm-u) * 4)' }}>{children}</div>;
const Parts = () => {
  const hands = ['keys', 'letters', 'shapes', 'diamond'];
  return (
    <div className="hm-root" style={{ ...look.vars, position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'calc(var(--hm-u) * 560) calc(var(--hm-u) * 560)', gap: 'calc(var(--hm-u) * 64)', padding: 'calc(var(--hm-u) * 40) calc(var(--hm-u) * 64)', alignContent: 'start' }}>
      <div>
        <Label>The cap, by hand (keys, letters, shapes, places on a diamond), and a refused act’s</Label>
        {hands.map((h) => (
          <div key={h} style={{ display: 'flex', gap: 'calc(var(--hm-u) * 8)', alignItems: 'center', minHeight: 'calc(var(--hm-u) * 28)' }}>
            {['back', 'confirm', 'other', 'last', 'next'].map((v) => (
              <Cap key={v} cap={capOf(PAD[h][v], h)} cut={cut} />
            ))}
            <Cap cap={capOf(PAD[h].other, h)} cut={cut} outline />
          </div>
        ))}
        <Label>The hold, on the cap’s own outline: at rest, half held, closed; a wide cap and a round one</Label>
        <div style={{ display: 'flex', gap: 'calc(var(--hm-u) * 16)', alignItems: 'center', minHeight: 'calc(var(--hm-u) * 28)' }}>
          {[0, 0.5, 1].map((s) => (
            <Cap key={s} cap={cap('confirm') ?? capOf('Enter', 'keys')} cut={cut} hold={s} />
          ))}
          <Cap cap={capOf('Enter', 'keys')} cut={cut} hold={0.5} />
          <Cap cap={capOf('cross', 'shapes')} cut="round" hold={0.5} />
        </div>
        <Label>The five edges: the top rule, and the bar of the row in focus</Label>
        {EDGES.map((e) => (
          <div key={e} style={{ display: 'grid', gridTemplateColumns: 'calc(var(--hm-u) * 88) 1fr', alignItems: 'center', gap: 'calc(var(--hm-u) * 16)' }}>
            <div style={{ position: 'relative', height: 'calc(var(--hm-u) * 44)' }}>
              <Bar edge={e} />
              <span className="hm-note" style={{ position: 'absolute', left: 'calc(var(--hm-u) * 16)', top: 'calc(var(--hm-u) * 12)' }}>
                {e}
              </span>
            </div>
            <Rule edge={e} width={440} />
          </div>
        ))}
        <Label>The legend: keys while the world goes on</Label>
        <Legend legend={legendFor({ acts: [act('confirm', 'Select'), act('back', 'Back'), act('other', 'As it came')], hand, live: true })} cut={cut} />
        {touch && <Back />}
      </div>
      <div>
        <Label>The tabs</Label>
        <Tabs tabs={['Ship', 'Cargo', 'Map', 'Settings']} open="Settings" last={cap('last')} next={cap('next')} cut={cut} edge={edge} width={560} />
        <Label>The rows: at rest, in focus, refused in focus, done, opening</Label>
        <div className="hm-list">
          <Row name="Subtitles" end="On" edge={edge} />
          <Row name="Controls" note="Keys, a controller and touch" edge={edge} focus={!touch} opens />
          <Row name="Jump" refused="The drive is still cold" end="2 s" edge={edge} focus />
          <Row name="The arrival" end="Done" done edge={edge} />
        </div>
        <Label>The four fields</Label>
        <div className="hm-list">{graphics(null).slice(0, 4)}</div>
        <div className="hm-list">
          <Act name="Go" primary cap={cap('confirm')} cut={cut} edge={edge} />
          <Act name="Reset every setting" warn hold={0.5} cap={cap('confirm')} cut={cut} edge={edge} focus={!touch} />
        </div>
        <Label>A list of sixty, its window of six from the tenth</Label>
        <List count={60} first={10} size={6} row={(i) => <Row key={i} name={`Place ${i + 1}`} end={`${(3.2 + i * 0.7).toFixed(1)} pc`} edge={edge} />} />
      </div>
    </div>
  );
};

const VIEWS = {
  parts: Parts,
  settings: Settings,
  ship: Ship,
  sheet: () => <ToDo width={Math.min(440, sheetWidth(W, look.scale))} />,
  dialog: Ask,
};

// the count of §3.11, read off the page as drawn
const countOf = () => {
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0;
  };
  const words = [...document.querySelectorAll('#root *')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && seen(el));
  const sizes = new Set(words.filter((el) => !el.closest('.hm-cap')).map((el) => getComputedStyle(el).fontSize));
  // (a colour's role: white at any ink is the ink; the warning's lesser is the warning's; the rest are the accent or the friend)
  const ROLE = { 'rgb(255, 70, 50)': 'warn', 'rgb(255, 179, 71)': 'warn', 'rgb(109, 255, 154)': 'friend' };
  const roleOf = (c) => (/^rgba?\(255, 255, 255/.test(c) ? 'ink' : (ROLE[c] ?? 'accent'));
  const colours = new Set(words.map((el) => roleOf(getComputedStyle(el).color)));
  const controls = [...document.querySelectorAll('#root button, #root [role="button"], #root [role="slider"], #root [role="tab"]')].filter(seen);
  const sheet = document.querySelector('.hm-sheet');
  // (a control on the picture: neither in a sheet, a dialog nor a cover)
  const outside = controls.filter((c) => !c.closest('.hm-sheet, .hm-dialog, .hm-cover'));
  const hits = controls.map((c) => c.getBoundingClientRect()).map((r) => Math.min(r.width, r.height));
  return {
    panels: document.querySelectorAll('.hm-sheet, .hm-dialog').length,
    sizes: sizes.size,
    colours: colours.size,
    tabs: document.querySelectorAll('[role="tab"]').length,
    legend: document.querySelectorAll('.hm-legend > button').length,
    caps: document.querySelectorAll('#root .hm-cap').length,
    controls: controls.length,
    onPicture: outside.length,
    leastHit: hits.length ? Math.round(Math.min(...hits)) : null,
    sheetShare: sheet ? Number((sheet.getBoundingClientRect().width / W).toFixed(3)) : null,
  };
};

const Page = VIEWS[view] ?? Parts;
createRoot(document.getElementById('root')).render(<Page />);
(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  window.__kit = { view, hand, skin, size: `${W}x${H}`, edge, cut, scale: look.scale, count: countOf() };
  document.body.dataset.ready = '';
})();
