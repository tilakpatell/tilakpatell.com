import { createContext } from 'react';

// True inside the gear's sheet (Settings.jsx). The universe's menu draws the
// same SettingsContent without it: there the picture's groups are the menu's
// own columns, and the menu's tabs stand in for the section list.
export const InSheet = createContext(false);
