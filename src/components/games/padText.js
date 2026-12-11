// Edit a selection as a normal text insertion or Backspace would. Pure so the
// on-screen keyboard and its tests share the same cursor rules.
export function editText(value, start, end, key) {
  const a = Math.max(0, Math.min(value.length, start ?? value.length));
  const b = Math.max(a, Math.min(value.length, end ?? a));
  if (key === 'backspace') {
    const from = a === b ? a - (Array.from(value.slice(0, a)).at(-1)?.length ?? 0) : a;
    return { value: value.slice(0, from) + value.slice(b), cursor: from };
  }
  const next = value.slice(0, a) + key + value.slice(b);
  return { value: next, cursor: a + key.length };
}

export const isTextField = (el) => el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && ['text', 'search', 'email', 'url', 'tel', 'password', 'color'].includes(el.type));
export const validColour = (value) => /^#[0-9a-f]{6}$/i.test(value);
