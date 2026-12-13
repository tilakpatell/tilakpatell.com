import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BLANK, L, PROMPT, runShell, siteCommands } from '../../../../lib/shell';

// The Terminal's sheets (places/HomeUse.jsx opens them, by name): `shell`,
// the site's own shell on the old terminal in the server room. The commands
// that read the site's data are the Terminal page's own (src/lib/shell.js:
// about, experience, projects, skills, education, contact, places), run
// where you stand; the station adds its own (core, logs, todo). The ones
// that leave for a page (open, fly, the themes) are the page's: the screen
// room is the way there. Typed, or pressed: a row of the commands under the
// screen, for a controller's D-pad and a tablet's tap.

const COLS = 54; // columns the sheet's screen shows at its type's size
const QUICK = ['help', 'about', 'experience', 'projects', 'skills', 'contact', 'core'];
const LETTERS = ['a', 'b', 'c'];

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
  L('  logs         what the racks have to say', 'out', 15),
  L('  todo         the things to do here', 'out', 15),
  L('  exit         back to the server room', 'out', 15),
  BLANK,
  L('  Also: whoami · pwd · ls · cat · echo · history · clear', 'dim'),
  L('  The Terminal page has the rest (open, fly, the themes): through the screen room.', 'dim'),
];

const LOGS = [
  BLANK,
  L('  /var/log/site', 'head'),
  L('  build     static: built once, served from the edge'),
  L('  shell     the site’s own pages, as commands'),
  L('  racks     eight, in two rows · uptime 99.98%'),
  L('  core      three breakers on the walls bring it up'),
];

export function Shell({ doing, hands, close }) {
  const [lines, setLines] = useState(() => [L('  CORE TERMINAL · tty1 · the Terminal station', 'sys'), L(`  Core ${doing.done('breakers') ? 'up' : 'down'}. Clearance: visitor.`, 'ok'), BLANK, L('  Type help, or press a command below.', 'sys')]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const log = useRef(null);
  const field = useRef(null);
  const commands = useMemo(
    () => ({
      ...siteCommands({ boxWidth: () => COLS - 4 }),
      help: () => HELP,
      core: () => [
        BLANK,
        L(`  CORE  ${doing.done('breakers') ? 'up' : 'down'}`, 'head'),
        ...LETTERS.map((x) => L(`  breaker ${x.toUpperCase()}   ${doing.seen('use', `breaker-${x}`) ? 'in' : 'out'}`, doing.seen('use', `breaker-${x}`) ? 'ok' : 'out')),
        L(doing.done('breakers') ? '  All three in. The core is up.' : '  Thrown by hand: A and B south of the racks, C across from this desk.', 'dim'),
      ],
      breakers: () => commands.core(),
      logs: () => LOGS,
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
  }, [lines]);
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
    <div className="home-shell">
      <div ref={log} className="home-shell-log" role="log" aria-live="polite" aria-label="Terminal output" onClick={() => typed && field.current?.focus({ preventScroll: true })}>
        {lines.map((l, i) => (l.kind === 'blank' ? <div key={i} className="home-shell-gap" /> : <p key={i} data-kind={l.kind} data-pre={l.pre || l.kind === 'ascii' || undefined}>{l.text}</p>))}
        <label className="home-shell-line">
          <span aria-hidden="true">{PROMPT}</span>
          <input ref={field} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} data-sheet-first={typed ? '' : undefined} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Command" />
        </label>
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
