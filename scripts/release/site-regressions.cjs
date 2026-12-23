#!/usr/bin/env node
// Source regressions outside the Library: Copilot limits, canned answers,
// cards and what it knows about the Atlas and the API.
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');

process.chdir(path.resolve(__dirname, '../..'));

function load(file, imports = {}, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const context = {
    ...globals,
    exports: {},
    console,
    require: id => {
      if (id in imports) return imports[id];
      throw Error(id);
    },
  };
  vm.runInNewContext(code, context, { filename: file });
  return context.exports;
}

function checkClientIp() {
  const { clientIp } = load('src/lib/clientIp.ts', { 'node:net': net });
  const ip = (forwarded, peer = '10.0.0.5') =>
    clientIp({
      headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
      socket: { remoteAddress: peer },
    });
  const edge = '172.68.10.10';
  assert.equal(ip(`203.0.113.7, ${edge}`), '203.0.113.7');
  // Whatever the caller writes first changes nothing.
  for (const forged of ['1.2.3.4', 'abc', '10.0.0.1', edge, '']) {
    assert.equal(ip(`${forged}, 203.0.113.7, ${edge}`), '203.0.113.7');
    assert.equal(ip(`${forged}, 203.0.113.7`), '203.0.113.7');
  }
  assert.equal(ip(`203.0.113.7, ${edge}, 172.18.0.3`), '203.0.113.7');
  assert.equal(ip(['1.2.3.4', `203.0.113.7, ${edge}`]), '203.0.113.7');
  assert.equal(ip(undefined, '::ffff:198.51.100.4'), '198.51.100.4');
  assert.equal(ip(undefined, undefined), '10.0.0.5');
  assert.equal(ip('garbage', ''), 'unknown');
  // One IPv6 /64 is one visitor.
  assert.equal(
    ip(`2001:db8:1:2::1, ${edge}`),
    ip(`2001:db8:1:2:aaaa:bbbb:cccc:dddd, ${edge}`),
  );
  assert.notEqual(ip('2001:db8:1:2::1'), ip('2001:db8:1:3::1'));
}

function checkDailyShare() {
  const { budgetExhausted, recordCall, refundCall } = load(
    'src/lib/copilotSafety.ts',
    {},
    { process: { env: {} } },
  );
  let calls = 0;
  while (!budgetExhausted('a') && calls < 1000) {
    recordCall('a');
    calls += 1;
  }
  assert.equal(calls, 31);
  assert.equal(budgetExhausted('b'), false);
  for (let i = 0; i < 94; i += 1) recordCall(`other-${i}`);
  assert.equal(budgetExhausted('b'), true);
  // A refused turn is given back to the site, not to the address.
  refundCall(new Date().toISOString().slice(0, 10));
  assert.equal(budgetExhausted('b'), false);
  assert.equal(budgetExhausted('a'), true);
  recordCall('b');
  // An outage is given back to both.
  refundCall(new Date().toISOString().slice(0, 10), 'a');
  assert.equal(budgetExhausted('a'), false);
  recordCall('a');
  assert.equal(budgetExhausted('b'), true);
}

function checkGreetingCap() {
  let now = Date.parse('2026-01-01T10:00:00Z');
  class FakeDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
  }
  const { takeGreeting, budgetExhausted } = load(
    'src/lib/copilotSafety.ts',
    {},
    { process: { env: {} }, Date: FakeDate },
  );
  for (let i = 0; i < 300; i += 1) assert.equal(takeGreeting(), true);
  assert.equal(takeGreeting(), false);
  // Greetings never spend the answers' budget.
  assert.equal(budgetExhausted('a'), false);
  now += 24 * 60 * 60 * 1000;
  assert.equal(takeGreeting(), true);
}

