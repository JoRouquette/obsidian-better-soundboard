/**
 * Keyboard moves in the tree of the Library panel. Pure module: it says what
 * a key does, the panel does it.
 */

export interface NavRow {
  path: string;
  kind: "folder" | "file";
  parent: string | null;
  /** Folders only. */
  open: boolean;
}

export type NavAction =
  | { type: "focus"; path: string }
  | { type: "open"; path: string }
  | { type: "close"; path: string }
  | { type: "toggle"; path: string }
  | { type: "preview"; path: string };

function focusAt(rows: readonly NavRow[], index: number): NavAction | null {
  const row = rows[index];
  return row ? { type: "focus", path: row.path } : null;
}

/**
 * What a key does on the row `current`. Null when the key does nothing there.
 * Selection follows the focus, so a move is only a focus. Enter opens or
 * closes a folder and previews a sound; Space does nothing.
 */
export function navigate(
  rows: readonly NavRow[],
  current: string | undefined,
  key: string,
): NavAction | null {
  if (rows.length === 0) return null;
  const index = rows.findIndex((row) => row.path === current);
  const row = index >= 0 ? rows[index] : undefined;

  if (!row) {
    if (key === "ArrowDown" || key === "ArrowUp" || key === "Home")
      return focusAt(rows, 0);
    if (key === "End") return focusAt(rows, rows.length - 1);
    return null;
  }

  switch (key) {
    case "ArrowDown":
      return index < rows.length - 1 ? focusAt(rows, index + 1) : null;
    case "ArrowUp":
      return index > 0 ? focusAt(rows, index - 1) : null;
    case "Home":
      return index > 0 ? focusAt(rows, 0) : null;
    case "End":
      return index < rows.length - 1 ? focusAt(rows, rows.length - 1) : null;
    case "ArrowRight": {
      if (row.kind !== "folder") return null;
      if (!row.open) return { type: "open", path: row.path };
      const child = rows[index + 1];
      return child && child.parent === row.path
        ? { type: "focus", path: child.path }
        : null;
    }
    case "ArrowLeft": {
      if (row.kind === "folder" && row.open)
        return { type: "close", path: row.path };
      const parent = row.parent;
      if (parent === null) return null;
      return rows.some((candidate) => candidate.path === parent)
        ? { type: "focus", path: parent }
        : null;
    }
    case "Enter":
      return {
        type: row.kind === "folder" ? "toggle" : "preview",
        path: row.path,
      };
    default:
      return null;
  }
}

/** The one row that is a Tab stop: the selected one when it is listed, else the first. */
export function focusTarget(
  rows: readonly NavRow[],
  selected: string | undefined,
): string | undefined {
  if (selected !== undefined && rows.some((row) => row.path === selected))
    return selected;
  return rows[0]?.path;
}
