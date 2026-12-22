/**
 * A web address typed into a note as plain text, read one way by the dialog
 * and by the book's own page. No DOM here: the page is built on the server.
 */

export function descriptionLinkHref(value: string): string | null {
  try {
    const href = /^www\./i.test(value) ? `https://${value}` : value;
    const url = new URL(href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export const BARE_ADDRESS = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

/** The address without the punctuation of the sentence around it. */
export function trimAddress(match: string): string {
  let label = match.replace(/[.,!?;:]+$/, '');
  while (/[)\]}]$/.test(label)) {
    const end = label.slice(-1);
    const start = { ')': '(', ']': '[', '}': '{' }[end];
    if (label.split(end).length <= label.split(start).length) break;
    label = label.slice(0, -1);
  }
  return label;
}
