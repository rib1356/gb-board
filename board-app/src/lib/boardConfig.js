// What differs between one board's site and another's, set per site in Vercel.
// The defaults are the original board's, so its site needs no settings.

export const BOARD_TITLE = import.meta.env.VITE_BOARD_TITLE || 'THE BOARD';

// Whose sends mark the board days on an injury's pain chart. Must match the
// name they pick as a climber in the app.
export const BOARD_OWNER = import.meta.env.VITE_BOARD_OWNER || 'Rob';

// 'off' leaves the injury log out. The password stays, guarding the board setup
// in Settings: the photo, volumes and moving problems.
export const INJURY_LOG = import.meta.env.VITE_INJURY_LOG !== 'off';

// The colours it starts on, by name (see colours.js). Anyone can pick their own
// in Settings.
export const BOARD_COLOUR = import.meta.env.VITE_BOARD_COLOUR || 'orange';
export const BOARD_BACKGROUND = import.meta.env.VITE_BOARD_BACKGROUND || 'charcoal';
