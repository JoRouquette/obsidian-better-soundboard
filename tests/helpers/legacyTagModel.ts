/**
 * The tag rules of 3.1.3, frozen as they were before the lot of the bands. They are the oracle of the
 * migration test: a sound must behave and sound the same after the migration as this model says.
 * Never edit it to follow the code: it describes the old data.json (schema 2).
 */

export type OldType = "ambience" | "music" | "effect";

export interface OldTag {
  id: string;
  name: string;
  type: OldType;
  volume: number;
}

export interface OldSound {
  volume?: number;
  tags?: string[];
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;

/** The first tag of the sound that still exists. */
export function oldPrincipal(
  sound: OldSound,
  tags: readonly OldTag[],
): OldTag | undefined {
  for (const id of sound.tags ?? []) {
    const tag = tags.find((candidate) => candidate.id === id);
    if (tag) return tag;
  }
  return undefined;
}

/** Behaviour of the sound: the type of its main tag, an effect without tag. */
export function oldType(sound: OldSound, tags: readonly OldTag[]): OldType {
  return oldPrincipal(sound, tags)?.type ?? "effect";
}

/** Volume sent to the engine: the volume of the sound times the volume of its main tag. */
export function oldEffectiveVolume(
  sound: OldSound,
  tags: readonly OldTag[],
): number {
  return clamp01(sound.volume ?? 1) * (oldPrincipal(sound, tags)?.volume ?? 1);
}
