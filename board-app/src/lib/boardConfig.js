// What differs between one board's site and another's, set per site in Vercel.
// The defaults are the original board's, so its site needs no settings.

export const BOARD_TITLE = import.meta.env.VITE_BOARD_TITLE || 'THE BOARD';

// Whose sends mark the board days on an injury's pain chart. Must match the
// name they pick as a climber in the app.
export const BOARD_OWNER = import.meta.env.VITE_BOARD_OWNER || 'Rob';
