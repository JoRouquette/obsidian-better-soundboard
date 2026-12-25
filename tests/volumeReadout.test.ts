import { describe, expect, it } from "vitest";
import { showVolume } from "../ui/sidebar/volumeReadout";

function fakes(value: string) {
  const attrs: Record<string, string> = {};
  const input = {
    value,
    setAttribute: (name: string, v: string) => {
      attrs[name] = v;
    },
  };
  return { input, output: { textContent: "" as string | null }, attrs };
}

describe("volume readout of the sidebar", () => {
  it.each([
    ["1", "100 %"],
    ["0.35", "35 %"],
    ["0.004", "1 %"],
  ])("shows the value %s as %s", (value, text) => {
    const { input, output, attrs } = fakes(value);
    showVolume(input, output);
    expect(output.textContent).toBe(text);
    expect(attrs["aria-valuetext"]).toBe(text);
  });

  it("says that a volume of 0 is muted", () => {
    const { input, output } = fakes("0");
    showVolume(input, output);
    expect(output.textContent).toBe("Muted");
  });
});