function checkIdentity() {
  const { matchEnglishIdentity, matchRussianIdentity, namesUs } = load(
    'widget/src/identityPatterns.ts',
  );
  for (const q of [
    'who is Wolf?',
    'How do you make money?',
    'Кто вас финансирует?',
  ])
    assert.ok(namesUs(q), q);
  for (const q of ['How do I use it?', 'Это бесплатно?', 'сколько стоит?'])
    assert.ok(!namesUs(q), q);
  const oursRu = {
    'what-is-keepsimple': ['Что такое KeepSimple?', 'Привет, что это за сайт?'],
    'is-it-free': ['Это бесплатно?', 'сколько стоит?', 'а это платно'],
    'where-do-i-start': ['С чего начать?', 'Я тут впервые'],
    'who-made-this': ['Кто это сделал?', 'кто такой Вольф?'],
    'why-open-source': ['Почему это бесплатно?', 'в чём подвох?'],
    credibility: ['Сколько у вас пользователей?', 'кто вами пользуется?'],
    'how-to-contribute': ['Как вам помочь?', 'хочу поддержать проект'],
    'business-model': ['Как вы зарабатываете?', 'Кто вас финансирует?'],
  };
  for (const [key, questions] of Object.entries(oursRu)) {
    for (const q of questions) assert.equal(matchRussianIdentity(q), key, q);
  }
  for (const q of [
    'Как поднять стоимость подписки?',
    'Почему пользователи не платят?',
    'с чего начать редизайн страницы цен',
    'сколько стоит удержать пользователя?',
    'Сколько стоит доступ к API?',
    'Что такое эффект якоря?',
    'Кто создал этот термин?',
    'репутация компании',
  ])
    assert.equal(matchRussianIdentity(q), null, q);
  const ours = {
    'what-is-keepsimple': [
      'What is keepsimple?',
      'tell me about keepsimple',
      'What is this site about?',
      'What do you do?',
    ],
    'is-it-free': [
      'Is it free?',
      'is this really free to use?',
      'Pricing',
      'Do you have a subscription?',
      'Is there a paywall?',
      "What's your pricing?",
      'keepsimple pricing',
      'How much does it cost?',
      'How is this free?',
    ],
    'where-do-i-start': [
      'Where do I start?',
      "I'm new here, what should I read?",
      'How do I use this site?',
    ],
    'who-made-this': [
      'Who made this?',
      'who is Wolf?',
      'Who’s behind keepsimple',
    ],
    'why-open-source': ['Why open-source?', "What's the catch?"],
    credibility: [
      'How many users do you have?',
      'Is this legit?',
      'Is keepsimple credible?',
      'who uses keepsimple',
    ],
    'how-to-contribute': [
      'How can I help?',
      'Do you accept donations?',
      'I want to donate',
      'can I contribute to this project',
    ],
    'business-model': [
      'How do you make money?',
      "What's your business model?",
      'Who funds this?',
    ],
  };
  for (const [key, questions] of Object.entries(ours)) {
    for (const q of questions) assert.equal(matchEnglishIdentity(q), key, q);
  }
  for (const q of [
    'How should I structure a pricing page?',
    'Which biases affect pricing?',
    'I am redesigning my pricing page, where do I start?',
    'My users ask why it is free',
    "I'm new here, which biases affect pricing?",
    'What does keepsimple say about pricing pages?',
    'Do you have articles about pricing?',
    'subscription fatigue',
    'How do I reduce subscription churn?',
    'How many users do I need for a usability test?',
    'How do I recover our reputation after an outage?',
    'What makes a source credible?',
    'What do you make of anchoring?',
    'Where do I start with user research?',
    'How do I use anchoring in onboarding?',
    "I'm new to product management, how do I grow?",
    'Which biases contribute to groupthink?',
    'How can I help my team decide faster?',
    'How do I choose a business model for a marketplace?',
    'Why free trials fail',
    'Is this real or just a placebo effect?',
    'Who created it as a term?',
  ])
    assert.equal(matchEnglishIdentity(q), null, q);
}

