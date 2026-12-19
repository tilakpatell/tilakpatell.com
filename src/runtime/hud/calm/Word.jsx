// A word over the picture (the game UI's design, §3; the fight's words): the skin's text face, sentence case, the nav
// map's two-layer shadow under it, never a box. Two sizes: the prompt's 16 and the label's 12. Its role is one of the
// four colours, the ink at rest; nothing fainter.
//   Word({ size: 'prompt' | 'label', role: null | 'name' | 'accent' | 'warn' | 'amber' | 'friend', wrap, children })
export default function Word({ size = 'label', role = null, wrap = false, children }) {
  if (children == null || children === '') return null;
  return (
    <span className="hc-word" data-size={size} data-role={role || undefined} data-wrap={wrap || undefined}>
      {children}
    </span>
  );
}
