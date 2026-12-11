import { describe, expect, it } from 'vitest';
import { editText, isTextField, validColour, validDraft } from './padText';

describe('controller text editing', () => {
  it('inserts and replaces selections at the caret', () => {
    expect(editText('abcd', 2, 2, 'X')).toEqual({ value: 'abXcd', cursor: 3 });
    expect(editText('abcd', 1, 3, '@')).toEqual({ value: 'a@d', cursor: 2 });
  });
  it('backspaces a character or the selection and respects the start', () => {
    expect(editText('abcd', 2, 2, 'backspace')).toEqual({ value: 'acd', cursor: 1 });
    expect(editText('abcd', 1, 3, 'backspace')).toEqual({ value: 'ad', cursor: 1 });
    expect(editText('abc', 0, 0, 'backspace')).toEqual({ value: 'abc', cursor: 0 });
  });
  it('offers the controller keyboard for custom colour fields and only commits complete hex colours', () => {
    expect(isTextField({ tagName: 'INPUT', type: 'color' })).toBe(true);
    expect(validColour('#00aB12')).toBe(true);
    expect(validColour('#00ab1')).toBe(false);
    expect(validColour('#nothex')).toBe(false);
  });
  it('accepts number and date fields and plain contenteditable fields without flattening rich markup', () => {
    expect(isTextField({ tagName: 'INPUT', type: 'number' })).toBe(true);
    expect(isTextField({ tagName: 'INPUT', type: 'date' })).toBe(true);
    expect(isTextField({ tagName: 'DIV', isContentEditable: true, children: [] })).toBe(true);
    expect(isTextField({ tagName: 'DIV', isContentEditable: true, children: [{}] })).toBe(false);
  });
  it('keeps an incomplete sanitised field as a draft', () => {
    const field = { type: 'date', cloneNode: () => ({ set value(v) { this.current = /^\d{4}-\d\d-\d\d$/.test(v) ? v : ''; }, get value() { return this.current; } }) };
    expect(validDraft(field, '')).toBe(true);
    expect(validDraft(field, '2026-12')).toBe(false);
    expect(validDraft(field, '2026-12-11')).toBe(true);
  });
});
