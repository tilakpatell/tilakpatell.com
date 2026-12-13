import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { roles } from '../../../../data/roles';
import { BLANK, L, PROMPT, runShell, siteCommands } from '../../../../lib/shell';
import { BREAKERS, roleLog } from './terminal';
import { GLYPHS, cellAt } from './terminalRain';
import { shownLoop } from '../../../../lib/shownLoop';

// The Terminal's sheets (places/HomeUse.jsx opens them, by name): `shell`,
// the site's own shell on the old terminal in the server room. The commands
// that read the site's data are the Terminal page's own (src/lib/shell.js:
// about, experience, projects, skills, education, contact, places), run
// where you stand; the station adds its own (core, logs, lights, doors, todo). The ones
// that leave for a page (open, fly, the themes) are the page's: the screen
// room is the way there. Typed, or pressed: a row of the commands under the
// screen, for a controller's D-pad and a tablet's tap.

const COLS = 54; // columns the sheet's screen shows at its type's size
const QUICK = ['help', 'about', 'experience', 'projects', 'contact', 'core', 'logs', 'lights', 'doors'];
const LETTERS = BREAKERS.map(([letter]) => letter);
const WALL = { w: 'west', e: 'east' };

const HELP = [
  BLANK,
  L('  COMMANDS', 'head'),
  L('  about        who I am', 'out', 15),
  L('  experience   roles, newest first', 'out', 15),
  L('  projects     projects and research', 'out', 15),
  L('  skills       languages, frameworks, tools', 'out', 15),
  L('  education    Northeastern University', 'out', 15),
  L('  contact      email, GitHub, LinkedIn', 'out', 15),
  L('  places       everywhere I have travelled', 'out', 15),
  BLANK,
  L('  THIS STATION', 'head'),
  L('  core         the core and its breakers', 'out', 15),
  L('  logs         the roles, as a log', 'out', 15),
  L('  lights       how each room is lit', 'out', 15),
  L('  doors        the rooms and the ways between them', 'out', 15),
  L('  todo         the things to do here', 'out', 15),
  L('  exit         back to the server room', 'out', 15),
  BLANK,
  L('  Also: whoami · pwd · ls · cat · echo · history · clear', 'dim'),
  L('  The Terminal page has the rest (open, fly, the themes): through the screen room.', 'dim'),
];

// (the logs: the roles in src/data/roles.js, newest first)
const LOGS = [
  BLANK,
  L('  /var/log/roles · newest first', 'head'),
  ...roleLog(roles).map((e) => L(`  ${e.ym}  ${e.what === 'start' ? 'start' : 'end  '}  ${e.short} · ${e.title}`, e.what === 'start' ? 'out' : 'dim', 19)),
];

// (the station’s own: what lights each room, and the ways between them, as terminal.js lays and lights it)
const lights = (up) => [
  BLANK,
  L('  LIGHTS', 'head'),
  L('  hall    green and amber strips down the aisles, two cool spots down the middle', 'out', 10),
  L('  core    the core’s own green glow, a spot on the platform', 'out', 10),
  L('  den     a warm lamp over each desk, the scopes', 'out', 10),
  L('  plant   cold from over the chillers', 'out', 10),
  L(`  strips  ${up ? 'green: the core is up' : 'red: the core is down'}`, up ? 'ok' : 'err', 10),
];
const DOORS = [
  BLANK,
  L('  DOORS', 'head'),
  L('  lobby  → hall    south: the way in', 'out', 9),
  L('  hall   → screen  north, down the middle aisle: the Terminal page', 'out', 9),
  L('  hall   → core    west, at the middle cross aisle', 'out', 9),
  L('  hall   → den     east, at the cross aisle nearest the screen', 'out', 9),
  L('  hall   → plant   east, at the cross aisle nearest the lobby', 'out', 9),
];

