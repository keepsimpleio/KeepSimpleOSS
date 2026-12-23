import type { Endorsement } from '@uxcore/local-types/data';

const TIMEOUT_MS = 5000;
/** Every bias page asks too, so one answer serves them for a while. */
const FRESH_MS = 60_000;
const ENTITIES = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  '#39': "'",
  lt: '<',
  gt: '>',
};

/** The editor stores rich text; the card shows it plain. */
const plain = (html?: string): string =>
  (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|amp|quot|#39|lt|gt);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, ' ')
    .trim();

const held: Record<string, Endorsement[]> = {};
const readAt: Record<string, number> = {};

/** What people said of UX Core, from the homepage entry of the CMS: the two
 * pages show the same list. When the CMS is silent, the last list read. */
export const getEndorsements = async (
  locale: string,
): Promise<Endorsement[]> => {
  const current = locale === 'ru' ? 'ru' : 'en';
  if (Date.now() - (readAt[current] ?? 0) < FRESH_MS) return held[current];
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_STRAPI}/api/home-page?locale=${current}&fields=locale&populate[supporters][populate]=image`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!response.ok) throw new Error(`The CMS answered ${response.status}`);
    const body = await response.json();
    held[current] = (body?.data?.attributes?.supporters ?? [])
      .map(({ name, quote, about, image }) => ({
        name: plain(name),
        quote: plain(quote),
        about: plain(about),
        picture: image?.data?.attributes?.url ?? '',
      }))
      .filter(({ name, quote, picture }) => name && quote && picture);
    readAt[current] = Date.now();
  } catch (error) {
    console.error('Endorsements were not read:', error);
  }
  return held[current] ?? [];
};
