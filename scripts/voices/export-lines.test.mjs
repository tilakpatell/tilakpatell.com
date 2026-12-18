import { describe, expect, it } from 'vitest';
import { lineId, spoken, voiceOf } from '../../src/lib/voiced';
import { filmSrc } from '../../src/lib/clips';
import { VOICED, conversationLines, peopleLines, unfilmed, unrecorded, worldLines } from './export-lines.mjs';

const convo = {
  start: 'a',
  nodes: {
    a: { who: 'strider', say: 'Footsteps on the stair. “Frodo?”', next: 'b' },
    b: { who: 'narrator', say: 'He kneels.', next: 'c' },
    c: { who: 'gandalf', say: '“Fly, you fools!”', end: 'won' },
    d: { who: 'gandalf', say: '“Fly, you fools!”' },
    e: { who: 'mrwhoever', say: '“Not voiced here.”' },
    f: { who: 'gandalf', say: 'What do you do?' },
  },
};

describe('the worlds’ conversation lines for scripts/voices', () => {
  const lines = conversationLines([{ convo }], { lineId, voiceOf, spoken }, ['aragorn', 'gandalf']);

  it('say each character’s line in their voice, as the site looks it up', () => {
    expect(lines).toContainEqual({ id: lineId('aragorn', 'Footsteps on the stair. “Frodo?”'), who: 'aragorn', text: 'Frodo?' });
    expect(lines).toContainEqual({ id: lineId('gandalf', '“Fly, you fools!”'), who: 'gandalf', text: 'Fly, you fools!' });
  });

  it('leave out the narrator, unquoted prompts in a quoting story, voices not made here, and the same line twice', () => {
    expect(lines).toHaveLength(2);
  });

  it('keep unquoted speech in a story that does not quote its dialogue', () => {
    const office = { nodes: { a: { who: 'michael', say: 'Come in, come in.' }, b: { who: 'jim', say: 'Transferring you now.' } } };
    expect(conversationLines([office], { lineId, voiceOf, spoken }, ['michael', 'jim'])).toHaveLength(2);
  });
});

describe('the crews’ unrecorded lines', () => {
  it('include Vader and Piett alongside the other bridge crews', () => {
    expect(VOICED).toContain('vader');
    expect(VOICED).toContain('piett');
    const got = unrecorded([[['vader', 'The surface is ours.'], ['piett', 'All squads deployed, Lord Vader.']]], lineId);
    expect(got.map((l) => l.who)).toEqual(['piett', 'vader']);
  });
});

describe('the worlds’ people, in their own formats', () => {
  const v = { lineId, voiceOf, spoken };
  it('take each person’s lines, and the lines they say after', () => {
    const cast = [{ id: 'thor', lines: ['Worthy!'], after: { place: 'thor', lines: ['I knew it!'] } }, { id: 'bot', lines: ['Beep.'] }];
    const got = peopleLines([cast], v, ['thor']);
    expect(got.map((l) => l.text).sort()).toEqual(['I knew it!', 'Worthy!']);
  });
  it('take a mission giver’s offer', () => {
    const got = peopleLines([[{ id: 'x', giver: 'starscream', say: 'Lord Megatron!' }]], v, ['starscream']);
    expect(got).toEqual([{ id: lineId('starscream', 'Lord Megatron!'), who: 'starscream', text: 'Lord Megatron!' }]);
  });
  it('take a customer’s reactions by their key', () => {
    const got = peopleLines([{ badger: { name: 'Badger', lines: { great: 'Star Trek-level stuff, yo.', bad: 'Dude. No.' } } }], v, ['badger']);
    expect(got.map((l) => l.who)).toEqual(['badger', 'badger']);
  });
  it('leave out a line that’s only an aside', () => {
    expect(peopleLines([[{ id: 'starscream', lines: ['(He sneers.)'] }]], v, ['starscream'])).toEqual([]);
  });
});

describe('the worlds’ own voicelines.js', () => {
  const v = { lineId, voiceOf, spoken };
  it('say each line in its speaker’s voice, by the id the site looks it up by', () => {
    const got = worldLines([[{ who: 'dwight', text: 'Fact. Bears eat beets.' }, { who: 'strider', text: 'Footsteps. “Frodo?”' }]], v);
    expect(got).toEqual([
      { id: lineId('dwight', 'Fact. Bears eat beets.'), who: 'dwight', text: 'Fact. Bears eat beets.' },
      { id: lineId('aragorn', 'Footsteps. “Frodo?”'), who: 'aragorn', text: 'Frodo?' },
    ]);
  });
  it('leave out the voiceless, the unsaid and the same line twice', () => {
    const got = worldLines([[{ who: 'narrator', text: 'He waits.' }, { who: 'r2', text: 'Beep.' }, { who: 'kid', text: '(Shrugs.)' }], [{ who: 'kid', text: 'Hi!' }, { who: 'kid', text: 'Hi!' }], undefined], v);
    expect(got.map((l) => l.text)).toEqual(['Hi!']);
  });
});

describe('the lines the films recorded', () => {
  it('are left out: the films’ own recording plays for them', () => {
    const lines = [
      { id: 'a', who: 'boromir', text: 'One does not simply walk into Mordor.' },
      { id: 'b', who: 'boromir', text: 'Minas Tirith is the safer road. You know that.' },
      { id: 'c', who: 'merry', text: 'It comes in pints?' },
    ];
    expect(unfilmed(lines, { filmSrc }).map((l) => l.id)).toEqual(['b', 'c']);
  });
});
