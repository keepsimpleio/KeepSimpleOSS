/* What the Copilot knows about the AI Atlas: the map cards, the Thesis and
   the Ladder, read from the same data the pages render. The search index
   holds the previous Atlas, so it is not asked about this section.
   motion-passport: exempt, server code that builds text and draws nothing. */

import { adaptGuide } from '@lib/aiAtlas/adapter';
import copy from '@lib/aiAtlas/copy.json';
import bundledGuide from '@lib/aiAtlas/guide.json';
import { type AtlasTranslation, localizeGuide } from '@lib/aiAtlas/localize';
import readings from '@lib/aiAtlas/readings.json';
import readingsRu from '@lib/aiAtlas/readings.ru.json';
import ruWords from '@lib/aiAtlas/ru.json';
import { readStoredGuide } from '@lib/aiAtlas/store';
import { stripGuide } from '@lib/aiAtlas/stripGuide';
import { stems } from '@lib/widget/words';

type Lang = 'en' | 'ru';

export type AtlasEntry = {
  title: string;
  text: string;
  url: string;
  /** Rung number, for "level 7". */
  rung?: number;
};

type IndexedEntry = AtlasEntry & { titleStems: Set<string>; all: Set<string> };

type Rung = {
  n: number;
  title: string;
  sub: string;
  // The top rung is a question mark with nothing written yet.
  was?: string;
  think?: string;
  skill?: string;
  text?: string[];
  tools?: string[];
};
type Readings = {
  article: { lead: { t: string }[]; paras: { t: string }[][] };
  ladder: { closing: string; rungs: Rung[] };
};

const TTL_MS = 60 * 1000;
const MAX_ENTRIES = 5;
const ENTRY_MAX = 1300;

/* The page opens these two hashes as views, not as cards. */
const RESERVED = new Set(['security', 'environment']);

const LABELS = {
  en: {
    rung: 'Ladder, level',
    was: 'Wrong perspective',
    think: 'Right perspective',
    skill: 'Skill',
    tools: 'Tools',
    inside: 'Inside',
    thesis: 'Thesis',
    ladder: 'The Ladder',
    open: 'the card the visitor has open',
    ladderList: 'All levels of the Ladder',
    cardList: 'All cards on the Atlas map',
  },
  ru: {
    rung: 'Лестница (Ladder), уровень',
    was: 'Как ты думал',
    think: 'Как на самом деле',
    skill: 'Навык',
    tools: 'Инструменты',
    inside: 'Внутри',
    thesis: 'Тезис',
    ladder: 'Лестница',
    open: 'эта карточка сейчас открыта у посетителя',
    ladderList: 'Все уровни Лестницы',
    cardList: 'Все карточки на карте Атласа',
  },
};

const localPath = (path: string, lang: Lang) =>
  lang === 'ru' ? `/ru${path}` : path;

function buildEntries(guide: any, lang: Lang): AtlasEntry[] {
  const l = LABELS[lang];
  const read = (lang === 'ru' ? readingsRu : readings) as unknown as Readings;
  const entries: AtlasEntry[] = read.ladder.rungs.map(r => ({
    title: `${l.rung} ${r.n}: ${r.title}`,
    text: [
      r.sub,
      r.was && `${l.was}: ${r.was}`,
      r.think && `${l.think}: ${r.think}`,
      r.skill && `${l.skill}: ${r.skill}`,
      ...(r.text ?? []),
      r.tools?.length && `${l.tools}: ${r.tools.join('; ')}`,
    ]
      .filter(Boolean)
      .join('\n'),
    url: localPath('/ai-atlas/ladder', lang),
    rung: r.n,
  }));
  const joined = (parts: { t: string }[]) => parts.map(p => p.t).join('');
  for (const paragraph of [read.article.lead, ...read.article.paras]) {
    entries.push({
      title: l.thesis,
      text: joined(paragraph),
      url: localPath('/ai-atlas/thesis', lang),
    });
  }
  const { dossiers } = adaptGuide(guide);
  for (const [id, card] of Object.entries<any>(dossiers)) {
    if (RESERVED.has(id) || !card?.title || !card?.desc) continue;
    entries.push({
      title: String(card.title),
      text: [
        String(card.desc),
        /* The list under the card, as the page shows it. */
        card.rows?.length &&
          `${l.inside}: ${card.rows.map((row: any) => row.v).join('; ')}`,
      ]
        .filter(Boolean)
        .join('\n'),
      url: localPath(`/ai-atlas#${id}`, lang),
    });
  }
  return entries;
}

