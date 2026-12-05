import { IconKeyDown, IconKeyEnter, IconKeyLeft, IconKeyRight, IconKeyUp } from '../icons';

// One key, drawn as the house cap (.kbd in src/index.css). The arrow keys and
// Enter are drawn as icons: the site's faces have ↑ and ↓ but not ← → or ↵,
// so a row of arrows came out in two faces at two sizes. The character stays
// for a screen reader, which reads it as the key's name.
const GLYPHS = { '←': IconKeyLeft, '↑': IconKeyUp, '→': IconKeyRight, '↓': IconKeyDown, '↵': IconKeyEnter, '⏎': IconKeyEnter };

export function KeyCap({ k, className = 'kbd' }) {
  const Glyph = GLYPHS[k];
  return (
    <kbd className={className}>
      {Glyph ? (
        <>
          <Glyph className="kbd-glyph" aria-hidden="true" />
          <span className="sr-only">{k}</span>
        </>
      ) : (
        k
      )}
    </kbd>
  );
}
