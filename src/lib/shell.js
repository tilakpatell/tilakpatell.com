// The site’s shell, the part of it that only reads the site’s data: the
// Terminal page’s lines and the commands that answer from src/data/ (who I
// am, the roles, the projects, the skills, the school, how to reach me, the
// places). The page (pages/Terminal.jsx) spreads them into its own commands,
// which open pages, change the theme and play; the Terminal station’s CRT
// (components/universe/places/home/terminalSheets.jsx) runs them where it
// stands. Pure: no page, no React, no window.
//
//   L(text, kind = 'out', hang?) → a line; kind: 'out' | 'head' | 'dim' | 'ok' | 'err' | 'sys' | 'cmd' |
//     'ascii' | 'blank'; hang: how far a wrapped line indents (its own leading spaces, unless said)
//   BLANK, PROMPT; pad(text, n); wrap(text, n) → lines of at most n; box(lines, width) → a box drawn in text
//   siteCommands({ boxWidth? }) → { about, experience, projects, skills, education, contact, places,
//     whoami, pwd, ls }: each () → [line]
//   runShell(text, { commands, history? }) → { echo, lines, clear, name, arg, known }: one line typed: the
//     prompt’s echo, what it printed, whether it cleared the screen, and whether the command was one
//     of `commands` (name → (arg) → [line]) or the shell’s own (clear, echo, history, cat)

import { COUNTRY_COUNT, PLACES } from '../data/places';
import { education, profile, skills } from '../data/profile';
import { roles, fmtShortRange, fmtMonth } from '../data/roles';
import { projects } from '../data/projects';

export const L = (text, kind = 'out', hang) => ({ text, kind, hang });
export const BLANK = L('', 'blank');
export const PROMPT = 'visitor@tilakpatell:~$';

export const wrap = (text, n) => {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && `${line} ${word}`.length > n) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  out.push(line);
  return out.map((l) => l.slice(0, n));
};

// A box drawn in text, `width` columns wide; its lines never wrap (`pre`).
export const box = (lines, width = 46) => {
  const inner = width - 4;
  return [
    L(`┌${'─'.repeat(width - 2)}┐`, 'ascii'),
    ...lines.flatMap((t) => wrap(t, inner)).map((t) => L(`│ ${t.padEnd(inner)} │`, 'ascii')),
    L(`└${'─'.repeat(width - 2)}┘`, 'ascii'),
  ].map((l) => ({ ...l, pre: true }));
};

export const pad = (s, n) => String(s).padEnd(n);

export const siteCommands = ({ boxWidth = () => 46 } = {}) => ({
  about: () => [
    BLANK,
    ...box([profile.name.toUpperCase(), 'TPM & software engineer · Northeastern ’27', `Now: ${roles[0].shortTitle} @ ${roles[0].short}`], boxWidth()),
    BLANK,
    L(`  ${profile.focus}`),
    L(`  ${profile.offClock}`, 'dim'),
  ],
  experience: () => [
    BLANK,
    L('  EXPERIENCE: newest first', 'head'),
    ...roles.flatMap((r) => [L(`  ${pad(r.short, 12)}${pad(r.shortTitle, 36)}${fmtShortRange(r)}`), L(`  ${' '.repeat(12)}${r.summary}`, 'dim')]),
    BLANK,
    L("  Full timeline: 'open experience'", 'dim'),
  ],
  projects: () => [
    BLANK,
    L('  PROJECTS', 'head'),
    ...projects.map((p) => L(`  ${pad(p.id, 24)}${pad(p.kind, 13)}${p.title}`)),
    BLANK,
    L("  Open one with 'open <project>', e.g. open gameboy", 'dim'),
  ],
  skills: () => [BLANK, ...skills.flatMap((g) => [L(`  ${g.label.toUpperCase()}`, 'head'), L(`  ${g.items.join(' · ')}`), BLANK])],
  education: () => [
    BLANK,
    L(`  ${education.school.toUpperCase()}`, 'head'),
    L(`  ${education.degree} · ${fmtMonth(education.graduation)} · GPA ${education.gpa}`),
    L(`  ${education.coursework.join(' · ')}`, 'dim'),
  ],
  contact: () => [
    BLANK,
    L(`  email     ${profile.email}`),
    L(`  github    github.com/${profile.github.handle}`),
    L(`  linkedin  linkedin.com/in/${profile.linkedin.handle}`),
  ],
  places: () => [
    BLANK,
    L(`  PLACES: ${COUNTRY_COUNT} countries and the Caribbean`, 'head'),
    ...PLACES.map((p) => L(`  ${pad(p.name, 18)}${p.home ? 'home base: Syracuse, NY' : p.photo}`)),
    BLANK,
    L("  The globe: 'open travel'", 'dim'),
  ],
  whoami: () => [L('  visitor')],
  pwd: () => [L('  /home/visitor')],
  ls: () => [L('  about.txt  experience/  projects/  resume.pdf  deathstar.plans')],
});

export function runShell(raw, { commands = {}, history = [] } = {}) {
  const text = String(raw ?? '').trim();
  const echo = L(`${PROMPT} ${text}`, 'cmd');
  const [first = '', ...args] = text.split(/\s+/);
  const name = first.toLowerCase();
  const arg = args.join(' ').toLowerCase();
  const said = (lines, known = true) => ({ echo, lines, clear: false, name, arg, known });
  if (!text) return said([], false);
  if (name === 'clear') return { ...said([]), clear: true };
  if (name === 'echo') return said([L(`  ${args.join(' ')}`)]);
  if (name === 'history') return said(history.concat(text).slice(-20).map((h, i) => L(`  ${String(i + 1).padStart(3)}  ${h}`)));
  if (name === 'cat') {
    if (arg === 'about.txt' && commands.about) return said(commands.about());
    return said([L(`  cat: ${args[0] || ''}: No such file`, 'err')]);
  }
  const fn = Object.hasOwn(commands, name) ? commands[name] : null;
  if (!fn) return said([L(`  ${name}: command not found. Type 'help'.`, 'err')], false);
  return said(fn(arg));
}
