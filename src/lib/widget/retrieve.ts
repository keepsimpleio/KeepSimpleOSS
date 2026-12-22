/* The search service, and what it says about the page a visitor stands on.

   One search takes two to three seconds, and two at once slow each other
   down. The question can only be searched when it is asked; the page is known
   long before that. So the page's own text is kept, and it is fetched the
   moment the panel opens rather than next to the first question. */

import {
  chunksToText,
  getCatalog,
  parseChunks,
  titleOfPage,
} from '@lib/widget/catalog';
import {
  type PageIdentity,
  resolvePageIdentity,
} from '@lib/widget/pageIdentity';

type Lang = 'en' | 'ru';

export type RawCitation = {
  title?: string;
  url?: string;
  type?: string;
  score?: number;
};

export interface Retrieved {
  answer: string;
  citations: RawCitation[];
  ok: boolean;
}

const RAG_BASE = process.env.UXCORE_RAG_BASE_URL;
const CF_ID = process.env.CF_ACCESS_CLIENT_ID;
const CF_SECRET = process.env.CF_ACCESS_CLIENT_SECRET;
const RETRIEVE_TIMEOUT_MS = 15_000;

export const retrieveConfigured = (): boolean =>
  !!RAG_BASE && !!CF_ID && !!CF_SECRET;

export const FAILED: Retrieved = { answer: '', citations: [], ok: false };

/** The value if it comes in time, the fallback if it does not. The work
    itself goes on. */
export function within<T>(work: Promise<T>, ms: number, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<T>(resolve => {
    timer = setTimeout(() => resolve(late), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export async function callRetrieve(
  text: string,
  lang: Lang,
): Promise<Retrieved> {
  if (!retrieveConfigured()) return FAILED;
  try {
    const r = await fetch(`${RAG_BASE}/query/retrieve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Access-Client-Id': CF_ID as string,
        'CF-Access-Client-Secret': CF_SECRET as string,
      },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(RETRIEVE_TIMEOUT_MS),
    });
    if (!r.ok) return FAILED;
    // A body that does not parse is a failed search, not an empty one.
    const data = (await r.json()) as { answer?: unknown; citations?: unknown };
    if (typeof data?.answer !== 'string') return FAILED;
    return {
      answer: data.answer,
      citations: Array.isArray(data.citations)
        ? (data.citations as RawCitation[])
        : [],
      ok: true,
    };
  } catch {
    return FAILED;
  }
}

/** One key per page, whatever the language prefix or host in the link. A
    bias is keyed by its number, because its slug is translated. The hash
    stays: every Atlas card is its own destination. */
export function pathKey(url: string): string {
  const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
  const path = resolvePageIdentity(url).canonicalPath;
  return path.replace(/^(\/uxcore\/\d+)-.*$/, '$1') + hash;
}

const PAGE_CONTEXT_MAX = 4500;
const PAGE_TTL_MS = 60 * 60 * 1000;

const pages = new Map<string, { at: number; text: Promise<string | null> }>();

/** Null means the search did not answer. */
async function readPage(
  page: { id: string } & Record<Lang, string>,
  lang: Lang,
): Promise<string | null> {
  const found = await callRetrieve(page[lang], lang);
  if (!found.ok || !found.answer) return null;
  // Only the page's own chunks: the search also returns its neighbours.
  const own = parseChunks(found.answer, await getCatalog()).filter(
    chunk => chunk.pageId === page.id,
  );
  return chunksToText(own, lang, PAGE_CONTEXT_MAX, PAGE_CONTEXT_MAX);
}

/** The indexed text of the page the visitor is reading. Empty for a page the
 * catalog does not list: the search has no text of its own for those, and an
 * invented address must not cost a search. Never rejects. */
export async function pageContext(
  identity: PageIdentity,
  lang: Lang,
): Promise<string> {
  const catalog = await getCatalog();
  const page = catalog && titleOfPage(identity.canonicalPath, catalog);
  if (!page) return '';

  const key = `${lang}:${page.id}`;
  const kept = pages.get(key);
  if (kept && Date.now() - kept.at < PAGE_TTL_MS) {
    return (await kept.text) ?? '';
  }
  const entry = {
    at: Date.now(),
    text: readPage(page, lang).catch(() => null),
  };
  pages.set(key, entry);
  const text = await entry.text;
  // The next caller asks again rather than living with a failed read.
  if (text === null && pages.get(key) === entry) pages.delete(key);
  return text ?? '';
}

/** Reads the page before the first question about it. Never rejects. */
export async function warmPage(
  pageUrl: string | undefined,
  lang: Lang,
): Promise<void> {
  if (typeof pageUrl !== 'string' || !retrieveConfigured()) return;
  try {
    await pageContext(resolvePageIdentity(pageUrl), lang);
  } catch {
    /* the question will read the page itself */
  }
}