// the rain behind the words: terminalRain.js’s rule on a canvas, a frame every other display frame, red while
// the core is down and green once it is up; one still frame under reduced motion
const RAIN_CELL = 14;
function useRain(canvas, up) {
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext?.('2d');
    if (!el || !ctx) return undefined;
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ink = up ? '93,255,160' : '255,74,58';
    const head = up ? '#eafff0' : '#ffd6cf';
    let odd = false;
    let flow = 0;
    let last = performance.now();
    const draw = (now) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) (el.width = Math.round(w * dpr)), (el.height = Math.round(h * dpr));
      flow += Math.min(0.1, (now - last) / 1000) * (up ? 1 : 0.25);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.font = `600 ${RAIN_CELL - 2}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cols = Math.ceil(w / RAIN_CELL);
      const rows = Math.ceil(h / RAIN_CELL);
      for (let i = 0; i < cols; i++)
        for (let r = 0; r < rows; r++) {
          const c = cellAt(i, r, flow, rows);
          if (c.b <= 0.02) continue;
          ctx.fillStyle = c.head ? head : `rgba(${ink},${(c.b * 0.9).toFixed(2)})`;
          ctx.fillText(GLYPHS[c.glyph], i * RAIN_CELL + RAIN_CELL / 2, r * RAIN_CELL + RAIN_CELL / 2);
        }
    };
    // (the site’s own loop: it runs only while the sheet is on screen and the tab showing)
    if (still) {
      draw((last = performance.now()) + 2000);
      return undefined;
    }
    const loop = shownLoop(el, (now) => {
      odd = !odd;
      if (odd) draw(now);
    });
    return () => loop.stop();
  }, [canvas, up]);
}

export function Shell({ doing, hands, close }) {
  const [lines, setLines] = useState(() => [L('  CORE TERMINAL · tty1 · the Terminal station', 'sys'), L(`  Core ${doing.done('breakers') ? 'up' : 'down'}. Clearance: visitor.`, 'ok'), BLANK, L('  Type help, or press a command below.', 'sys')]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const log = useRef(null);
  const field = useRef(null);
  const rain = useRef(null);
  useRain(rain, doing.done('breakers'));
  // (what a command prints types itself in, a line at a time; what was there as it opened is there at once)
  const [shown, setShown] = useState(() => lines.length);
  useEffect(() => {
    if (shown >= lines.length) {
      if (shown > lines.length) setShown(lines.length);
      return undefined;
    }
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setTimeout(() => setShown((n) => (still ? lines.length : Math.min(lines.length, n + 1))), 22);
    return () => clearTimeout(id);
  }, [shown, lines.length]);
  const commands = useMemo(
    () => ({
      ...siteCommands({ boxWidth: () => COLS - 4 }),
      help: () => HELP,
      core: () => [
        BLANK,
        L(`  CORE  ${doing.done('breakers') ? 'up' : 'down'}`, 'head'),
        ...LETTERS.map((x) => L(`  breaker ${x.toUpperCase()}   ${doing.seen('use', `breaker-${x}`) ? 'in' : 'out'}`, doing.seen('use', `breaker-${x}`) ? 'ok' : 'out')),
        L(doing.done('breakers') ? '  All three in. The core is up.' : `  Thrown by hand, each at the end of a cross aisle: ${BREAKERS.map(([x, side, t]) => `${x.toUpperCase()} on the ${WALL[side]} wall, ${t < 9 ? 'near the screen' : t > 15 ? 'near the lobby' : 'half way'}`).join('; ')}.`, 'dim', 2),
      ],
      breakers: () => commands.core(),
      logs: () => LOGS,
      lights: () => lights(doing.done('breakers')),
      doors: () => DOORS,
      todo: () => {
        const { quests } = doing.list();
        return [BLANK, L('  THINGS TO DO', 'head'), ...quests.map((q) => L(`  ${q.done ? '■' : '□'} ${q.name}`, q.done ? 'out' : 'dim'))];
      },
      exit: () => {
        setTimeout(close, 250);
        return [L('  Closing channel.', 'sys')];
      },
    }),
    [doing, close],
  );
  const run = useCallback(
    (raw) => {
      const r = runShell(raw, { commands, history });
      if (r.clear) setLines([]);
      else setLines((was) => [...was, r.echo, ...r.lines]);
      if (r.name) setHistory((h) => [...h, raw.trim()]);
      setCursor(-1);
      // (a command the shell knows, run: the station's thing to do)
      if (r.known && r.name !== 'exit') doing.happen({ by: 'use', id: 'shell-run' });
    },
    [commands, history, doing],
  );
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, shown]);
  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const value = input;
      setInput('');
      run(value);
    } else if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      const next = Math.min(history.length - 1, cursor + 1);
      setCursor(next);
      setInput(history[history.length - 1 - next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.max(-1, cursor - 1);
      setCursor(next);
      setInput(next >= 0 ? history[history.length - 1 - next] : '');
    }
  };
  // (with keys the caret is in the field as it opens; a controller or a tablet starts on the commands, so no
  // keyboard slides up unasked)
  const typed = hands === 'keys';
  return (
    <div className="home-shell" data-core={doing.done('breakers') ? 'up' : 'down'}>
      <div className="home-shell-crt">
        <canvas ref={rain} className="home-shell-rain" aria-hidden="true" />
        <div ref={log} className="home-shell-log" role="log" aria-live="polite" aria-label="Terminal output" onClick={() => typed && field.current?.focus({ preventScroll: true })}>
          {lines.slice(0, shown).map((l, i) => (l.kind === 'blank' ? <div key={i} className="home-shell-gap" /> : <p key={i} data-kind={l.kind} data-pre={l.pre || l.kind === 'ascii' || undefined} style={l.hang ? { paddingLeft: `${l.hang}ch`, textIndent: `-${l.hang}ch` } : undefined}>{l.text}</p>))}
          <label className="home-shell-line">
            <span aria-hidden="true">{PROMPT}</span>
            <input ref={field} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} data-sheet-first={typed ? '' : undefined} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Command" />
          </label>
        </div>
      </div>
      <p className="home-shell-quick">
        {QUICK.map((name, i) => (
          <button key={name} type="button" className="home-card-link" data-sheet-first={!typed && i === 0 ? '' : undefined} onClick={() => run(name)}>
            {name}
          </button>
        ))}
      </p>
    </div>
  );
}

Shell.title = 'The shell';
Shell.sub = 'The site’s own, on the old terminal';
