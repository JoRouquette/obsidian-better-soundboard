/**
 * Icons that ship with the plugin, so that they show whatever icon set the Obsidian
 * version has. Each one is drawn in a 100 by 100 box, as the Obsidian API expects.
 */
export const SORT_ASC_ICON = 'bsb-sort-asc';
export const SORT_DESC_ICON = 'bsb-sort-desc';

const STROKE =
  'fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"';

export const ICON_SVGS: Readonly<Record<string, string>> = {
  // An arrow pointing down, then A above Z.
  [SORT_ASC_ICON]:
    `<g ${STROKE}>` +
    '<path d="M22 14v72M7 68l15 18 15-18"/>' +
    '<path d="M55 42l14-32 14 32M60 30h18"/>' +
    '<path d="M55 62h28L55 90h28"/>' +
    '</g>',
  // An arrow pointing up, then Z above A.
  [SORT_DESC_ICON]:
    `<g ${STROKE}>` +
    '<path d="M22 86V14M7 32l15-18 15 18"/>' +
    '<path d="M55 10h28L55 38h28"/>' +
    '<path d="M55 90l14-32 14 32M60 78h18"/>' +
    '</g>',
};
