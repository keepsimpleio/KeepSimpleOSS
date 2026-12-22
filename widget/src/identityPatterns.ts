/* Which questions get a hand-written "about us" answer.

   Words such as "pricing" or "reputation" are also topics people come here to
   read about, so they count only inside a question that points at us: "do you
   have a subscription", "keepsimple pricing". "How do I set pricing for my
   app" belongs to the model. */

const US =
  '(?:keepsimple|this|it|you|(?:this|the|your)\\s+(?:web\\s?site|site|project|platform|place|library))';
const END = '\\s*[?!.\\s]*$';

const re = (source: string) => new RegExp(source, 'i');

/* A question that is `word` and nothing else but a frame pointing at us. */
const aboutUs = (word: string): RegExp[] => [
  re(
    `^(?:(?:what(?:'?s|\\s+is|\\s+are|\\s+about)|how\\s+about|tell\\s+me\\s+about|explain)\\s+)?(?:your|keepsimple(?:'?s)?)\\s+(?:${word})${END}`,
  ),
  re(
    `^(?:what(?:'?s|\\s+is|\\s+are)\\s+)?(?:the\\s+)?(?:${word})\\s+(?:of|for|on|at|behind)\\s+${US}${END}`,
  ),
  re(
    `^(?:is|are)\\s+there\\s+(?:an?\\s+|any\\s+)?(?:${word})(?:\\s+(?:here|(?:on|for|at|to\\s+use)\\s+${US}))?${END}`,
  ),
  re(
    `^do(?:es)?\\s+(?:you|keepsimple|this\\s+site)\\s+(?:have|offer|sell|charge|accept|take|need|want)\\s+(?:for\\s+)?(?:an?\\s+|any\\s+)?(?:${word})${END}`,
  ),
  re(`^(?:is|are)\\s+${US}\\s+(?:an?\\s+)?(?:${word})${END}`),
];

/* The word typed alone. */
const alone = (word: string): RegExp => re(`^(?:${word})${END}`);

const PRICE =
  'pricing|prices?|paywalls?|subscriptions?|premium\\s+(?:tiers?|plans?)|cost';
const GIVE =
  'donat(?:e|ions?)|sponsors?|sponsorships?|contribut(?:e|ions?|ors?)';
const MODEL = '(?:business|revenue|moneti[sz]ation)\\s+model';

