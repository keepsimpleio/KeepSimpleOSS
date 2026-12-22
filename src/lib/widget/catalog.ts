/* The site's own list of pages the Copilot can hand over as a card:
   105 biases, 63 UXCG questions, the articles and the Longevity Protocol
   pages, in both languages.

   The search service returns the right text far more often than it returns
   a citation for it, because its citations pass a score cut the text does
   not. Every indexed chunk opens with the heading of its page, so the page
   is read from the text and matched here to a real address. The catalog is
   also how a bias named in the answer gets its card. */

import { indexOfPhrase, stems } from '@lib/widget/words';

type Lang = 'en' | 'ru';
type Kind = 'bias' | 'question' | 'article' | 'longevity-page';

export type CatalogPage = {
  /** Same page in both languages: "bias:18", "article:uxcgdiy". */
  id: string;
  kind: Kind;
  title: string;
  path: string;
};

type Catalog = Record<Lang, Map<string, CatalogPage>>;

/* These pages are not in the CMS list. The key is the first word of the
   page heading in the index: "Sleep Protocol for Longevity". */
const LONGEVITY: [key: string, path: string, en: string, ru: string][] = [
  ['sleep', 'habits/sleep', 'sleep', 'сон'],
  ['diet', 'habits/diet', 'diet', 'питание'],
  ['workout', 'habits/workout', 'workout', 'тренировки'],
  ['supplement', 'habits/supplements', 'supplements', 'добавки'],
  ['lifestyle', 'habits/lifestyle', 'lifestyle', 'образ жизни'],
  ['study', 'habits/study', 'study', 'обучение'],
  ['environment', 'environment', 'environment', 'окружение'],
  ['results', 'results', 'results', 'результаты'],
];

const TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;
const RETRY_MS = 30 * 1000;

async function fetchRows(
  resource: string,
  lang: Lang,
  fields: string[],
): Promise<Record<string, unknown>[]> {
  const base = process.env.NEXT_PUBLIC_STRAPI || 'https://strapi.keepsimple.io';
  const picked = fields.map((f, i) => `fields[${i}]=${f}`).join('&');
  const r = await fetch(
    `${base}/api/${resource}?locale=${lang}&pagination[pageSize]=200&${picked}`,
    { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) },
  );
  if (!r.ok) throw new Error(`${resource} ${lang}: status ${r.status}`);
  const rows = ((await r.json()) as { data?: unknown })?.data;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`${resource} ${lang}: empty list`);
  }
  return rows.map(row => row?.attributes ?? {});
}

async function loadLang(lang: Lang): Promise<Map<string, CatalogPage>> {
  const prefix = lang === 'ru' ? '/ru' : '';
  const [biases, questions, articles] = await Promise.all([
    fetchRows('biases', lang, ['number', 'title', 'slug']),
    fetchRows('questions', lang, ['number', 'title', 'slug']),
    fetchRows('articles', lang, ['title', 'newUrl']),
  ]);
  const pages = new Map<string, CatalogPage>();
  const add = (kind: Kind, key: unknown, title: unknown, path: string) => {
    if (typeof title !== 'string' || !title.trim()) return;
    const id = `${kind}:${key}`;
    pages.set(id, { id, kind, title: title.trim(), path: prefix + path });
  };
  for (const b of biases) {
    if (b.number && b.slug) {
      add('bias', b.number, b.title, `/uxcore/${b.slug}`);
    }
  }
  for (const q of questions) {
    if (q.number && q.slug) {
      add('question', q.number, q.title, `/uxcg/${q.slug}`);
    }
  }
  for (const a of articles) {
    // One entry points at a publisher's site; that is not a page of ours.
    if (typeof a.newUrl !== 'string' || !/^[\w-]+$/.test(a.newUrl)) continue;
    const title = String(a.title ?? '').replace(/\s*\|\s*KeepSimple\s*$/i, '');
    add('article', a.newUrl, title, `/articles/${a.newUrl}`);
  }
  for (const [key, path, en, ru] of LONGEVITY) {
    const title = `Longevity Protocol: ${lang === 'ru' ? ru : en}`;
    add('longevity-page', key, title, `/tools/longevity-protocol/${path}`);
  }
  return pages;
}

