import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The setup page is a flex column that scrolls. A child that may shrink and hides its overflow (the
// tab bar) is crushed as soon as the content is taller than the pane, and the tabs are cut.
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'styles.css'), 'utf8');

describe('layout of the setup page', () => {
  it('never shrinks the direct children of the scrolling column', () => {
    const rule = /\n\.bsb-pg > \* \{([^}]*)\}/.exec(CSS);
    expect(rule?.[1]).toMatch(/flex-shrink:\s*0\s*;/);
  });

  it('leaves no strip above the tab bar, whatever padding Obsidian gives the view', () => {
    const rule = /\n\.workspace-leaf-content \.view-content\.bsb-pg \{([^}]*)\}/.exec(CSS);
    expect(rule?.[1]).toMatch(/padding-top:\s*0\s*;/);
  });

  it('keeps room under the last controls, above a bar at the bottom of the window', () => {
    const rule = /\n\.workspace-leaf-content \.view-content\.bsb-pg \{([^}]*)\}/.exec(CSS);
    expect(rule?.[1]).toMatch(/padding-bottom:\s*calc\([^;]*--bsb-bottom-inset/);
    expect(rule?.[1]).toMatch(/box-sizing:\s*border-box\s*;/);
  });
});