const PATTERNS_EN: Array<[string, RegExp[]]> = [
  [
    'what-is-keepsimple',
    [
      re(`^what(?:'?s|\\s+is|\\s+are)\\s+keepsimple${END}`),
      re(`^tell\\s+me\\s+about\\s+keepsimple${END}`),
      re(
        `^what(?:'?s|\\s+is)\\s+this\\s+(?:web\\s?site|site|project|place)(?:\\s+(?:about|for|all\\s+about))?${END}`,
      ),
      re(
        `^what\\s+do\\s+you\\s+(?:guys\\s+)?(?:do|make|build)(?:\\s+(?:here|at\\s+keepsimple))?${END}`,
      ),
    ],
  ],
  [
    'is-it-free',
    [
      re(
        `^is\\s+${US}\\s+(?:really\\s+|actually\\s+|completely\\s+)?free(?:\\s+(?:to\\s+use|of\\s+charge|for\\s+(?:me|everyone)))?${END}`,
      ),
      re(`^how\\s+(?:is|can)\\s+${US}\\s+(?:be\\s+)?free${END}`),
      re(`^how\\s+much\\s+does\\s+${US}\\s+cost${END}`),
      re(`^how\\s+much\\s+to\\s+use(?:\\s+${US})?${END}`),
      re(
        `^(?:what(?:'?s|\\s+is)\\s+)?(?:the\\s+)?cost\\s+(?:of|to)\\s+(?:use|using|access|accessing)\\s+${US}${END}`,
      ),
      alone(PRICE),
      ...aboutUs(PRICE),
    ],
  ],
  [
    'where-do-i-start',
    [
      re(
        `^where\\s+(?:(?:do|should)\\s+i\\s+(?:start|begin)|to\\s+(?:start|begin))(?:\\s+(?:here|(?:with|on|at)\\s+${US}))?${END}`,
      ),
      re(
        `^how\\s+do\\s+i\\s+(?:use|start|begin)(?:\\s+(?:here|(?:with\\s+|on\\s+)?${US}))?${END}`,
      ),
      re(`^(?:i'?m|i\\s+am)\\s+new(?:\\s+to\\s+${US})?${END}`),
      re(
        `^(?:(?:i'?m|i\\s+am|it'?s\\s+my|this\\s+is\\s+my|my)\\s+)?(?:new|first\\s+time)\\s+here(?:[\\s,.!]+(?:what|where|how)\\s+(?:should|do|can|to)\\s+(?:i\\s+)?(?:read|start|begin|do|go|look)(?:\\s+(?:first|at|with))?)?${END}`,
      ),
    ],
  ],
  [
    'who-made-this',
    [
      re(
        `^who\\s+(?:made|built|created|runs|owns|started|founded|writes|maintains)\\s+${US}${END}`,
      ),
      re(`^who(?:'?s|\\s+is)\\s+wolf(?:\\s+alexanyan)?${END}`),
      re(`^who(?:'?s|\\s+is)\\s+behind\\s+${US}${END}`),
      re(
        `^(?:who(?:'?s|\\s+is|\\s+are)\\s+)?(?:the\\s+)?(?:team|founder|creator|author)\\s+(?:of|behind)\\s+${US}${END}`,
      ),
    ],
  ],
  [
    'why-open-source',
    [
      re(
        `^why\\s+(?:(?:is|are)\\s+${US}\\s+)?(?:open[-\\s]?source|free|gratis)${END}`,
      ),
      re(`^why\\s+(?:do\\s+you\\s+)?give\\s+(?:it|this)\\s+away${END}`),
      re(`^what'?s?(?:\\s+is)?\\s+the\\s+catch${END}`),
      re(`^why\\s+(?:no\\s+ads|do\\s+you\\s+do\\s+this)${END}`),
      ...aboutUs('open[-\\s]?source\\s+(?:reasoning|philosophy)'),
    ],
  ],
  [
    'credibility',
    [
      re(
        `^how\\s+many\\s+(?:users|readers|people)(?:\\s+(?:do\\s+you\\s+have|(?:use|read|visit)\\s+${US}))?${END}`,
      ),
      re(`^who\\s+(?:uses|reads)\\s+${US}${END}`),
      re(`^is\\s+${US}\\s+(?:real|legit)${END}`),
      re(`^who\\s+(?:cites|references)\\s+${US}${END}`),
      ...aboutUs('credib(?:le|ility)|reputa(?:tion|ble)|cited'),
    ],
  ],
  [
    'how-to-contribute',
    [
      re(
        `^(?:(?:how|where)\\s+(?:can|do)\\s+i|can\\s+i|i\\s+(?:want|would\\s+like)\\s+to|i'?d\\s+like\\s+to)\\s+(?:help|contribute|donate|support|join|sponsor)(?:\\s+(?:out|(?:to\\s+|with\\s+)?${US}))?${END}`,
      ),
      re(`^(?:how\\s+to\\s+)?support\\s+keepsimple${END}`),
      alone(GIVE),
      ...aboutUs(GIVE),
    ],
  ],
  [
    'business-model',
    [
      re(
        `^how\\s+do(?:es)?\\s+(?:they|${US})\\s+make\\s+money(?:\\s+(?:from|on|with)\\s+${US})?${END}`,
      ),
      re(`^are\\s+you\\s+(?:profitable|funded)${END}`),
      re(`^who\\s+(?:funds|pays\\s+for)\\s+${US}${END}`),
      re(`^how\\s+is\\s+${US}\\s+funded${END}`),
      re(`^where\\s+does\\s+(?:the|your)\\s+money\\s+come\\s+from${END}`),
      alone(MODEL),
      ...aboutUs(MODEL),
    ],
  ],
];

/* Whole questions only, as above. \b does not exist next to a Cyrillic
   letter: written with it, none of these ever matched. */
const US_RU =
  '(?:keepsimple|вы|вас|вами|это|этим|(?:этот|ваш|этим|вашим)\\s+(?:сайт|проект)(?:ом)?|(?:этого|вашего)\\s+(?:сайта|проекта))';