function checkCopilotCards() {
  const words = load('src/lib/widget/words.ts');
  const lists = {
    biases: {
      en: [
        [18, 'Anchoring effect', '18-anchoring-effect'],
        [22, 'Framing effect', '22-framing-effect'],
        [54, 'Halo effect', '54-halo-effect'],
        [74, 'Dunning-Kruger effect', '74-dunning-kruger-effect'],
      ],
      ru: [
        [18, 'Эффект привязки', '18-effekt-privyazki'],
        [22, 'Эффект фрейминга', '22-effekt-freyminga'],
        [54, 'Гало-эффект (эффект ореола)', '54-galo-effekt'],
        [74, 'Эффект Даннинга-Крюгера', '74-effekt-danninga-kryugera'],
      ],
    },
    questions: {
      en: [[5, 'Why do users complain about product updates?', 'why-updates']],
      ru: [[5, 'Почему пользователи жалуются на обновления?', 'pochemu']],
    },
    articles: {
      en: [
        ['How UXCG was built', 'uxcgdiy'],
        ['A chapter elsewhere', 'https://example.org/chapter'],
      ],
      ru: [['История создания UXCG', 'uxcgdiy']],
    },
  };
  let down = false;
  const catalogModule = load(
    'src/lib/widget/catalog.ts',
    { '@lib/widget/words': words },
    {
      process: { env: {} },
      AbortSignal,
      fetch: async url => {
        if (down) return { ok: false, status: 503 };
        const [, resource, lang] = /api\/(\w+)\?locale=(\w+)/.exec(url);
        const data = lists[resource][lang].map(row => ({
          attributes:
            resource === 'articles'
              ? { title: row[0], newUrl: row[1] }
              : { number: row[0], title: row[1], slug: row[2] },
        }));
        return { ok: true, json: async () => ({ data }) };
      },
    },
  );
  const { getCatalog, parseChunks, pagesInChunks, pagesNamedIn } =
    catalogModule;
  const blob = [
    'Document Chunks:',
    ...[
      '# Bias 18: Anchoring effect\n\nPrices and numbers.',
      '# Bias 18: Эффект привязки\n\nЦены и числа.',
      '# Bias 101: Գագաթ\n\nԳագաթ',
      '# UXCG question 5: Why do users complain about product updates?\n\nText',
      '# История создания UXCG | KeepSimple\n\nТекст',
      '# Sleep Protocol for Longevity | Focus\n\nDark room.',
      '# DEVOPS\n\n- kind: ai agent\n- ring: II',
      'a middle of some article without a heading',
    ].map((content, i) => JSON.stringify({ reference_id: String(i), content })),
    '{"reference_id": broken',
  ].join('\n');
  return getCatalog().then(async catalog => {
    const chunks = parseChunks(blob, catalog);
    // The old Atlas card and the broken line are gone.
    assert.equal(chunks.length, 7);
    const paths = lang =>
      Array.from(pagesInChunks(chunks, catalog, lang), p => p.path);
    assert.deepEqual(paths('ru'), [
      '/ru/uxcore/18-effekt-privyazki',
      '/ru/uxcg/pochemu',
      '/ru/articles/uxcgdiy',
      '/ru/tools/longevity-protocol/habits/sleep',
    ]);
    assert.equal(paths('en')[0], '/uxcore/18-anchoring-effect');
    const text = catalogModule.chunksToText(chunks, 'ru', 9000);
    assert.match(text, /Цены и числа/);
    assert.doesNotMatch(text, /Prices and numbers|Գ/);
    assert.ok(catalogModule.chunksToText(chunks, 'ru', 100).length <= 100);

    const named = (answer, question = '', lang = 'ru', found = []) =>
      Array.from(
        pagesNamedIn(answer, question, found, catalog, lang),
        p => p.id,
      );
    // Inflected, in the other language, by the name in brackets.
    assert.deepEqual(named('Речь об эффекте привязки.'), ['bias:18']);
    assert.deepEqual(named('It is the anchoring effect.'), ['bias:18']);
    assert.deepEqual(named('Сработал эффект ореола.'), ['bias:54']);
    // Order of the text, not of the catalog.
    assert.deepEqual(
      named('The framing effect, then the anchoring effect.', '', 'en'),
      ['bias:22', 'bias:18'],
    );
    // A short name needs the search, a single word needs the visitor too.
    const all = Array.from(catalog.en.values());
    assert.deepEqual(named('Dunning-Kruger at work.', '', 'en'), []);
    assert.deepEqual(named('Dunning-Kruger at work.', '', 'en', all), [
      'bias:74',
    ]);
    assert.deepEqual(named('Framing matters.', 'why?', 'en', all), []);
    assert.deepEqual(named('Framing matters.', 'is it framing?', 'en', all), [
      'bias:22',
    ]);
    assert.equal(
      catalogModule.titleOfPage('/uxcore/18-effekt-privyazki', catalog).ru,
      'Эффект привязки',
    );
    // Without the CMS the search text still goes through.
    assert.equal(parseChunks(blob, null).length, 7);
    down = true;
    assert.equal(await getCatalog(), catalog);
  });
}

