/**
 * Shared constants & formatting helpers for flexible "Any Game" bookings.
 *
 * Keeping the sentinel client-side and mapping it to undefined on submit
 * ensures existing database schemas, Supabase sync, and game catalogs remain
 * untouched with zero synthetic game rows.
 */
export const ANY_GAME_SENTINEL = 'any';

export const ANY_GAME_OPTION_LABEL = 'Any Game (Decide at desk)';

export const ANY_GAME_SHORT_LABEL = 'Any Game';

export const ANY_GAME_FLEX_NOTE = 'Decide or switch titles at the desk';

export function isAnyGameSelection(gameId?: string | null): boolean {
  return !gameId || gameId === ANY_GAME_SENTINEL;
}

export function normalizeGameIdForPayload(gameId?: string | null): string | undefined {
  if (!gameId || gameId === ANY_GAME_SENTINEL) return undefined;
  return gameId;
}

export function getDisplayGameTitle(gameName?: string | null): string {
  const trimmed = (gameName || '').trim();
  return trimmed || ANY_GAME_SHORT_LABEL;
}

export function getDisplayGameWithNote(gameName?: string | null): string {
  const trimmed = (gameName || '').trim();
  if (trimmed) return trimmed;
  return `${ANY_GAME_SHORT_LABEL} — ${ANY_GAME_FLEX_NOTE}`;
}

export function isAnyGameBooking(gameName?: string | null): boolean {
  return !(gameName || '').trim();
}