const cache: Partial<
  Record<Lang, { at: number; entries: IndexedEntry[]; outline: string }>
> = {};

async function load(lang: Lang) {
  const hit = cache[lang];
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  const stored = stripGuide(await readStoredGuide());
  const english = 'guide' in stored ? stored.guide : bundledGuide;
  const guide =
    lang === 'ru'
      ? localizeGuide(english, ruWords as unknown as AtlasTranslation)
      : english;
  const entries = buildEntries(guide, lang).map(entry => {
    const titleStems = stems(entry.title);
    return {
      ...entry,
      titleStems: new Set(titleStems),
      all: new Set([...titleStems, ...stems(entry.text)]),
    };
  });
  const l = LABELS[lang];
  const rungs = entries.filter(e => e.rung !== undefined);
  const cards = entries.filter(e => e.url.includes('#'));
  const outline = [
    guide.copy?.introStoryBody ?? copy.introStoryBody,
    `${l.ladderList}: ${rungs
      .map(e => `${e.rung} ${e.title.split(': ').slice(1).join(': ')}`)
      .join('; ')}`,
    `${l.cardList}: ${cards.map(e => e.title).join('; ')}`,
  ].join('\n');
  const fresh = { at: Date.now(), entries, outline };
  cache[lang] = fresh;
  return fresh;
}

const STOPWORDS = new Set(
  stems(
    'the and for with what how does about this that from are was you your can have into its who why when where which there here tell show explain give more level rung ladder atlas card page что как это для про или где кто когда какой какая какие такое есть чем они его она оно мне нам вас вам расскажи объясни покажи подробнее уровень ступень лестница атлас карточка страница',
  ),
);

const ORDINALS_EN =
  'zero first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth'.split(
    ' ',
  );
/* Stems: "седьмой", "седьмого", "седьмом". */
const ORDINALS_RU =
  'нулев перв втор трет четверт пят шест седьм восьм девят десят одиннадцат двенадцат тринадцат четырнадцат пятнадцат'.split(
    ' ',
  );

const ordinalsToDigits = (q: string) =>
  q
    .replace(/[a-z]+/g, word => {
      const n = ORDINALS_EN.indexOf(word);
      return n < 0 ? word : String(n);
    })
    .replace(
      /([а-я]+?)(ый|ой|ий|ого|его|ому|ему|ом|ем|ую|ью|ая|ья|ей)(?![а-я])/g,
      (word, base) => {
        const n = ORDINALS_RU.indexOf(base);
        return n < 0 ? word : String(n);
      },
    );

/** "level 7", "LVL7", "7th rung", "Ladder 7", "уровень 7", "на 7-м уровне",
    "седьмой уровень". */
