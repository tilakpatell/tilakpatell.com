// Light, dark or the system's: the rule ThemeProvider and the settings panel
// share. A pick is kept under MODE_KEY as 'light' or 'dark'; unset is System,
// which index.html's inline script already follows before the first paint.
//
//   modeChoice(kept) → 'light' | 'dark' | 'system'
//   resolveMode(choice, systemDark) → 'light' | 'dark', what the page wears

export const MODE_KEY = 'tp-mode';

export const modeChoice = (kept) => (kept === 'light' || kept === 'dark' ? kept : 'system');

export const resolveMode = (choice, systemDark) => (choice === 'light' || choice === 'dark' ? choice : systemDark ? 'dark' : 'light');
