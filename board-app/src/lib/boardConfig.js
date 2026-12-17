// What differs between one board's site and another's, set per site in Vercel.
// The defaults are the original board's, so its site needs no settings.

export const BOARD_TITLE = import.meta.env.VITE_BOARD_TITLE || 'THE BOARD';

// Whose sends mark the board days on an injury's pain chart. Must match the
// name they pick as a climber in the app.
export const BOARD_OWNER = import.meta.env.VITE_BOARD_OWNER || 'Rob';

// 'off' leaves the injury log out of the area behind the long press. The login
// stays, guarding the board photo, volumes and moving problems.
export const INJURY_LOG = import.meta.env.VITE_INJURY_LOG !== 'off';

// What that area is called: it's only Tweaks with the injuries in it.
export const SETUP_NAME = INJURY_LOG ? 'Tweaks' : 'Board setup';
