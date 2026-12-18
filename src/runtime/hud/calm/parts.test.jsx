import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import Calm from './Calm.jsx';
import Mark from './Mark.jsx';
import News from './News.jsx';
import Prompt from './Prompt.jsx';
import Talk from './Talk.jsx';
import Teach from './Teach.jsx';
import Voice from './Voice.jsx';
import Wheel from './Wheel.jsx';
import Word from './Word.jsx';
import { queue, step, tell } from './news.js';
import { promptOf } from './prompt.js';
import { sheetLook } from '../menu/look.js';

const count = (s, re) => (s.match(re) ?? []).length;
const words = (s) => s.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;

describe('the calm layer', () => {
  it('draws nothing of its own, and lends the kit’s tokens and look to the caps', () => {
    const s = html(<Calm look={sheetLook({ skin: 'xwing', hand: 'letters' })} />);
    expect(s).toMatch(/class="hm-root hc-root"/);
    expect(s).toMatch(/--hm-scale:1.25/);
  });

  it('writes a word with its size and role, and nothing for no words', () => {
    expect(html(<Word size="prompt" role="name">Dock</Word>)).toBe('<span class="hc-word" data-size="prompt" data-role="name">Dock</span>');
    expect(html(<Word>{''}</Word>)).toBe('');
  });
});

describe('the prompt', () => {
  const jump = { legend: 'J', verb: 'Jump', thing: 'Tau Ceti' };
  it('is a cap, a verb and a thing at the foot’s middle, a second beside it', () => {
    const s = html(<Prompt prompt={promptOf({ act: jump, second: { legend: 'R', verb: 'Scan' } })} />);
    expect(count(s, /<svg class="hm-cap"/g)).toBe(2);
    expect(s).toMatch(/top:86%/);
    expect(s).toMatch(/data-second/);
    expect(s).toMatch(/>· Tau Ceti</);
  });

  it('when refused wears an outline cap, and the verb and the why at the ink', () => {
    const s = html(<Prompt prompt={promptOf({ act: { legend: 'E', verb: 'Dock', thing: 'Home', why: 'too large for this bay' } })} />);
    expect(s).toMatch(/data-outline/);
    expect(s).toMatch(/data-refused/);
    expect(s).not.toMatch(/data-role="name">Dock/);
    expect(s).toMatch(/>· too large for this bay</);
  });

  it('shows a hold on the cap’s own outline (A28)', () => {
    expect(html(<Prompt prompt={promptOf({ act: { ...jump, hold: 0.4 } })} />)).toMatch(/hm-c-hold[^>]*stroke-dasharray="0.400 1"/);
  });

  it('by touch is its own 76 u button at the right thumb, a second of 56 u, and no cap', () => {
    const s = html(<Prompt prompt={promptOf({ act: { ...jump, hold: 0.5 }, second: { legend: 'R', verb: 'Scan' }, hand: 'touch' })} />);
    expect(count(s, /<button/g)).toBe(2);
    expect(s).not.toMatch(/hm-cap/);
    expect(s).toMatch(/width:calc\(var\(--hm-u\) \* 76\)/);
    expect(s).toMatch(/width:calc\(var\(--hm-u\) \* 56\)/);
    expect(s).toMatch(/class="hc-hold"/);
  });

  it('marks its thing by four corners at the thing’s size', () => {
    const s = html(<Mark box={[100, 200, 260, 400]} />);
    expect(s).toMatch(/viewBox="0 0 160 200"/);
    expect(count(s, /<path/g)).toBe(2);
    expect(html(<Mark />)).toBe('');
  });
});