let cached: Catalog | null = null;
let nextLoadAt = 0;
let inFlight: Promise<void> | null = null;

/** Null only when the CMS has not answered once since the start. */
export async function getCatalog(): Promise<Catalog | null> {
  if (Date.now() >= nextLoadAt && !inFlight) {
    inFlight = Promise.all([loadLang('en'), loadLang('ru')])
      .then(([en, ru]) => {
        cached = { en, ru };
        nextLoadAt = Date.now() + TTL_MS;
      })
      .catch(e => {
        nextLoadAt = Date.now() + RETRY_MS;
        console.warn('[concierge] page catalog not refreshed:', e?.message);
      })
      .finally(() => {
        inFlight = null;
      });
  }
  // A stale list still answers at once; only the first call waits.
  if (!cached && inFlight) await inFlight;
  return cached;
}

/** The page at a language-free path with both its titles, or null. */
export function titleOfPage(
  canonicalPath: string,
  catalog: Catalog,
): ({ id: string } & Record<Lang, string>) | null {
  for (const lang of ['en', 'ru'] as const) {
    const prefix = lang === 'ru' ? '/ru' : '';
    for (const page of Array.from(catalog[lang].values())) {
      if (page.path !== prefix + canonicalPath) continue;
      return {
        id: page.id,
        en: catalog.en.get(page.id)?.title ?? page.title,
        ru: catalog.ru.get(page.id)?.title ?? page.title,
      };
    }
  }
  return null;
}

export type Chunk = { content: string; pageId: string | null };

const headingOf = (content: string) =>
  /^#\s+(.+)/.exec(content.trimStart())?.[1].trim() ?? '';

/* Cards of the previous Atlas are still in the search index: "ENGINEERING
   LEAD · ELEA" with a "- kind: ai agent" list. The page no longer has them;
   today's Atlas comes from atlasKnowledge. */
const isOldAtlasCard = (content: string) =>
  /^- (kind|тип): /m.test(content) && /^- (ring|кольцо): /m.test(content);

/** The text chunks inside the search answer, each tied to its page. */
export function parseChunks(blob: string, catalog: Catalog | null): Chunk[] {
  const byTitle = new Map<string, string>();
  if (catalog) {
    for (const lang of ['en', 'ru'] as const) {
      catalog[lang].forEach(page => {
        byTitle.set(stems(page.title).join(' '), page.id);
      });
    }
  }
  const chunks: Chunk[] = [];
  for (const line of (blob || '').split('\n')) {
    if (!line.startsWith('{"reference_id"')) continue;
    let content = '';
    try {
      const parsed = JSON.parse(line) as { content?: unknown };
      if (typeof parsed.content === 'string') content = parsed.content.trim();
    } catch {
      continue;
    }
    if (!content || isOldAtlasCard(content)) continue;
    const heading = headingOf(content);
    const numbered = /^(Bias|UXCG question) (\d+):/.exec(heading);
    const longevity = /^(\w+) Protocol for Longevity\b/i.exec(heading);
    let id: string | undefined;
    if (numbered) {
      id = `${numbered[1] === 'Bias' ? 'bias' : 'question'}:${numbered[2]}`;
    } else if (longevity) {
      id = `longevity-page:${longevity[1].toLowerCase()}`;
    } else {
      const title = heading.replace(/\s*\|\s*KeepSimple\s*$/i, '');
      id = byTitle.get(stems(title).join(' '));
    }
    const known = id && (!catalog || catalog.en.has(id) || catalog.ru.has(id));
    chunks.push({ content, pageId: known ? id : null });
  }
  return chunks;
}

/** Pages the search text belongs to, best first, in the reply language. */
export function pagesInChunks(
  chunks: Chunk[],
  catalog: Catalog | null,
  lang: Lang,
): CatalogPage[] {
  const pages: CatalogPage[] = [];
  for (const { pageId } of chunks) {
    const page = pageId ? catalog?.[lang].get(pageId) : undefined;
    if (page && !pages.includes(page)) pages.push(page);
  }
  return pages;
}

