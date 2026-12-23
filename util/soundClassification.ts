import { DEFAULT_BAND_NAMES, type UserBand, type SoundBands } from "./bands";
import { isTagType, type TagType } from "./soundTags";

export interface BandOption<T extends string> {
  value: T;
  label: string;
}

const DEFAULT_ORDER: readonly TagType[] = ["effect", "ambience", "music"];

/** A value read from a list: one of the three default bands, or no band. */
export function parseDefaultBand(raw: string | undefined): TagType | undefined {
  return isTagType(raw) ? raw : undefined;
}

/** What the two lists of a sound offer. The value of "None" is the empty string. */
export function bandOptions(userBands: readonly UserBand[]): {
  defaults: BandOption<TagType>[];
  overwrites: BandOption<string>[];
} {
  return {
    defaults: DEFAULT_ORDER.map((value) => ({
      value,
      label: DEFAULT_BAND_NAMES[value],
    })),
    overwrites: [
      { value: "", label: "None" },
      ...userBands.map((band) => ({ value: band.id, label: band.name })),
    ],
  };
}

/** The default effect band is stored as nothing; an overwrite that no band matches is dropped. */
export function normalizeClassification(
  input: SoundBands,
  userBands: readonly UserBand[],
): SoundBands {
  const band = input.band === "effect" ? undefined : input.band;
  const overwrite =
    input.overwrite &&
    userBands.some((candidate) => candidate.id === input.overwrite)
      ? input.overwrite
      : undefined;
  return { band, overwrite };
}

/** Help text under the lists: what the overwrite does, or that its band is gone. */
export function classificationHelp(
  overwrite: string | undefined,
  userBands: readonly UserBand[],
): string {
  if (!overwrite) return "";
  const band = userBands.find((candidate) => candidate.id === overwrite);
  if (!band) {
    return "This overwrite band no longer exists: the default band applies.";
  }
  return `The band ${band.name} replaces the default band for the behaviour and the volume of this sound.`;
}
