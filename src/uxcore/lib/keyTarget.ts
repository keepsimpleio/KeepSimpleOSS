// The Copilot's own mount, from widget/src/main.tsx.
const KEYS_BELONG_ELSEWHERE = [
  '#ask-ux-core-mount',
  'textarea',
  'select',
  '[contenteditable="true"]',
  'input:not([type="radio"]):not([type="checkbox"]):not([type="button"])',
].join(',');

/**
 * True when a key was pressed in a text field or in the Copilot, so a shortcut
 * listening on the whole page must leave it alone.
 */
export const isKeyForAnotherControl = (event: { target?: unknown }): boolean =>
  event.target instanceof Element &&
  !!event.target.closest(KEYS_BELONG_ELSEWHERE);
