import { volumeLabel, volumeToPercent } from "../../util/volumeScale";

/** What a sidebar slider says about its value: the number beside it and the text for a screen reader. */
export function showVolume(
  input: { value: string; setAttribute(name: string, value: string): void },
  output: { textContent: string | null },
): void {
  const text = volumeLabel(volumeToPercent(Number(input.value)));
  output.textContent = text;
  input.setAttribute("aria-valuetext", text);
}

/** Puts the value of a volume slider right after it, and keeps it up to date while it moves. */
export function addVolumeReadout(input: HTMLInputElement): void {
  const output = input.ownerDocument.createElement("span");
  output.className = "bsb-sb-volume-value";
  output.setAttribute("aria-hidden", "true");
  input.after(output);
  showVolume(input, output);
  input.addEventListener("input", () => showVolume(input, output));
}

/** Rewrites the values after a slider was moved by the code, which fires no input event. */
export function refreshVolumeReadouts(host: HTMLElement): void {
  for (const output of Array.from(
    host.querySelectorAll<HTMLElement>(".bsb-sb-volume-value"),
  )) {
    const input = output.previousElementSibling as HTMLInputElement | null;
    if (input) showVolume(input, output);
  }
}