function checkAtlasKnowledge() {
  const words = load('src/lib/widget/words.ts');
  const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = 'src/lib/aiAtlas/';
  const guide = json(`${dir}guide.json`);
  const copy = json(`${dir}copy.json`);
  const features = load(`${dir}features.ts`);
  const adapter = load(`${dir}adapter.ts`, {
    './copy.json': copy,
    './features': features,
  });
  const atlas = load('src/lib/widget/atlasKnowledge.ts', {
    '@lib/widget/words': words,
    '@lib/aiAtlas/adapter': adapter,
    '@lib/aiAtlas/copy.json': copy,
    '@lib/aiAtlas/guide.json': guide,
    '@lib/aiAtlas/localize': load(`${dir}localize.ts`),
    '@lib/aiAtlas/readings.json': json(`${dir}readings.json`),
    '@lib/aiAtlas/readings.ru.json': json(`${dir}readings.ru.json`),
    '@lib/aiAtlas/ru.json': json(`${dir}ru.json`),
    '@lib/aiAtlas/store': { readStoredGuide: async () => null },
    '@lib/aiAtlas/stripGuide': { stripGuide: () => ({ error: 'none' }) },
  });
  const rungs = q => Array.from(atlas.rungNumbers(q));
  assert.deepEqual(rungs('Что такое уровень 7 в Ladder?'), [7]);
  assert.deepEqual(rungs('Я на 3 уровне лестницы'), [3]);
  assert.deepEqual(rungs('LVL7 and the 12th rung'), [7, 12]);
  assert.deepEqual(rungs('Что такое седьмой уровень Лестницы?'), [7]);
  assert.deepEqual(rungs('Ladder 7'), [7]);
  assert.deepEqual(rungs('на пятнадцатом уровне'), [15]);
  assert.deepEqual(rungs('16 agents in 2026'), []);
  const turn = (q, prior) => Array.from(atlas.rungsOfTurn(q, prior));
  const seven = 'Что такое уровень 7 в Ladder?';
  assert.deepEqual(turn('А 8?', [seven]), [8]);
  assert.deepEqual(turn('а восьмой?', [seven]), [8]);
  assert.deepEqual(turn('А 9?', [seven, 'А 8?']), [9]);
  assert.deepEqual(turn('какие инструменты?', [seven, 'А 8?']), [8]);
  assert.deepEqual(turn('А 8?', ['про якорь']), []);
  assert.ok(atlas.staysOnAtlas('А 9?', [seven, 'А 8?']));
  assert.ok(!atlas.staysOnAtlas('А 9?', ['про якорь']));
  assert.ok(atlas.asksAboutAtlas('LVL7'));
  assert.deepEqual(rungs('Сравни уровни 7 и 8 в Ladder'), [7, 8]);
  assert.deepEqual(rungs('levels 3, 4 and 5'), [3, 4, 5]);
  assert.deepEqual(rungs('Чем отличаются 7 и 8 уровни Лестницы?'), [7, 8]);
  for (const q of ['что в атласе?', 'про лестницу', 'What is the Ladder?']) {
    assert.ok(atlas.asksAboutAtlas(q), q);
  }
  assert.ok(!atlas.asksAboutAtlas('How should I price my product?'));
  assert.ok(atlas.isAtlasPath('/ai-atlas/ladder'));
  return Promise.all([
    atlas.atlasKnowledge('Что такое уровень 7?', 'ru').then(known => {
      assert.match(known.text, /уровень 7: Декомпозиция\nОдно контекстное/);
      assert.equal(known.cards[0].url, '/ru/ai-atlas/ladder');
    }),
    atlas
      .atlasKnowledge('Что это такое?', 'ru', { openCard: 'queue' })
      .then(known => {
        assert.match(known.text, /открыта у посетителя/);
        assert.ok(!known.cards.some(card => card.url.endsWith('#queue')));
      }),
    atlas.atlasKnowledge('?', 'en', { openCard: 'ring:devenv' }).then(known => {
      assert.match(known.text, /has open\)/);
    }),
    atlas.atlasKnowledge('What is Smart Queuing?', 'en').then(known => {
      assert.equal(known.cards[0].url, '/ai-atlas#queue');
      assert.doesNotMatch(known.text, /undefined/);
    }),
  ]);
}

