/**
 * What the page says about a sound file. Pure module (no Obsidian API).
 * The units come from Intl, so each language writes them its own way.
 */

function withUnit(value: number, unit: string, digits: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: digits,
  }).format(value);
}

/** A file size in kB below one MB, in MB above. Empty when the size is unknown. */
export function formatSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return bytes < 999_500
    ? withUnit(Math.max(1, bytes / 1000), 'kilobyte', 0, locale)
    : withUnit(bytes / 1_000_000, 'megabyte', 1, locale);
}

/** The mean bit rate, from the whole file: an estimate, headers and pictures count too. */
export function formatBitrate(bytes: number, seconds: number, locale: string): string {
  if (!(bytes > 0) || !(seconds > 0) || !Number.isFinite(bytes / seconds)) return '';
  return withUnit((bytes * 8) / seconds / 1000, 'kilobit-per-second', 0, locale);
}

/** The day the file was last changed. Empty when the date is unknown. */
export function formatDay(time: number, locale: string): string {
  if (!Number.isFinite(time) || time <= 0) return '';
  return new Date(time).toLocaleDateString(locale);
}
