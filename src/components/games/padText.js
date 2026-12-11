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

const EDITABLE_TYPES = ['text', 'search', 'email', 'url', 'tel', 'password', 'color', 'number', 'date', 'datetime-local', 'time', 'month', 'week'];
const SANITISED_TYPES = ['number', 'date', 'datetime-local', 'time', 'month', 'week'];
export const isTextField = (el) => el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && EDITABLE_TYPES.includes(el.type)) || Boolean(el?.isContentEditable && el.children?.length === 0);
export const validColour = (value) => /^#[0-9a-f]{6}$/i.test(value);
// Date and number controls discard incomplete values on assignment. Keep a
// draft until the browser accepts it, without enforcing min/max while typing.
export function validDraft(field, value) {
  if (field.type === 'color') return validColour(value);
  if (!SANITISED_TYPES.includes(field.type) || value === '') return true;
  const trial = field.cloneNode(false);
  trial.value = value;
  return Boolean(trial.value);
}
