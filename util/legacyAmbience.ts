/**
 * Sounds that lived under an "Ambience" folder used to behave as ambiences because
 * of their folder. That rule was replaced by tags: this migration gives those
 * sounds an "Ambience" tag once, so their behaviour does not change on update.
 * Pure module (no Obsidian API).
 */

import type { SoundTag } from "./soundTags";

export const AMBIENCE_TAG_NAME = "Ambience";

/** The global ambience volume the settings used to hold; kept in a saved file as an unknown key. */
export function legacyAmbienceVolume(settings: unknown): unknown {
  return typeof settings === "object" && settings !== null
    ? (settings as Record<string, unknown>)["ambienceVolume"]
    : undefined;
}

/** The old folder rule: any folder of the path is named "ambience". */
export function isLegacyAmbiencePath(path: string): boolean {
  return path.toLowerCase().replace(/\\/g, "/").split("/").slice(0, -1).includes("ambience");
}

interface TaggedPref {
  tags?: string[];
}

export interface AmbienceMigration<P extends TaggedPref> {
  tags: SoundTag[];
  prefs: Record<string, P>;
  /** Sounds that received the tag. */
  tagged: number;
}

function clampVolume(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
}

function newId(tags: readonly SoundTag[]): string {
  const used = new Set(tags.map((tag) => tag.id));
  let n = tags.length + 1;
  while (used.has(`tag-${n}`)) n++;
  return `tag-${n}`;
}

/**
 * Tags the sounds under an "Ambience" folder that carry no tag yet. The tag is
 * created with the old global ambience volume; a tag already named "Ambience" is reused.
 * Nothing is created when no sound lives under such a folder.
 */
export function migrateAmbienceFolders<P extends TaggedPref>(input: {
  tags: readonly SoundTag[];
  prefs: Record<string, P>;
  paths: readonly string[];
  keyOf: (path: string) => string;
  volume: unknown;
}): AmbienceMigration<P> {
  const { tags, prefs, paths, keyOf } = input;
  const targets = paths.filter(
    (path) => isLegacyAmbiencePath(path) && (prefs[keyOf(path)]?.tags ?? []).length === 0,
  );
  if (targets.length === 0) return { tags: [...tags], prefs, tagged: 0 };

  let outTags = [...tags];
  // Only a tag of the ambience type is reused: another type would change the behaviour.
  let tag = outTags.find(
    (candidate) =>
      candidate.type === "ambience" && candidate.name.toLowerCase() === AMBIENCE_TAG_NAME.toLowerCase(),
  );
  if (!tag) {
    const taken = outTags.some((candidate) => candidate.name.toLowerCase() === AMBIENCE_TAG_NAME.toLowerCase());
    tag = {
      id: newId(outTags),
      name: taken ? `${AMBIENCE_TAG_NAME} (folders)` : AMBIENCE_TAG_NAME,
      type: "ambience",
      volume: clampVolume(input.volume),
    };
    outTags = [...outTags, tag];
  }
  const tagId = tag.id;

  const outPrefs: Record<string, P> = { ...prefs };
  let tagged = 0;
  for (const path of targets) {
    const key = keyOf(path);
    if (outPrefs[key]?.tags && outPrefs[key].tags.length > 0) continue;
    outPrefs[key] = { ...(outPrefs[key] ?? ({} as P)), tags: [tagId] };
    tagged++;
  }
  return { tags: outTags, prefs: outPrefs, tagged };
}
