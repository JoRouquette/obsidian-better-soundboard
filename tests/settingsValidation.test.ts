import { describe, expect, it } from "vitest";
import {
  fieldIsActive,
  normalizeVaultPath,
  parseFolderList,
  validateExternalPath,
  validateExtensions,
  validateFadeMs,
  validateVaultFolder,
} from "../util/settingsValidation";

describe("validateFadeMs", () => {
  it.each([
    ["0", 0],
    ["1", 1],
    ["3000", 3000],
    ["30000", 30000],
    [" 5 ", 5],
    ["007", 7],
  ])("accepts %j", (input, value) => {
    expect(validateFadeMs(input)).toEqual({ ok: true, value });
  });

  it.each([
    "",
    "   ",
    "-1",
    "-0",
    "+5",
    "12.5",
    "1e3",
    "1,5",
    "abc",
    "5 ms",
    "Infinity",
    "NaN",
    "0x10",
    "１２",
  ])("refuses %j with a message", (input) => {
    const check = validateFadeMs(input);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.message.length).toBeGreaterThan(10);
  });

  it("refuses 30 001 and says the limit", () => {
    expect(validateFadeMs("30001")).toEqual({
      ok: false,
      message: "At most 30 000 ms (30 seconds).",
    });
    expect(validateFadeMs("1000000000").ok).toBe(false);
  });

  it("tells an empty field from a wrong one", () => {
    const empty = validateFadeMs("");
    const wrong = validateFadeMs("abc");
    expect(!empty.ok && !wrong.ok && empty.message !== wrong.message).toBe(
      true,
    );
  });
});

describe("validateExtensions", () => {
  it.each([
    ["mp3", ["mp3"]],
    ["mp3, ogg, wav", ["mp3", "ogg", "wav"]],
    [".MP3 .Ogg", ["mp3", "ogg"]],
    ["mp3;ogg", ["mp3", "ogg"]],
    ["mp3,mp3, MP3", ["mp3"]],
    [" , mp3 ,, ", ["mp3"]],
    ["..flac", ["flac"]],
    ["m4a", ["m4a"]],
  ])("reads %j", (input, value) => {
    expect(validateExtensions(input)).toEqual({ ok: true, value });
  });

  it.each(["", "   ", ",", " , ; "])("refuses %j: none typed", (input) => {
    expect(validateExtensions(input)).toEqual({
      ok: false,
      message: "Type at least one extension, for example mp3, ogg.",
    });
  });

  it.each(["mp3, a/b", "mp 3x!", "*.mp3", "mp3, abcdefghijk"])(
    "refuses %j: a wrong one",
    (input) => {
      expect(validateExtensions(input).ok).toBe(false);
    },
  );

  it("names the wrong extension", () => {
    const check = validateExtensions("mp3, a/b");
    expect(!check.ok && check.message).toContain("a/b");
  });
});

describe("parseFolderList", () => {
  it.each([
    ["", []],
    ["  ", []],
    ["A", ["A"]],
    ["A, B ,C", ["A", "B", "C"]],
    ["A,,B, A", ["A", "B"]],
  ])("reads %j", (input, value) => {
    expect(parseFolderList(input)).toEqual({ ok: true, value });
  });
});

describe("normalizeVaultPath", () => {
  it.each([
    ["Soundbar", "Soundbar"],
    ["  Soundbar/ ", "Soundbar"],
    ["Soundbar\\Music", "Soundbar/Music"],
    ["A//B", "A/B"],
    ["/A/", "A"],
    ["", ""],
  ])("%j gives %j", (input, output) => {
    expect(normalizeVaultPath(input)).toBe(output);
  });
});

