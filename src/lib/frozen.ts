/**
 * The site stands still on Picha's last day. While FROZEN_ON is set:
 * - `now()` is that day everywhere (her age, countdowns, the record);
 * - all ledgers come from src/data/frozen.json, nothing is fetched or written.
 * Set it to undefined to bring the live site back (see CLAUDE.md, "Frozen").
 */
export const FROZEN_ON: string | undefined = '2026-12-27';

/** Noon UTC, so it is the same calendar day nearly everywhere. */
export const now = (): Date => (FROZEN_ON ? new Date(`${FROZEN_ON}T12:00:00Z`) : new Date());
