/**
 * A note, rendered on the server.
 *
 * The dialog renders notes through DOMPurify, which the page bundle carries
 * for the browser; the same call inside a server render reaches for `document`
 * and takes the whole page down with it. This is the same reading, built the
 * other way round: the note is cut into tags and text, the text is escaped,
 * and only the tags the note dialect allows (`src/lib/library/richText.ts`)
 * are written back, without any attribute the owner put on them. Nothing else
 * can survive that, whatever the note holds, so an owner cannot put a script
 * on their own public page.
 */

import {
  BARE_ADDRESS,
  descriptionLinkHref,
  trimAddress,
} from '@lib/library/bareLinks';

// The note dialect, as `EDITOR_TAGS` in richText.ts has it, less the anchor,
// which is rebuilt below with its address checked, and the break, which has no
// closing half. Kept equal to that list so the dialog and this page never read
// one note two ways.
const PAIRED_TAGS = ['p', 'strong', 'em', 's', 'b', 'i', 'strike', 'del'];

// Provider markup outside the dialect. The tag goes, its line break stays.
const BLOCK_TAGS =
  /^(div|ul|ol|li|h[1-6]|blockquote|section|article|table|tr)$/;

const TOKEN =
  /<(\/?)([a-z][a-z0-9]*)\b((?:[^<>"']|"[^"<>]*"|'[^'<>]*')*)>|[^<]+|</gi;

const escapeAttribute = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// The editor stores its text already escaped, so an entity is kept as it is
// and only a bare ampersand is escaped.
const escapeText = (value: string) =>
  value
    .replace(/&(?!(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const anchorTo = (href: string) =>
  `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">`;

/** Text with the addresses typed into it made into links, as the dialog does. */
const linkText = (value: string): string =>
  value
    // An escaped bracket, quote or space ends an address as a bare one does.
    .split(/(&(?:lt|gt|quot|nbsp|#39|#160);)/i)
    .map((part, index) => {
      if (index % 2) return part;
      let out = '';
      let cursor = 0;
      for (const match of Array.from(part.matchAll(BARE_ADDRESS))) {
        const label = trimAddress(match[0].replace(/&amp;/gi, '&'));
        const href = descriptionLinkHref(label);
        if (!href) continue;
        out += escapeText(part.slice(cursor, match.index));
        out += `${anchorTo(href)}${escapeAttribute(label)}</a>`;
        out += escapeText(match[0].replace(/&amp;/gi, '&').slice(label.length));
        cursor = match.index + match[0].length;
      }
      return out + escapeText(part.slice(cursor));
    })
    .join('');

/** Only a web address, and only one a browser would follow to another page. */
const safeHref = (attributes: string): string | null => {
  const match = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/i.exec(
    attributes,
  );
  const href = (match?.[1] ?? match?.[2] ?? match?.[3] ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

  if (!/^https?:\/\//i.test(href)) return null;

  try {
    return new URL(href).toString();
  } catch {
    return null;
  }
};

export function noteToSafeHtml(value?: string | null): string {
  const source = String(value ?? '').trim();

  if (!source) return '';

  let hadMarkup = false;
  // Tags still waiting for their closing half, so the page never receives an
  // unclosed one or a stray end.
  const open: string[] = [];

  const closeThrough = (name: string): string => {
    if (!open.includes(name)) return '';
    let out = '';
    let closed: string | undefined;
    do {
      closed = open.pop();
      out += `</${closed}>`;
    } while (closed !== name);
    return out;
  };

  const html = source.replace(
    TOKEN,
    (token, slash?: string, rawName?: string, attributes = '') => {
      if (!rawName) {
        return open.includes('a') ? escapeText(token) : linkText(token);
      }

      const name = rawName.toLowerCase();

      if (name === 'br' || name === 'p' || BLOCK_TAGS.test(name)) {
        hadMarkup = true;
      }
      if (name === 'br') return '<br />';
      if (BLOCK_TAGS.test(name)) return slash ? '<br />' : '';
      if (name !== 'a' && !PAIRED_TAGS.includes(name)) return '';
      if (slash) return closeThrough(name);

      if (name === 'a') {
        const href = safeHref(attributes);
        // A refused link keeps its words and loses the tag. A link inside a
        // link is not HTML, so the first one ends here.
        if (!href) return '';
        const before = closeThrough('a');
        open.push('a');
        return `${before}${anchorTo(href)}`;
      }

      // Same for a paragraph: a new one ends the one before it.
      const before = name === 'p' ? closeThrough('p') : '';
      open.push(name);
      return `${before}<${name}>`;
    },
  );

  const closed =
    html +
    open
      .reverse()
      .map(name => `</${name}>`)
      .join('');

  // A note typed as plain text carries its structure in the returns the owner
  // pressed, which HTML would otherwise swallow.
  return hadMarkup
    ? closed
    : closed
        .replace(/\r\n?/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/\n/g, '<br />');
}