describe("validateVaultFolder", () => {
  const folders = new Set(["Soundbar", "Soundbar/Music"]);
  const exists = (path: string) => folders.has(path);

  it("accepts a folder that exists, in its normalised form", () => {
    expect(validateVaultFolder(" Soundbar\\Music/ ", exists, false)).toEqual({
      ok: true,
      value: "Soundbar/Music",
    });
  });

  it("accepts an empty value only when it is allowed", () => {
    expect(validateVaultFolder("  ", exists, true)).toEqual({
      ok: true,
      value: "",
    });
    expect(validateVaultFolder("", exists, false).ok).toBe(false);
  });

  it("says when the folder does not exist, by its normalised name", () => {
    expect(validateVaultFolder("Nope/", exists, true)).toEqual({
      ok: false,
      message: "There is no folder “Nope” in this vault.",
    });
  });

  it.each(["C:\\Sounds", "d:/x", "/Soundbar", "\\Soundbar"])(
    "refuses %j: it points outside the vault",
    (input) => {
      const check = validateVaultFolder(input, () => true, true);
      expect(check.ok).toBe(false);
      if (!check.ok) expect(check.message).toContain("inside the vault");
    },
  );

  it.each(["../Soundbar", "Soundbar/../x", "a\\..\\b"])(
    "refuses %j: it climbs up",
    (input) => {
      expect(validateVaultFolder(input, () => true, true)).toEqual({
        ok: false,
        message: "A folder path cannot contain “..”.",
      });
    },
  );

  it("does not take a name with dots for a climb", () => {
    expect(validateVaultFolder("a..b", () => true, true).ok).toBe(true);
  });
});

describe("validateExternalPath", () => {
  it.each([
    ["", ""],
    ["   ", ""],
    ["D:\\TTRPG Audio", "D:\\TTRPG Audio"],
    ["d:/audio", "d:/audio"],
    ["\\\\server\\share\\sounds", "\\\\server\\share\\sounds"],
    ["/home/me/sounds", "/home/me/sounds"],
    ["  /srv/audio  ", "/srv/audio"],
  ])("accepts %j", (input, value) => {
    expect(validateExternalPath(input)).toEqual({ ok: true, value });
  });

  it.each(["/", "C:\\", "d:/", "D:", "//", "D:\\a\\..\\b", "/a/../b"])(
    "refuses %j: a disk root or a climb",
    (input) => {
      expect(validateExternalPath(input).ok).toBe(false);
    },
  );

  it.each(["sounds", "./sounds", "..\\sounds", "~/sounds", "a\tb"])(
    "refuses %j",
    (input) => {
      expect(validateExternalPath(input).ok).toBe(false);
    },
  );

  it("names the control character problem", () => {
    const check = validateExternalPath("/a\nb");
    expect(!check.ok && check.message).toContain("control character");
  });
});

describe("fieldIsActive", () => {
  const vault = {
    soundLibraryLocation: "vault",
    thumbnailFolderEnabled: false,
  } as const;
  const external = {
    soundLibraryLocation: "external",
    thumbnailFolderEnabled: true,
  } as const;

  it("checks the root folder only for a library in the vault", () => {
    expect(fieldIsActive("rootFolder", vault)).toBe(true);
    expect(fieldIsActive("rootFolder", external)).toBe(false);
  });

  it("checks the external folder only for an external library", () => {
    expect(fieldIsActive("externalSoundFolderPath", vault)).toBe(false);
    expect(fieldIsActive("externalSoundFolderPath", external)).toBe(true);
  });

  it("checks the thumbnail folder only when thumbnails use it", () => {
    expect(fieldIsActive("thumbnailFolderPath", vault)).toBe(false);
    expect(fieldIsActive("thumbnailFolderPath", external)).toBe(true);
  });

  it.each([
    "defaultFadeInMs",
    "defaultFadeOutMs",
    "stopAllFadeOutMs",
    "extensions",
    "folders",
  ] as const)("always checks %s", (key) => {
    expect(fieldIsActive(key, vault)).toBe(true);
    expect(fieldIsActive(key, external)).toBe(true);
  });
});
