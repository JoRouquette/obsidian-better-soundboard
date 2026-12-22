/** The four sides of a box, in the same unit (the browser gives pixels). */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * How far a bar at the bottom of the window covers the bottom of a panel, in whole pixels.
 * Zero when there is no bar, when the bar is hidden (an empty box), when it sits beside or
 * above the panel, when it ends above the bottom of the panel, or when it only touches it.
 * Never more than the panel is tall.
 */
export function bottomInset(panel: Box, bar: Box | null): number {
  if (!bar) return 0;
  const sharedWidth = Math.min(panel.right, bar.right) - Math.max(panel.left, bar.left);
  if (sharedWidth <= 0) return 0;
  if (bar.bottom <= panel.top) return 0;
  if (bar.bottom < panel.bottom) return 0;
  const covered = panel.bottom - bar.top;
  if (covered <= 0) return 0;
  const inset = Math.ceil(Math.min(covered, panel.bottom - panel.top));
  return Number.isFinite(inset) ? inset : 0;
}