export function rungNumbers(question: string): number[] {
  const q = ordinalsToDigits(question.toLowerCase().replace(/ё/g, 'е'));
  const found: number[] = [];
  const re =
    /(?:levels?|lvl|rungs?|step|ladder|уров[а-я]*|ступен[а-я]*|лестниц[а-я]*|лвл)[\s#№-]*(\d{1,2}(?!\d)(?:\s*(?:,|-|и|или|and|or|&|vs\.?)\s*\d{1,2}(?!\d))*)|(?<!\d)(\d{1,2}(?:\s*(?:,|-|и|или|and|or|&|vs\.?)\s*\d{1,2})*)(?:st|nd|rd|th|-?[а-я]{1,3})?\s+(?:level|lvl|rung|уров|ступен|лвл)/g;
  for (const m of Array.from(q.matchAll(re))) {
    for (const digits of (m[1] ?? m[2]).match(/\d+/g) ?? []) {
      if (!found.includes(Number(digits))) found.push(Number(digits));
    }
  }
  return found;
}

/* A question this short leans on the one before it. */
const isFollowUp = (question: string) => question.length < 60;

/** The levels the last question is about, read through the whole exchange:
    after "level 7", "And 8?" is level 8 and "which tools?" is still 8. */
export const rungsOfTurn = (question: string, prior: string[]): number[] =>
  [...prior, question].reduce<number[]>(rungsAfter, []);

function rungsAfter(before: number[], question: string): number[] {
  const own = rungNumbers(question);
  if (own.length > 0) return own;
  if (before.length === 0) return [];
  const bare = /^\D{0,24}(?<!\d)(\d{1,2})(?!\d)\D{0,12}$/.exec(
    ordinalsToDigits(question.toLowerCase().replace(/ё/g, 'е')),
  );
  if (bare) return [Number(bare[1])];
  return isFollowUp(question) ? before : [];
}

export function rankAtlasEntries<T extends AtlasEntry>(
  entries: (T & { titleStems: Set<string>; all: Set<string> })[],
  question: string,
  rungs: number[],
): T[] {
  const terms = Array.from(new Set(stems(question))).filter(
    w => w.length > 2 && !STOPWORDS.has(w),
  );
  const weight = new Map(
    terms.map(term => {
      const seen = entries.filter(e => e.all.has(term)).length;
      return [term, seen ? Math.log(1 + entries.length / seen) : 0];
    }),
  );
  return entries
    .map((entry, order) => {
      let score =
        entry.rung !== undefined && rungs.includes(entry.rung) ? 100 : 0;
      for (const term of terms) {
        if (entry.titleStems.has(term)) score += 3 * weight.get(term);
        else if (entry.all.has(term)) score += weight.get(term);
      }
      return { entry, order, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, MAX_ENTRIES)
    .map(x => x.entry);
}

const NAMES_ATLAS =
  /\b(ai[\s-]?atlas|atlas|ladder|rungs?|lvl\s?\d*|terminal|orchestrat\w*|ai agents?)\b|(?<![а-яё])(атлас|лестниц|ступен|терминал|оркестра|лвл)|(ии|ai)[\s-]агент/i;

export const isAtlasPath = (canonicalPath: string) =>
  /^\/ai-atlas(\/|$)/.test(canonicalPath);

export function asksAboutAtlas(question: string): boolean {
  return NAMES_ATLAS.test(question);
}

/** True when the question is about the Atlas or continues, in short turns, a
    question that was. */
export const staysOnAtlas = (question: string, prior: string[]): boolean =>
  [...prior, question].reduce<boolean>(
    (on, q) => asksAboutAtlas(q) || (on && isFollowUp(q)),
    false,
  );

export type AtlasKnowledge = {
  text: string;
  /** Pages the entries sit on, best first. */
  cards: { title: string; url: string }[];
};

/** `openCard` is the id in the page address: "What is this?" asked on an
    open card is about that card, whatever words the question has. */
export async function atlasKnowledge(
  question: string,
  lang: Lang,
  {
    priorQuestions = [],
    openCard = '',
  }: { priorQuestions?: string[]; openCard?: string } = {},
): Promise<AtlasKnowledge | null> {
  try {
    const { entries, outline } = await load(lang);
    /* A short follow-up is searched together with the question before it. */
    const ranked = rankAtlasEntries(
      entries,
      isFollowUp(question)
        ? [...priorQuestions.slice(-1), question].join('. ')
        : question,
      rungsOfTurn(question, priorQuestions),
    );
    const open = openCard
      ? entries.find(e =>
          e.url.toLowerCase().endsWith(`#${openCard.toLowerCase()}`),
        )
      : undefined;
    const best = open ? [open, ...ranked.filter(e => e !== open)] : ranked;
    const text = [
      outline,
      ...best.map(
        e =>
          `## ${e.title}${e === open ? ` (${LABELS[lang].open})` : ''}\n${e.text.length > ENTRY_MAX ? `${e.text.slice(0, ENTRY_MAX)}…` : e.text}`,
      ),
    ].join('\n\n');
    const l = LABELS[lang];
    const cards: AtlasKnowledge['cards'] = [];
    const add = (title: string, url: string) => {
      if (!cards.some(c => c.url === url)) cards.push({ title, url });
    };
    for (const e of ranked) {
      if (e === open) continue;
      if (e.rung !== undefined) add(`AI Atlas: ${l.ladder}`, e.url);
      else if (e.url.includes('#')) add(`AI Atlas: ${e.title}`, e.url);
      else add(`AI Atlas: ${l.thesis}`, e.url);
    }
    add(`AI Atlas: ${l.ladder}`, localPath('/ai-atlas/ladder', lang));
    add(`AI Atlas: ${l.thesis}`, localPath('/ai-atlas/thesis', lang));
    return { text, cards };
  } catch (e) {
    console.warn('[concierge] Atlas knowledge unavailable:', e);
    return null;
  }
}
