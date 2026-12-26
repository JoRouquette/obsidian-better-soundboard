import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '..', 'styles.css'),
  'utf8',
).replace(/\r\n/g, '\n');

/** Body of the top level rule with this selector alone, not as part of a list. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<!,)\\n${escaped} \\{([^}]*)\\}`).exec(CSS)?.[1] ?? '';
}

describe('layout of the sidebar', () => {
  it('keeps the tabs as tall as the other targets under a finger', () => {
    expect(rule('.bsb-sb .bsb-sb-tab')).toMatch(
      /min-height:\s*max\(36px, var\(--bsb-sb-row\)\)\s*;/,
    );
  });

  it('scrolls the mix alone instead of squeezing the list out', () => {
    expect(rule('.view-content.bsb-sb')).toMatch(/overflow:\s*hidden auto\s*;/);
    // A box of its own for the top would shrink under its content and cover the list.
    expect(rule('.bsb-sb .bsb-sb-top')).toMatch(/display:\s*contents\s*;/);
    expect(rule('.bsb-sb .bsb-sb-top > *')).toMatch(/flex-shrink:\s*0\s*;/);
    const mixer = rule('.bsb-sb .bsb-sb-top > .bsb-sb-mixer');
    expect(mixer).toMatch(/flex-shrink:\s*1\s*;/);
    expect(mixer).toMatch(/min-height:\s*var\(--bsb-sb-row\)\s*;/);
    expect(mixer).toMatch(/overflow-y:\s*auto\s*;/);
    const list = rule('.bsb-sb .bsb-sb-list');
    expect(list).toMatch(/flex:\s*1 1 0\s*;/);
    expect(list).toMatch(/min-height:\s*calc\(var\(--bsb-sb-row\) \* 3\)\s*;/);
  });

  it('shows the dice and the stars on any device that has a touch screen', () => {
    const touch =
      /@media \(any-pointer: coarse\) \{\n\s*\.bsb-sb \.bsb-sb-dice,\n\s*\.bsb-sb \.bsb-sb-star:not\(\.is-active\) \{\n\s*opacity: 1;/;
    expect(CSS).toMatch(touch);
    // It has to come after the rule that hides them.
    expect(CSS.search(touch)).toBeGreaterThan(
      CSS.indexOf('@media (hover: hover) {\n  .bsb-sb .bsb-sb-dice,'),
    );
  });
});
