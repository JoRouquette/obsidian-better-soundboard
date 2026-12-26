/**
 * Fade rules of the sidebar. Pure functions: no DOM, no engine, so each rule
 * can be unit tested.
 */

export interface FadeSettings {
  defaultFadeInMs: number;
  defaultFadeOutMs: number;
  stopAllFadeOutMs: number;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * Fade in applied when a single sound starts. Only ambiences fade in by
 * default: a sound effect must start at once.
 */
export function startFadeInMs(
  isAmbience: boolean,
  settings: Pick<FadeSettings, 'defaultFadeInMs'>,
): number {
  return isAmbience ? nonNegative(settings.defaultFadeInMs) : 0;
}

/** Fade out applied when a single sound is paused, closed or cleared. */
export function singleFadeOutMs(settings: Pick<FadeSettings, 'defaultFadeOutMs'>): number {
  return nonNegative(settings.defaultFadeOutMs);
}

/** Fade out of the Stop all button: short, and set apart from the default fade. */
export function stopAllFadeOutMs(settings: Pick<FadeSettings, 'stopAllFadeOutMs'>): number {
  return nonNegative(settings.stopAllFadeOutMs);
}
