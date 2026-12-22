import DOMPurify from 'isomorphic-dompurify';

import {
  BARE_ADDRESS,
  descriptionLinkHref,
  trimAddress,
} from '@lib/library/bareLinks';

/** Link text nodes only, leaving existing links and formatting intact. */
export function linkDescriptionUrls(html: string): string {
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ADD_ATTR: ['target', 'rel'],
  });
  const doc = fragment.ownerDocument;
  function visit(node: Node) {
    if (node.nodeType === 1) {
      const element = node as Element;
      if (element.tagName === 'A') {
        const href = descriptionLinkHref(element.getAttribute('href') ?? '');
        if (href) {
          element.setAttribute('href', href);
          element.setAttribute('target', '_blank');
          element.setAttribute('rel', 'noopener noreferrer');
        } else {
          element.replaceWith(...Array.from(element.childNodes));
        }
        return;
      }
      if (['CODE', 'PRE'].includes(element.tagName)) return;
    }
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      const replacement = doc.createDocumentFragment();
      let cursor = 0;
      for (const match of Array.from(text.matchAll(BARE_ADDRESS))) {
        const label = trimAddress(match[0]);
        const href = descriptionLinkHref(label);
        if (!href) continue;
        replacement.append(text.slice(cursor, match.index));
        const anchor = doc.createElement('a');
        anchor.href = href;
        anchor.textContent = label;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        replacement.append(anchor);
        cursor = match.index + label.length;
      }
      if (cursor) {
        replacement.append(text.slice(cursor));
        node.parentNode?.replaceChild(replacement, node);
      }
      return;
    }
    Array.from(node.childNodes).forEach(visit);
  }
  visit(fragment);
  const container = doc.createElement('div');
  container.append(fragment);
  return container.innerHTML;
}