const PATTERNS_RU: Array<[string, RegExp[]]> = [
  [
    'what-is-keepsimple',
    [
      re(`^что\\s+(?:такое|за)\\s+keepsimple${END}`),
      re(`^(?:расскажи(?:те)?\\s+(?:про|о)\\s+)keepsimple${END}`),
      re(`^что\\s+это\\s+за\\s+(?:проект|сайт|место)${END}`),
      re(
        `^чем\\s+(?:вы\\s+занимаетесь|занимаетесь\\s+вы|занимается\\s+keepsimple)${END}`,
      ),
    ],
  ],
  [
    'is-it-free',
    [
      re(
        `^(?:а\\s+)?(?:(?:это|у\\s+вас|keepsimple|сайт|вс[её])\\s+)*(?:правда\\s+|реально\\s+|действительно\\s+|полностью\\s+)?(?:вс[её]\\s+)?(?:бесплатно|бесплатный|платно|платный)${END}`,
      ),
      re(
        `^сколько\\s+(?:это\\s+)?стоит(?:\\s+(?:это|keepsimple|доступ|подписка))?${END}`,
      ),
      re(`^(?:у\\s+вас\\s+)?есть\\s+(?:ли\\s+)?(?:платная\\s+)?подписка${END}`),
    ],
  ],
  [
    'where-do-i-start',
    [
      re(
        `^с\\s+чего\\s+(?:мне\\s+)?(?:лучше\\s+)?начать(?:\\s+(?:здесь|тут))?${END}`,
      ),
      re(`^я\\s+(?:тут|здесь)\\s+(?:впервые|новенький|новенькая)${END}`),
      re(
        `^(?:я\\s+)?(?:тут|здесь)?\\s*(?:в\\s+)?первый\\s+раз(?:\\s+(?:тут|здесь))?${END}`,
      ),
      re(
        `^как\\s+(?:пользоваться|начать\\s+пользоваться)\\s+(?:этим\\s+|вашим\\s+)?сайтом${END}`,
      ),
    ],
  ],
  [
    'who-made-this',
    [
      re(
        `^кто\\s+(?:это\\s+)?(?:создал|сделал|вед[её]т|основал|создатель|автор)(?:\\s+${US_RU})?${END}`,
      ),
      re(
        `^кто\\s+(?:такой\\s+)?(?:wolf|вольф)(?:\\s+(?:alexanyan|алексанян))?${END}`,
      ),
      re(`^кто\\s+(?:стоит\\s+)?за\\s+(?:этим|keepsimple)(?:\\s+стоит)?${END}`),
    ],
  ],
  [
    'why-open-source',
    [
      re(
        `^(?:почему|зачем)\\s+(?:(?:это|вс[её]|keepsimple)\\s+)*(?:бесплатно|open[-\\s]?source|открытый\\s+код|без\\s+рекламы)${END}`,
      ),
      re(`^в\\s+ч[её]м\\s+подвох${END}`),
    ],
  ],
  [
    'credibility',
    [
      re(`^сколько\\s+у\\s+вас\\s+(?:пользователей|читателей|людей)${END}`),
      re(
        `^кто\\s+(?:вас|вами|этим|keepsimple)\\s+(?:пользуется|читает|использует|знает)${END}`,
      ),
      re(`^кто\\s+(?:пользуется|использует|читает)\\s+${US_RU}${END}`),
    ],
  ],
  [
    'how-to-contribute',
    [
      re(
        `^(?:как|чем)\\s+(?:я\\s+)?(?:могу\\s+|можно\\s+)?(?:вам\\s+)?(?:помочь|поддержать|задонатить)(?:\\s+(?:вам|вас|проекту|проект|keepsimple))?${END}`,
      ),
      re(
        `^(?:хочу\\s+)?(?:задонатить|поддержать\\s+(?:вас|проект|keepsimple))${END}`,
      ),
    ],
  ],
  [
    'business-model',
    [
      re(`^(?:как|на\\s+ч[её]м)\\s+вы\\s+зарабатываете${END}`),
      re(
        `^кто\\s+(?:вас|это|keepsimple)\\s+(?:финансирует|спонсирует|оплачивает)${END}`,
      ),
      re(`^на\\s+что\\s+вы\\s+жив[её]те${END}`),
    ],
  ],
];

const match = (
  query: string,
  greeting: RegExp,
  patterns: Array<[string, RegExp[]]>,
): string | null => {
  const q = query
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(greeting, '');
  if (q.length < 3) return null;
  const hit = patterns.find(([, list]) => list.some(p => p.test(q)));
  return hit ? hit[0] : null;
};

export const matchEnglishIdentity = (query: string): string | null =>
  match(
    query,
    /^(?:(?:hi|hey|hello|ok|okay|so|and|but|also)\b[\s,!.]*)+/i,
    PATTERNS_EN,
  );

export const matchRussianIdentity = (query: string): string | null =>
  match(
    query,
    /^(?:(?:привет|здравствуйте|добрый день|ок|ну|так|а)(?![а-яё])[\s,!.]*)+/i,
    PATTERNS_RU,
  );

/** The question names the site or the people behind it, not just "it". */
export const namesUs = (query: string): boolean =>
  /\b(keepsimple|wolf|you|your|(web\s?)?site|project|platform)\b/i.test(
    query,
  ) ||
  /(?<![а-яё])(вы|вас|вам|вами|ваш[а-яё]*|сайт[а-яё]*|проект[а-яё]*|вольф)(?![а-яё])/i.test(
    query,
  );
