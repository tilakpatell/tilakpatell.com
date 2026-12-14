// A page title's class once it has come in (components/PageTitle.jsx): the
// same, less its entrance, so a title swapped in as the feed passes its page
// doesn't come in again.
export function settled(className) {
  if (!className) return className;
  return className.split(/\s+/).filter((c) => c && c !== 'hero-in').join(' ') || undefined;
}
