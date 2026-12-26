/**
 * Remaining time of a sound that does not loop. Pure module.
 */

/** Seconds left, never below zero; null when the length is not known. */
export function remainingSeconds(elapsed: number, duration: number): number | null {
  if (!Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0) return null;
  return Math.max(0, duration - Math.max(0, elapsed));
}

/** "m:ss", rounded up so the display never reaches 0:00 before the sound ends. */
export function formatRemaining(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}