const CHUNK_MAX = 1500;
const FIRST_CHUNK_MAX = 3000;

/** The search text for the prompt. The index holds every page in three
    languages, so the same bias used to fill the space of three. */
export function chunksToText(
  chunks: Chunk[],
  lang: Lang,
  maxChars: number,
  firstMax: number = FIRST_CHUNK_MAX,
): string {
  const isReplyLang = (text: string) =>
    /[а-яё]/i.test(text.slice(0, 400)) === (lang === 'ru');
  const kept: string[] = [];
  const seen = new Set<string>();
  let size = 0;
  for (const chunk of chunks) {
    if (/[\u0530-\u058F]/.test(chunk.content)) continue;
    let content = chunk.content;
    if (chunk.pageId) {
      if (seen.has(chunk.pageId)) continue;
      seen.add(chunk.pageId);
      const inReplyLang = chunks.find(
        c => c.pageId === chunk.pageId && isReplyLang(c.content),
      );
      content = inReplyLang?.content ?? content;
    }
    const max = kept.length === 0 ? firstMax : CHUNK_MAX;
    const text =
      content.length > max ? `${content.slice(0, max - 1)}…` : content;
    if (size + text.length > maxChars) break;
    kept.push(text);
    size += text.length;
  }
  return kept.join('\n\n---\n\n');
}

/* Words that do not tell one title from another: "framing" names the
   Framing effect, "effect" names nothing. */
const GENERIC = new Set(
  stems(
    'the of bias effect fallacy illusion error heuristic law rule эффект ошибка искажение иллюзия эвристика закон правило феномен',
  ),
);

function namesOf(page: CatalogPage): { full: string[][]; short: string[] } {
  const title = page.title.replace(/^#\d+\.\s*/, '');
  const full = [stems(title)];
  if (page.kind === 'bias') {
    const outer = title.replace(/\s*\([^)]*\)/g, '');
    if (outer !== title) full.push(stems(outer));
    // "(эффект ореола)" is a second name, "(belief revision)" is a remark.
    const inner = /\(([^)]*)\)/.exec(title)?.[1];
    if (inner && stems(inner).some(word => GENERIC.has(word))) {
      full.push(stems(inner));
    }
  } else if (page.kind === 'article') {
    const lead = stems(title.split(/:\s| - /)[0]);
    if (lead.length >= 3) full.push(lead);
  }
  let short = full[page.kind === 'bias' && full.length > 1 ? 1 : 0];
  while (short.length && GENERIC.has(short[0])) short = short.slice(1);
  while (short.length && GENERIC.has(short[short.length - 1])) {
    short = short.slice(0, -1);
  }
  return { full, short: page.kind === 'bias' ? short : [] };
}

/** Pages the answer names, in the order it names them.
    A full title always counts. A title without its generic word
    ("Dunning-Kruger") counts when the search found the page too, and a
    single such word ("framing") only when the visitor also wrote it. */
export function pagesNamedIn(
  answer: string,
  question: string,
  found: CatalogPage[],
  catalog: Catalog | null,
  lang: Lang,
): CatalogPage[] {
  if (!catalog || !answer) return [];
  const said = stems(answer);
  const asked = stems(question);
  const foundIds = new Set(found.map(page => page.id));
  const at = new Map<string, number>();
  for (const titles of [catalog.en, catalog.ru]) {
    titles.forEach(page => {
      const { full, short } = namesOf(page);
      let index = -1;
      for (const name of full) {
        if (name.length >= 2 && index < 0) index = indexOfPhrase(said, name);
      }
      if (index < 0 && foundIds.has(page.id) && short.length > 0) {
        const allowed =
          short.length > 1 ||
          (short[0].length >= 4 && indexOfPhrase(asked, short) >= 0);
        if (allowed) index = indexOfPhrase(said, short);
      }
      if (index < 0) return;
      const known = at.get(page.id);
      if (known === undefined || index < known) at.set(page.id, index);
    });
  }
  return Array.from(at.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => catalog[lang].get(id))
    .filter((page): page is CatalogPage => !!page);
}
