/**
 * Rules of the global controls of the sidebar: pause or resume everything,
 * temporary volume duck and lock. Pure functions: no DOM, no engine, so each
 * rule can be unit tested.
 */

export type GlobalState = "none" | "playing" | "paused" | "mixed";
export type PauseAction = "pause" | "resume" | "none";
export type PauseStep = "pause-fade" | "pause-now" | "resume-fade" | "ignore" | "none";

export interface PauseClick {
  action: "pause" | "resume";
  /** Time of the click, in milliseconds. */
  at: number;
}

/** Two clicks closer than this are a double click. */
export const EMERGENCY_WINDOW_MS = 400;
/** Duration of the master volume ramp when the duck is switched. */
export const DUCK_RAMP_MS = 300;

/** The window of a double click lasts at least as long as the fade it can cut. */
export function emergencyWindowMs(fadeMs: number): number {
  const fade = Number.isFinite(fadeMs) ? Math.max(0, fadeMs) : 0;
  return Math.max(EMERGENCY_WINDOW_MS, fade);
}

/** What the pause button does for the state of the engine. */
export function globalPauseAction(state: GlobalState): PauseAction {
  if (state === "none") return "none";
  return state === "paused" ? "resume" : "pause";
}

/**
 * `windowMs` is how long a second click on Pause can still cut the fade. The
 * clicks that would undo a double click are ignored for `ignoreWindowMs` only.
 *
 * Step run by a click on the pause button. A second click on Pause during the
 * fade cuts the sound at once (emergency stop). The click that follows a
 * Pause or a Resume inside the window is ignored: a double click must never
 * undo itself.
 */
export function nextPauseStep(
  state: GlobalState,
  last: PauseClick | undefined,
  now: number,
  windowMs: number = EMERGENCY_WINDOW_MS,
  ignoreWindowMs: number = EMERGENCY_WINDOW_MS,
): PauseStep {
  const action = globalPauseAction(state);
  if (action === "none") return "none";

  const elapsed = last === undefined ? Number.POSITIVE_INFINITY : now - last.at;
  const cutRecent = elapsed >= 0 && elapsed <= windowMs;
  const ignoreRecent = elapsed >= 0 && elapsed <= ignoreWindowMs;

  if (action === "resume") {
    return ignoreRecent && last?.action === "pause" ? "ignore" : "resume-fade";
  }
  if (cutRecent && last?.action === "pause") return "pause-now";
  if (ignoreRecent && last?.action === "resume") return "ignore";
  return "pause-fade";
}

function unit(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/** Volume sent to the engine: the master volume, lowered while the duck is on. */
export function effectiveMasterVolume(
  master: number,
  duckActive: boolean,
  duckLevel: number,
): number {
  const base = unit(master, 1);
  return duckActive ? base * unit(duckLevel, 1) : base;
}

export type SidebarAction = "stop-all" | "clear" | "close" | "pause" | "loop" | "volume" | "duck";

const LOCKED_ACTIONS: ReadonlySet<SidebarAction> = new Set<SidebarAction>([
  "stop-all",
  "clear",
  "close",
]);

/** The lock only blocks the buttons that cut or remove sounds. */
export function isBlockedByLock(action: SidebarAction, locked: boolean): boolean {
  return locked && LOCKED_ACTIONS.has(action);
}