describe('the line of news', () => {
  it('shows the one up, a second line under it, and the count beyond three', () => {
    let q = queue();
    q = tell(q, { kind: 'arrived', words: 'Tau Ceti', second: 'A star like the Sun' }, 0);
    for (let i = 0; i < 4; i++) q = tell(q, { kind: 'site', words: `Note ${i}` }, i + 1);
    q = step(q, 10);
    const s = html(<News queue={q} />);
    expect(s).toMatch(/data-role="name">Tau Ceti/);
    expect(s).toMatch(/>A star like the Sun</);
    expect(s).toMatch(/>and 2 more</);
    expect(s).toMatch(/data-going="next"/);
    expect(html(<News queue={queue()} />)).toBe('');
  });

  it('is a button with one cap and one verb when it can be acted on', () => {
    const q = step(tell(queue(), { kind: 'changed', words: 'A new order', act: { cap: 'R', verb: 'Look' } }, 0), 0);
    const s = html(<News queue={q} />);
    expect(count(s, /<button/g)).toBe(1);
    expect(count(s, /hm-cap/g)).toBe(1);
    expect(s).toMatch(/data-going="last"/);
  });
});

describe('the voice', () => {
  it('names the speaker in the accent, their line under it, their face only when calm', () => {
    const s = html(<Voice who="Earth control" words="You’re clear of the stations." face="/f.webp" />);
    expect(s).toMatch(/data-role="accent">Earth control/);
    expect(s).toMatch(/<img class="hc-face"/);
    expect(html(<Voice who="Earth control" words="Break left." face="/f.webp" calm={false} />)).not.toMatch(/hc-face/);
  });
});

describe('teaching', () => {
  it('stands in the prompt’s shape, with two caps for a control of two keys, and how far it is learnt', () => {
    const s = html(<Teach lesson={{ id: 't', caps: ['W', 'S'], verb: 'Throttle' }} uses={1} />);
    expect(count(s, /<svg class="hm-cap"/g)).toBe(2);
    expect(s).toMatch(/>1 of 3</);
    expect(html(<Teach lesson={{ id: 't', caps: ['W', 'S'], verb: 'Throttle' }} hand="touch" />)).not.toMatch(/hm-cap/);
  });
});

describe('a talk (A20)', () => {
  const t = { who: 'The keeper', words: 'Mind the step.', answers: ['Where do the boats go?', 'I’ll walk up, thanks.', 'Who are you?'] };
  it('by keys gives each answer its number’s cap', () => {
    const s = html(<Talk {...t} />);
    expect(count(s, /hm-cap/g)).toBe(3);
    expect(s).toMatch(/aria-label="3"/);
    expect(count(s, /data-focus/g)).toBe(1);
    expect(count(s, /class="hc-bar"/g)).toBe(1);
  });
  it('by a controller only the one in focus wears the confirm’s; by touch none', () => {
    expect(count(html(<Talk {...t} hand="letters" confirm="A" focus={1} />), /hm-cap/g)).toBe(1);
    const touch = html(<Talk {...t} hand="touch" />);
    expect(touch).not.toMatch(/hm-cap/);
    expect(touch).not.toMatch(/data-focus/);
  });
  it('has up to four answers and no box', () => {
    expect(() => html(<Talk {...t} answers={['a', 'b', 'c', 'd', 'e']} />)).toThrow(/up to 4/);
    expect(words(html(<Talk who="The keeper" words="Mind the step." />))).toBe(5);
  });
});

describe('the gestures’ wheel', () => {
  const items = ['Wave', 'Bow', 'Point', 'Cheer', 'Clap', 'Shrug', 'Sit', 'Dance'].map((word) => ({ word }));
  it('stands up to eight round the middle, the one leaned to at full ink with the lean drawn to it', () => {
    const s = html(<Wheel items={items} lean={{ x: 1, y: 0 }} />);
    expect(count(s, /class="hc-gesture"/g)).toBe(8);
    expect(s).toMatch(/data-on="true"[^>]*>.*?data-role="name">Point/);
    expect(count(s, /class="hc-acc"/g)).toBe(2);
  });
  it('picks none in the middle', () => {
    const s = html(<Wheel items={items} />);
    expect(s).not.toMatch(/data-on/);
    expect(s).not.toMatch(/hc-acc/);
  });
});
