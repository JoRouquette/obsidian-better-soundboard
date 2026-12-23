/**
 * Note buttons are markdown links whose address starts with `bsb-sound:` or
 * `bsb-exclusive-sound:`. Obsidian does not follow those addresses when a
 * sound is renamed, so the plugin rewrites them itself. Only the links that
 * name exactly the renamed file are touched.
 */

const SCHEME = /bsb-(?:exclusive-)?sound:/g;
const OPENERS = new Set(["(", "<"]);
const TERMINATORS = new Set([")", ">", '"', "'"]);

type Encode = (path: string) => string;

const encodeSegments: Encode = (path) =>
  path.split("/").map(encodeURIComponent).join("/");

/** The ways a path can be written in a link: as is, or percent-encoded. */
const FORMS: readonly Encode[] = [
  (path) => path,
  (path) => encodeURI(path),
  encodeSegments,
];

function endsHere(text: string, index: number): boolean {
  if (index >= text.length) return true;
  const char = text[index];
  return TERMINATORS.has(char) || /\s/.test(char);
}

interface Hit {
  /** Where the scheme starts, and where the path starts and ends. */
  scheme: number;
  start: number;
  end: number;
  encode: Encode;
  /** Written as is, outside angle brackets: a space or a bracket would end the link. */
  bare: boolean;
}

function findHits(text: string, path: string): Hit[] {
  const hits: Hit[] = [];
  for (const match of text.matchAll(SCHEME)) {
    const at = match.index;
    if (at === 0 || !OPENERS.has(text[at - 1])) continue;
    let start = at + match[0].length;
    while (text[start] === "/") start++;
    for (const encode of FORMS) {
      const candidate = encode(path);
      if (
        text.startsWith(candidate, start) &&
        endsHere(text, start + candidate.length)
      ) {
        hits.push({
          scheme: at,
          start,
          end: start + candidate.length,
          encode,
          bare: encode === FORMS[0] && text[at - 1] !== "<",
        });
        break;
      }
    }
  }
  return hits;
}

/** Number of note buttons that point to the sound. */
export function countNoteLinks(text: string, path: string): number {
  return findHits(text, path).length;
}

/**
 * Points every note button of the sound to its new path. A link keeps the
 * way it was written (as is, in angle brackets or percent-encoded), its leading
 * slash and its title. Nothing else in the text changes.
 */
export function rewriteNoteLinks(
  text: string,
  oldPath: string,
  newPath: string,
): { text: string; count: number } {
  const hits = findHits(text, oldPath);
  if (hits.length === 0) return { text, count: 0 };
  // A bare link whose new path holds a space or a bracket gets angle brackets.
  const needsBrackets = /[\s()]/.test(newPath);
  let out = "";
  let cursor = 0;
  for (const hit of hits) {
    if (hit.bare && needsBrackets) {
      out +=
        text.slice(cursor, hit.scheme) +
        "<" +
        text.slice(hit.scheme, hit.start) +
        newPath +
        ">";
    } else {
      out += text.slice(cursor, hit.start) + hit.encode(newPath);
    }
    cursor = hit.end;
  }
  out += text.slice(cursor);
  return { text: out, count: hits.length };
}
