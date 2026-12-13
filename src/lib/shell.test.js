import { describe, expect, it } from 'vitest';
import { BLANK, L, PROMPT, box, runShell, siteCommands, wrap } from './shell';
import { profile } from '../data/profile';
import { roles } from '../data/roles';
import { projects } from '../data/projects';

describe('the shell’s lines', () => {
  it('wraps to a width and boxes what it is given', () => {
    expect(wrap('one two three', 7)).toEqual(['one two', 'three']);
    const b = box(['hello'], 12);
    expect(b.map((l) => l.text)).toEqual(['┌──────────┐', '│ hello    │', '└──────────┘']);
    expect(b.every((l) => l.pre && l.kind === 'ascii')).toBe(true);
  });
});

describe('the commands that read the site’s data', () => {
  const c = siteCommands({ boxWidth: () => 40 });
  it('say what the pages say', () => {
    expect(c.about().some((l) => l.text.includes(profile.name.toUpperCase()))).toBe(true);
    expect(c.about()[1].text).toHaveLength(40);
    expect(c.experience().filter((l) => l.kind === 'dim')).toHaveLength(roles.length + 1);
    expect(c.projects().filter((l) => projects.some((p) => l.text.includes(p.id)))).toHaveLength(projects.length);
    expect(c.contact().map((l) => l.text).join('\n')).toContain(profile.email);
    for (const name of ['skills', 'education', 'places', 'whoami', 'pwd', 'ls']) expect(c[name]().length).toBeGreaterThan(0);
  });
});

describe('a line typed', () => {
  const commands = { ...siteCommands(), hi: (arg) => [L(`  hi ${arg}`)] };
  it('echoes the prompt and runs a command with its argument', () => {
    const r = runShell('  Hi There ', { commands });
    expect(r.echo).toEqual(L(`${PROMPT} Hi There`, 'cmd'));
    expect(r.lines).toEqual([L('  hi there')]);
    expect([r.name, r.arg, r.known, r.clear]).toEqual(['hi', 'there', true, false]);
  });
  it('knows its own: clear, echo, history, cat', () => {
    expect(runShell('clear', { commands }).clear).toBe(true);
    expect(runShell('echo Some Words', { commands }).lines).toEqual([L('  Some Words')]);
    expect(runShell('history', { commands, history: ['a', 'b'] }).lines.map((l) => l.text.trim())).toEqual(['1  a', '2  b', '3  history']);
    expect(runShell('cat about.txt', { commands }).lines).toEqual(commands.about());
    expect(runShell('cat nothing', { commands }).lines[0].kind).toBe('err');
  });
  it('says so for a command it does not have, and nothing for an empty line', () => {
    const r = runShell('constructor', { commands });
    expect(r.known).toBe(false);
    expect(r.lines[0]).toEqual(L("  constructor: command not found. Type 'help'.", 'err'));
    expect(runShell('   ', { commands })).toMatchObject({ lines: [], known: false });
    expect(BLANK.kind).toBe('blank');
  });
});
