/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // a hover: style only where there is hover, so a tapped thing doesn't stay lit on a phone
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Archivo Variable"', 'Archivo', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      // the house's smallest type: nothing in the shell is set under --fs-xs (13px)
      fontSize: {
        xs: ['var(--fs-xs)', { lineHeight: '1.125rem' }],
      },
      // a card's padding, three steps: a card (24px), a row of links (20px) and
      // a feature tile (32px), the owner's third (the UX audit, question 7)
      padding: {
        card: '1.5rem',
        'card-row': '1.25rem',
        'card-feature': '2rem',
      },
      borderRadius: {
        card: 'var(--r-card)',
        panel: 'var(--r-panel)',
        btn: 'var(--r-btn)',
        chip: 'var(--r-chip)',
        photo: 'var(--r-photo)',
      },
    },
  },
  plugins: [],
};
