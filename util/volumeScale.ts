import { tr } from "../i18n";
import { clamp01 } from "./bands";

/** The sliders of the page run from 0 to 100; the stored volume stays between 0 and 1, on a linear curve. */
export const VOLUME_MIN = 0;
export const VOLUME_MAX = 100;
export const VOLUME_STEP = 1;
/** The graduations drawn under a slider. */
export const VOLUME_MARKS: readonly number[] = [0, 25, 50, 75, 100];

/** A number brought to a whole percentage between 0 and 100; an unreadable number gives 0. */
export function clampPercent(value: number): number {
  if (Number.isNaN(value)) return VOLUME_MIN;
  return Math.min(VOLUME_MAX, Math.max(VOLUME_MIN, Math.round(value)));
}

/**
 * A stored volume (0 to 1) as a whole percentage for a slider. A volume above
 * 0 never reads as 0: a sound that can be heard is not "Muted".
 */
export function volumeToPercent(volume: number): number {
  if (volume === Number.POSITIVE_INFINITY) return VOLUME_MAX;
  const percent = clampPercent(clamp01(volume, 0) * 100);
  return volume > 0 ? Math.max(1, percent) : percent;
}

/** A percentage of a slider as a stored volume, between 0 and 1. */
export function percentToVolume(percent: number): number {
  return clampPercent(percent) / 100;
}

/** What a slider says about its value: "Muted" at 0, "N %" otherwise. */
export function volumeLabel(percent: number): string {
  const whole = clampPercent(percent);
  return whole === VOLUME_MIN ? tr("volume.muted") : `${whole} %`;
}

const NUMBER_FIELD = /^([+-]?\d+(?:[.,]\d+)?)\s*%?$/;

/**
 * What the user typed in the number field: "50", "50 %", "7,5". A whole
 * percentage within the bounds, or undefined when the text cannot be read.
 */
export function parsePercentInput(text: string): number | undefined {
  const match = NUMBER_FIELD.exec(text.trim());
  if (match === null) return undefined;
  return clampPercent(Number(match[1].replace(",", ".")));
}

export type FieldDecision =
  { action: "keep" } | { action: "set"; percent: number };

/**
 * What to do with the text typed in the number field: keep the current value
 * when the text cannot be read or says the same, otherwise set the bounded one.
 */
export function resolveFieldInput(
  currentPercent: number,
  raw: string,
): FieldDecision {
  const parsed = parsePercentInput(raw);
  if (parsed === undefined || parsed === clampPercent(currentPercent)) {
    return { action: "keep" };
  }
  return { action: "set", percent: parsed };
}