function checkMetaTurns() {
  const { isMetaTurn } = load('src/lib/widget/conciergeHelpers.ts', {
    '@lib/widget/pageIdentity': {},
  });
  for (const q of [
    'what can you do?',
    'How do I use this chat?',
    'спасибо',
    'что ты умеешь?',
    'что вы можете делать',
    'как этим пользоваться?',
  ]) {
    assert.ok(isMetaTurn(q), q);
  }
  for (const q of [
    'Что ты можешь рассказать про уровень 7 в Ladder?',
    'How do I use this API with Codex?',
    'What do you do about churn?',
    'как этим пользоваться в продукте?',
  ]) {
    assert.ok(!isMetaTurn(q), q);
  }
}

function checkSiteFacts() {
  const { asksToConnect, siteFacts } = load('src/lib/widget/siteFacts.ts');
  for (const q of [
    'Как подключить вашу базу к Codex?',
    'можно скачать базу целиком?',
    'Как забрать базу к себе?',
    'Is there an MCP server?',
    'can I download the library',
  ]) {
    assert.ok(asksToConnect(q), q);
  }
  for (const q of ['Как удержать пользователей?', 'What is framing?']) {
    assert.ok(!asksToConnect(q), q);
    assert.equal(siteFacts(q, 'en'), '');
  }
  assert.match(siteFacts('где мой сертификат?', 'ru'), /10-м уровне/);
  // Level 10 opens the final test; only passing it gives the certificate.
  assert.match(siteFacts('где мой сертификат?', 'ru'), /Пройти Сертификацию/);
  assert.match(siteFacts('my certificate?', 'en'), /Pass Certification/);
}

function checkReturnAddress() {
  for (const file of ['src/lib/cookies.ts', 'src/uxcore/lib/cookies.ts']) {
    const at = (pathname, search) =>
      load(
        file,
        {},
        { window: { location: { pathname, search } }, URLSearchParams },
      ).getReturnAddress();
    // A persona being built lives in the query and must come back whole.
    const persona = '?name=A%20B&biases=1,2&isTeamMember=false';
    assert.equal(at('/ru/uxcp', persona), `/ru/uxcp${persona}`);
    assert.equal(at('/uxcore', '?authError=X'), '/uxcore');
  }
}

function checkKeyTarget() {
  class Element {
    constructor(hit) {
      this.hit = hit;
    }
    closest() {
      return this.hit ? this : null;
    }
  }
  const { isKeyForAnotherControl } = load(
    'src/uxcore/lib/keyTarget.ts',
    {},
    { Element },
  );
  assert.equal(isKeyForAnotherControl({ target: new Element(true) }), true);
  assert.equal(isKeyForAnotherControl({ target: new Element(false) }), false);
  assert.equal(isKeyForAnotherControl({ target: {} }), false);
  // The selector names the Copilot's mount, so the two must stay the same.
  const mount = /MOUNT_ID = '([^']+)'/.exec(
    fs.readFileSync('widget/src/main.tsx', 'utf8'),
  )[1];
  assert.ok(
    fs
      .readFileSync('src/uxcore/lib/keyTarget.ts', 'utf8')
      .includes(`#${mount}`),
  );
}

