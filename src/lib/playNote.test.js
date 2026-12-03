import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { getPlayNote, setPlayNote, usePlayNote } from './playNote';

afterEach(() => setPlayNote(null));

describe('the play note', () => {
  it('is nothing till something’s on, then the line, then nothing again', () => {
    expect(getPlayNote()).toBeNull();
    setPlayNote('Hunt 2/5');
    expect(getPlayNote()).toBe('Hunt 2/5');
    setPlayNote(null);
    expect(getPlayNote()).toBeNull();
  });

  it('takes only words', () => {
    for (const junk of ['', '   ', 7, {}, undefined]) {
      setPlayNote('You’re it');
      setPlayNote(junk);
      expect(getPlayNote()).toBeNull();
    }
    setPlayNote('  Vote  ');
    expect(getPlayNote()).toBe('Vote');
  });

  it('is nothing in a server render, whatever it holds', () => {
    setPlayNote('Hunt 2/5');
    const Probe = () => createElement('span', null, usePlayNote() ?? 'none');
    expect(renderToStaticMarkup(createElement(Probe))).toBe('<span>none</span>');
  });
});
