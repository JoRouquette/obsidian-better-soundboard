import { getIconIds, setIcon } from "obsidian";

/** An icon and a visible label inside a button or a title; the caller keeps both to change them. */
export interface IconLabel {
  icon: HTMLElement;
  label: HTMLElement;
}

/** Draws an icon in a span that screen readers skip. */
export function addIcon(host: HTMLElement, name: string): HTMLElement {
  const icon = host.createSpan({
    cls: "bsb-pg-icon",
    attr: { "aria-hidden": "true" },
  });
  swapIcon(icon, name);
  return icon;
}

const warned = new Set<string>();

/** Says once, in the console, that an icon name is not registered: the span would stay empty. */
function warnIfUnknown(name: string): void {
  if (warned.has(name)) return;
  warned.add(name);
  // getIconIds is part of the Obsidian API; the guard keeps a test stub or an older build quiet.
  if (typeof getIconIds !== "function") return;
  if (!getIconIds().includes(name)) {
    console.warn(`Better Soundboard: unknown icon "${name}"`);
  }
}

/** Changes the icon of a span made by `addIcon`; nothing is drawn again when it is the same. */
export function swapIcon(icon: HTMLElement, name: string): void {
  if (icon.dataset.icon === name) return;
  warnIfUnknown(name);
  icon.dataset.icon = name;
  setIcon(icon, name);
}

/** Puts an icon before a visible label. */
export function addIconLabel(
  host: HTMLElement,
  name: string,
  text: string,
): IconLabel {
  const icon = addIcon(host, name);
  const label = host.createSpan({ cls: "bsb-pg-label", text });
  return { icon, label };
}

/** A heading with an icon before its text. */
export function addHeading(
  host: HTMLElement,
  level: "h2" | "h3",
  name: string,
  text: string,
  cls?: string,
): HTMLElement {
  const heading = host.createEl(level, {
    cls: cls === undefined ? "bsb-pg-title" : ["bsb-pg-title", cls],
  });
  addIconLabel(heading, name, text);
  return heading;
}

/**
 * A help text that stays folded until the user opens it. The paragraph keeps
 * its id, so a field can still point to it with aria-describedby: a screen
 * reader reads it even while it is folded.
 */
export function addHelp(
  host: HTMLElement,
  summary: string,
  text: string,
  id?: string,
): HTMLElement {
  const details = host.createEl("details", { cls: "bsb-pg-help" });
  addIconLabel(details.createEl("summary"), "info", summary);
  return details.createEl("p", {
    cls: "bsb-pg-help-text",
    text,
    ...(id === undefined ? {} : { attr: { id } }),
  });
}