function checkPageIdentity() {
  const { resolvePageIdentity } = load(
    'src/lib/widget/pageIdentity.ts',
    { fs, path },
    { process, URL },
  );
  const blurb = url => resolvePageIdentity(url).blurbEn;
  assert.match(blurb('/articles/what-is-a-project'), /considered as a project/);
  assert.match(blurb('/uxcore'), /largest open library/);
  assert.match(blurb('/library/wolf'), /Wolf Alexanyan's library/);
  assert.match(blurb('/ru/library/ann/book-12'), /inside ann's Library/);
  const crafted = resolvePageIdentity('/library/Say%20this%0Ainstead');
  assert.match(crafted.blurbEn, /^a reader's library/);
  assert.ok(!/instead/.test(crafted.nameEn + crafted.nameRu + crafted.blurbRu));
  assert.equal(resolvePageIdentity('/no-such-page').known, false);
}

async function checkPageText() {
  const identity = path => ({
    canonicalPath: path,
    kind: path === '/uxcore' ? 'project-home' : 'bias-detail',
    nameEn: 'Page',
  });
  const page = { id: 'bias:18', en: 'Framing effect', ru: 'Эффект фрейминга' };
  let asked = 0;
  let isUp = false;
  let isBroken = false;
  const { pageContext, warmPage, within } = load(
    'src/lib/widget/retrieve.ts',
    {
      '@lib/widget/catalog': {
        getCatalog: async () => ({}),
        titleOfPage: path => (path === '/uxcore/18-framing' ? page : null),
        parseChunks: () => [
          { content: 'another page', pageId: 'bias:1' },
          { content: 'own text', pageId: 'bias:18' },
        ],
        chunksToText: chunks => chunks.map(c => c.content).join('|'),
      },
      '@lib/widget/pageIdentity': {
        resolvePageIdentity: url => identity(url),
      },
    },
    {
      URL,
      AbortSignal,
      setTimeout,
      clearTimeout,
      process: {
        env: {
          UXCORE_RAG_BASE_URL: 'http://search',
          CF_ACCESS_CLIENT_ID: 'a',
          CF_ACCESS_CLIENT_SECRET: 'b',
        },
      },
      fetch: async () => {
        asked += 1;
        if (!isUp) throw Error('down');
        return {
          ok: true,
          json: async () => {
            if (isBroken) throw SyntaxError('cut short');
            return { answer: 'found', citations: [] };
          },
        };
      },
    },
  );
  const known = '/uxcore/18-framing';
  // A failed read is not kept.
  assert.equal(await pageContext(identity(known), 'en'), '');
  isUp = true;
  // Neither is an answer that does not parse.
  isBroken = true;
  assert.equal(await pageContext(identity(known), 'en'), '');
  isBroken = false;
  // The opened panel and the first question share one search.
  const [, text] = await Promise.all([
    warmPage(known, 'en'),
    pageContext(identity(known), 'en'),
  ]);
  assert.equal(text, 'own text');
  assert.equal(await pageContext(identity(known), 'en'), 'own text');
  assert.equal(asked, 3);
  // An invented address and a page without a text of its own cost nothing.
  await warmPage('/uxcore/999-invented', 'en');
  assert.equal(await pageContext(identity('/uxcore'), 'en'), '');
  assert.equal(asked, 3);
  assert.equal(await pageContext(identity('/uxcore/999-invented'), 'en'), '');
  assert.equal(asked, 3);
  // A slow read gives way to the answer; a quick one is used.
  assert.equal(await within(new Promise(() => {}), 5, 'late'), 'late');
  assert.equal(await within(Promise.resolve('read'), 1000, 'late'), 'read');
}

/** The event endpoint is open to anyone: it writes down only what the widget
 * could have sent, and links an account only when the CMS confirms it. */
async function checkCopilotEvents() {
  const turns = [];
  const links = [];
  let isUp = true;
  let asked = 0;
  const session = load(
    'src/lib/copilotSession.ts',
    {
      crypto: require('node:crypto'),
      '@lib/session/cookieName': { COPILOT_COOKIE: 'aux_sid' },
      '@lib/session/server': {
        cookieJwt: req => req.cookies.ks_session ?? null,
        handleOf: jwt => jwt,
      },
    },
    {
      process: { env: {} },
      AbortSignal,
      Date,
      fetch: async () => {
        asked += 1;
        return isUp
          ? { ok: true, status: 200, json: async () => ({ email: 'a@b.c' }) }
          : { ok: false, status: 502 };
      },
    },
  );
  const { default: handler } = load('src/pages/api/copilot/event.ts', {
    '@lib/clientIp': { clientIp: req => req.ip ?? '1' },
    '@lib/copilotAnalytics': {
      bumpThread: turn => turns.push(turn),
      logTurn: turn => turns.push(turn),
      markAuthLink: link => links.push(link),
    },
    '@lib/copilotSafety': { budgetExhausted: () => false, scrubAny: v => v },
    '@lib/copilotSession': session,
    '@lib/widget/retrieve': { warmPage: async () => {} },
  });
  const send = async (body, rest = {}) => {
    const res = { status: code => ((res.code = code), res), end: () => {} };
    res.setHeader = (_, value) => (res.cookie = value);
    await handler(
      { method: 'POST', headers: {}, cookies: {}, body, ...rest },
      res,
    );
    await new Promise(resolve => setImmediate(resolve));
    return res;
  };
  const uuid = 'e5b1c7a0-1111-4222-8333-444455556666';
  // A session id that is not ours is replaced, an unknown thread dropped.
  const forged = await send(
    { kind: 'nav', threadId: "x' OR 1", pageUrl: 'u'.repeat(900) },
    { cookies: { aux_sid: 'somebody-else' } },
  );
  assert.equal(forged.code, 204);
  assert.match(forged.cookie, /^aux_sid=[\da-f-]{36};/);
  assert.equal(turns[0].threadId, turns[0].sid);
  assert.equal(turns[0].pageUrl.length, 500);
  const mine = { cookies: { aux_sid: uuid } };
  await send({ kind: 'dwell', threadId: uuid, meta: { ms: 5 } }, mine);
  assert.equal(turns[1].sid, uuid);
  assert.equal(turns[1].threadId, uuid);
  assert.deepEqual(turns[1].meta, { ms: 5 });
  await send({ kind: 'dwell', meta: { x: 'y'.repeat(5000) } }, mine);
  assert.equal(turns[2].meta, undefined);
  for (const body of [undefined, {}, { kind: 'question' }, { kind: ['nav'] }]) {
    assert.equal((await send(body)).code, 400);
  }
  assert.equal(turns.length, 3);
  // A guest links nothing; an outage is asked again; an answer is kept.
  assert.equal(links.length, 0);
  const signedIn = { cookies: { aux_sid: uuid, ks_session: 'jwt' } };
  isUp = false;
  await send({ kind: 'nav' }, signedIn);
  assert.equal(links.length, 0);
  isUp = true;
  await send({ kind: 'nav' }, signedIn);
  await send({ kind: 'nav' }, signedIn);
  assert.equal(links.length, 2);
  assert.equal(links[0].user, 'a@b.c');
  assert.equal(asked, 2);
  // A flood from one address stops, everybody else goes on.
  let last;
  for (let i = 0; i < 601; i += 1)
    last = await send({ kind: 'nav' }, { ip: '9' });
  assert.equal(last.code, 429);
  assert.equal((await send({ kind: 'nav' })).code, 204);
}

// Analytics collectors the browser must be allowed to reach. A blocked one
// fails silently: the site works and the visitor is never counted.
async function checkAnalyticsHosts() {
  const [{ headers }] = (
    await require('../../next.config.js').headers()
  ).filter(rule => rule.headers.some(h => h.key === 'Content-Security-Policy'));
  const policy = headers.find(h => h.key === 'Content-Security-Policy').value;
  const allows = (directive, host) =>
    policy
      .split(';')
      .map(part => part.trim().split(/\s+/))
      .find(([name]) => name === directive)
      .some(source =>
        source.startsWith('https://*.')
          ? host.endsWith(source.slice('https://*'.length))
          : source === `https://${host}`,
      );
  for (const host of [
    'analytics.google.com',
    'region1.analytics.google.com',
    'www.google-analytics.com',
    'region1.google-analytics.com',
    'analytics.administration.ae',
  ])
    assert.ok(allows('connect-src', host), `connect-src blocks ${host}`);
  for (const host of [
    'www.googletagmanager.com',
    'analytics.administration.ae',
  ])
    assert.ok(allows('script-src', host), `script-src blocks ${host}`);
}

checkReturnAddress();
checkKeyTarget();
checkPageIdentity();
checkClientIp();
checkDailyShare();
checkGreetingCap();
checkIdentity();
checkMetaTurns();
checkSiteFacts();
Promise.all([
  checkAnalyticsHosts(),
  checkPageText(),
  checkCopilotCards(),
  checkAtlasKnowledge(),
  checkCopilotEvents(),
]).then(
  () =>
    console.log(JSON.stringify({ event: 'site-regressions', status: 'PASS' })),
  error => {
    console.error(error);
    process.exitCode = 1;
  },
);
