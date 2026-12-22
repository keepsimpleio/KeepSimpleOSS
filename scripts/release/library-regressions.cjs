const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { execFileSync } = require('node:child_process');
const contract = require('./library-contract.cjs');
process.chdir(path.resolve(__dirname, '../..'));
const report = {
  at: new Date().toISOString(),
  event: 'library-regressions',
  status: 'FAIL',
};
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
    console: { error() {} },
    require: id => {
      if (id in imports) return imports[id];
      throw Error(id);
    },
  };
  vm.runInNewContext(code, context, { filename: file });
  return context.exports;
}
function nativeTitles(source) {
  const ast = ts.createSourceFile(
    'control.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let count = 0;
  function walk(node) {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      /^[a-z]/.test(node.tagName.getText(ast))
    ) {
      count += node.attributes.properties.filter(
        a => ts.isJsxAttribute(a) && a.name.getText(ast) === 'title',
      ).length;
    }
    ts.forEachChild(node, walk);
  }
  walk(ast);
  return count;
}
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (/\.(tsx?|scss)$/.test(file)) {
      const source = fs.readFileSync(file, 'utf8');
      if (file.endsWith('.tsx'))
        assert.equal(nativeTitles(source), 0, 'Native tooltip: ' + file);
      assert.equal(
        /\(max\s+\d+\s+(?:items|shelves|books)\)/i.test(source),
        false,
        'Obsolete capacity copy: ' + file,
      );
    }
  }
}
function checkNoteHtml() {
  const { noteToSafeHtml: note } = load(
    'src/lib/library/noteHtml.ts',
    {
      '@lib/library/bareLinks': load(
        'src/lib/library/bareLinks.ts',
        {},
        { URL },
      ),
    },
    { URL },
  );
  const rel = 'target="_blank" rel="noopener noreferrer"';
  // The editor's own link, with an ampersand in the address.
  const stored = `See <a href="https://e.com/?a=1&amp;b=2" ${rel}>this &amp; that</a><br />next`;
  assert.equal(note(stored), stored);
  assert.equal(note('a &amp; b & c &lt;i&gt;'), 'a &amp; b &amp; c &lt;i&gt;');
  assert.equal(note('one\ntwo'), 'one<br />two');
  assert.equal(note('2 < 3 and 4 > 1'), '2 &lt; 3 and 4 &gt; 1');
  assert.equal(note('<strong>open'), '<strong>open</strong>');
  assert.equal(
    note('<a href=https://e.com/a>w</a>'),
    `<a href="https://e.com/a" ${rel}>w</a>`,
  );
  assert.equal(note('text</p></div>x'), 'text<br />x');
  // An address typed as plain text is a link here as it is in the dialog.
  assert.equal(
    note('see https://e.com/?a=1&amp;b=2, ok'),
    `see <a href="https://e.com/?a=1&amp;b=2" ${rel}>https://e.com/?a=1&amp;b=2</a>, ok`,
  );
  assert.equal(
    note('(www.e.com) &lt;https://e.com/x&gt;'),
    `(<a href="https://www.e.com/" ${rel}>www.e.com</a>) &lt;<a href="https://e.com/x" ${rel}>https://e.com/x</a>&gt;`,
  );
  assert.equal(
    note('<a href="https://e.com/a">https://e.com/a</a>'),
    `<a href="https://e.com/a" ${rel}>https://e.com/a</a>`,
  );
  assert.equal(note('<a href="javascript:alert(1)">word</a>'), 'word');
  assert.equal(note('<p onclick="x()">hi</p>'), '<p>hi</p>');
  for (const hostile of [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<a href="https://e.com/"onmouseover="x()">y</a>',
    `<a href='https://e.com/" onmouseover="x()'>y</a>`,
    '<svg/onload=alert(1)>',
    '<<script>script>alert(1)<</script>/script>',
    '<a href="https://e.com/&quot; onmouseover=&quot;x()">y</a>',
    '<p <img src=x onerror=alert(1)>>',
    'https://e.com/&quot;onmouseover=x() https://e.com/"><img src=x>',
    'https://e.com/&amp;lt;script&amp;gt;',
  ]) {
    const left = note(hostile)
      .replace(new RegExp(`<a href="[^"<>]*" ${rel}>`, 'g'), '')
      .replace(/<\/?(p|strong|em|s|b|i|strike|del|a)>|<br \/>/g, '');
    assert.ok(!/[<>]/.test(left), `${hostile} -> ${note(hostile)}`);
  }
}
function checkRollLanding() {
  const normaliseTitle = title => title.trim().toLowerCase();
  const kinds = { AI_SHELF_BENCH: 6, AI_SHELF_FIT: 10, AI_SHELF_STRETCH: 3 };
  const { closeGaps } = load('src/lib/library/aishelf/engine.ts', {
    './digest': { normaliseTitle },
    './relay': {},
    './verify': {},
    '@lib/library/magic/digest': { normaliseTitle },
    '@lib/library/magic/engine': {},
    '@lib/library/magic/relay': {},
    '@lib/library/magic/verify': {},
  });
  const { landRoll, settle } = load('src/lib/library/aishelf/land.ts', {
    '@lib/library/aishelf/engine': {
      ...kinds,
      AI_SHELF_SIZE: 13,
      closeGaps,
      arrangeBoard: (keep, fresh) => {
        const queue = [...fresh.fit, ...fresh.stretch];
        return keep.map(p => p ?? queue.shift()).filter(Boolean);
      },
    },
    '@lib/library/magic/digest': { normaliseTitle },
  });
  const pick = (name, i, kind = i < 10 ? 'fit' : 'stretch') => ({
    id: `${name}${i}`,
    title: `${name} ${i}`,
    kind,
  });
  const old = Array.from({ length: 13 }, (_, i) => pick('old', i));
  const board = { picks: old, bench: [], locked: ['old4'], history: [] };
  const roll = {
    fit: Array.from({ length: 12 }, (_, i) => pick('new', i, 'fit')),
    stretch: Array.from({ length: 4 }, (_, i) => pick('far', i, 'stretch')),
    history: [],
    preference: 'any',
  };
  // Locked and banned while the engine was still working.
  const landed = landRoll(board, roll, new Set(['new 1']), [
    { title: 'New 0' },
  ]);
  const titles = landed.picks.map(p => p.title);
  assert.equal(landed.picks[4].id, 'old4');
  assert.deepEqual([...landed.locked], ['old4']);
  assert.equal(landed.picks.length, 13);
  assert.equal(new Set(titles).size, 13);
  assert.ok(!titles.includes('new 0') && !titles.includes('new 1'));
  assert.equal(titles.filter(t => t.startsWith('old')).length, 1);
  // A ban in front of a locked pick, with nobody on the bench, takes the last
  // free pick into the gap and leaves the locked one where it stood.
  const shorter = settle(board, new Set(), [{ title: 'old 1' }]).picks;
  assert.equal(shorter.length, 12);
  assert.equal(shorter[1].id, 'old12');
  assert.equal(shorter[4].id, 'old4');
  // The very first board has nothing to land on.
  assert.equal(landRoll(undefined, roll, new Set(), []).picks.length, 13);
}
async function checkPickStore() {
  const written = [];
  const store = readFile =>
    load(
      'src/lib/library/magic/store.ts',
      {
        path,
        fs: {
          promises: {
            readFile,
            mkdir: async () => {},
            writeFile: async (file, text) => written.push(text),
            rename: async () => {},
            appendFile: async () => {},
          },
        },
      },
      { process: { cwd: () => '/x', pid: 1 }, Date, JSON },
    );
  const failing = code => async () => {
    throw Object.assign(Error(code), { code });
  };
  // A store that cannot be read must never be replaced by an empty one.
  for (const read of [
    failing('EIO'),
    failing('EMFILE'),
    async () => '',
    async () => '{"libraries":',
    async () => 'null',
    async () => '{}',
  ]) {
    await assert.rejects(() =>
      store(read).updateLibrary(1, library => library),
    );
  }
  assert.equal(written.length, 0);
  await store(failing('ENOENT')).updateLibrary(1, library => library);
  assert.equal(written.length, 1);
}
/** Rolls asked for at the same moment cannot pass the day's cap together. */
async function checkDailyCalls() {
  let file = '{"libraries":{}}';
  let next = '';
  const { updateLibrary, reserveCalls, settleCalls, callsToday, readLibrary } =
    load(
      'src/lib/library/magic/store.ts',
      {
        path,
        fs: {
          promises: {
            readFile: async () => file,
            mkdir: async () => {},
            writeFile: async (_, text) => (next = text),
            rename: async () => (file = next),
            appendFile: async () => {},
          },
        },
      },
      { process: { cwd: () => '/x', pid: 1 }, Date, JSON },
    );
  const held = [];
  await Promise.all(
    Array.from({ length: 40 }, () =>
      updateLibrary(1, library => {
        const taken = reserveCalls(library, 2);
        if (!taken) return library;
        held.push(taken.reservation);
        return { ...library, calls: taken.calls };
      }),
    ),
  );
  assert.equal(held.length, 30);
  assert.equal(callsToday(await readLibrary(1)), 60);
  await updateLibrary(1, library => ({
    ...library,
    calls: settleCalls(library, held[0], 1),
  }));
  await updateLibrary(1, library => ({
    ...library,
    calls: settleCalls(library, held[1], 2),
  }));
  assert.equal(callsToday(await readLibrary(1)), 59);
}
async function main() {
  checkNoteHtml();
  checkRollLanding();
  await checkPickStore();
  await checkDailyCalls();
  for (const [desktop, touch, expected] of [
    [false, true, false],
    [true, true, false],
    [false, false, false],
    [true, false, true],
  ]) {
    let editing;
    let effect;
    const listeners = new Map();
    const queries = [];
    const hook = load(
      'src/hooks/library/useLibraryEditing.ts',
      {
        react: {
          useState: initial => {
            editing = initial;
            return [
              initial,
              value => {
                editing = value;
              },
            ];
          },
          useEffect: callback => {
            effect = callback;
          },
        },
      },
      {
        window: {
          matchMedia: query => {
            const media = {
              matches: query.includes('any-pointer') ? touch : desktop,
              addEventListener: (_, callback) => listeners.set(query, callback),
              removeEventListener: () => listeners.delete(query),
            };
            queries.push(media);
            return media;
          },
        },
      },
    );
    assert.equal(hook.default(), false, 'Editing must start disabled');
    const cleanup = effect();
    assert.equal(editing, expected);
    queries[1].matches = true;
    [...listeners.values()][1]();
    assert.equal(editing, false, 'A touch device must remain read-only');
    cleanup();
    assert.equal(listeners.size, 0);
  }
  const purify = require('isomorphic-dompurify');
  const bareLinks = load('src/lib/library/bareLinks.ts', {}, { URL });
  const links = load(
    'src/lib/library/descriptionLinks.ts',
    {
      'isomorphic-dompurify': purify,
      '@lib/library/bareLinks': bareLinks,
    },
    { URL },
  );
  const descriptions = load('src/lib/library/descriptionHtml.ts', {
    '@lib/library/descriptionLinks': links,
    '@lib/sanitizeHtml': {
      sanitizeHtml: value => purify.sanitize(value ?? ''),
    },
  });
  const rich = load(
    'src/lib/library/richText.ts',
    {
      'isomorphic-dompurify': purify,
      '@lib/library/descriptionHtml': descriptions,
      '@lib/library/bareLinks': bareLinks,
      '@lib/library/objectMeta': {
        htmlToPlainText: value =>
          purify.sanitize(value, { RETURN_DOM_FRAGMENT: true }).textContent,
      },
    },
    { Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 } },
  );
  const note =
    '<strong>Read</strong> https://example.com/book?q=one&lang=en.\n(www.example.org/book_(edition)).';
  const linked = descriptions.descriptionToHtml(note);
  const fragment = purify.sanitize(linked, {
    RETURN_DOM_FRAGMENT: true,
    ADD_ATTR: ['target', 'rel'],
  });
  const anchors = [...fragment.querySelectorAll('a')];
  assert.equal(anchors.length, 2);
  assert.equal(
    anchors[0].getAttribute('href'),
    'https://example.com/book?q=one&lang=en',
  );
  assert.equal(anchors[1].textContent, 'www.example.org/book_(edition)');
  anchors.forEach(anchor => {
    assert.equal(anchor.target, '_blank');
    assert.equal(anchor.rel, 'noopener noreferrer');
  });
  assert.equal(fragment.querySelector('strong').textContent, 'Read');
  assert.equal(fragment.querySelectorAll('br').length, 1);
  assert.equal(
    links.linkDescriptionUrls(links.linkDescriptionUrls(linked)),
    links.linkDescriptionUrls(linked),
  );
  const editor = fragment.ownerDocument.createElement('div');
  editor.innerHTML = rich.toEditorHtml(linked);
  assert.equal(
    rich.toEditorHtml(rich.serializeEditorHtml(editor)),
    rich.toEditorHtml(linked),
  );
  // The second line of a note as Chrome builds it.
  editor.innerHTML = 'one<div>two</div><div><br></div><div>three</div>';
  assert.equal(
    rich.serializeEditorHtml(editor),
    'one<br />two<br /><br />three',
  );
  assert.equal(bareLinks.descriptionLinkHref('javascript:alert(1)'), null);
  assert.equal(bareLinks.descriptionLinkHref('data:text/html,bad'), null);
  const unsafe = links.linkDescriptionUrls(
    '<a href="javascript:alert(1)">bad</a><img src=x onerror=alert(1)>',
  );
  assert.equal(/javascript:|onerror=/.test(unsafe), false);
  assert.equal(
    links
      .linkDescriptionUrls(
        '<a href="https://example.com">https://example.com</a>',
      )
      .match(/<a /g).length,
    1,
  );
  const ratingWrites = [];
  const ratingApi = load('src/api/library/object/updateObject.ts', {
    '@lib/library/axios': {
      put: async (url, body) => {
        const serialized = JSON.parse(JSON.stringify(body));
        ratingWrites.push({ url, ...serialized });
        return { data: { data: { id: 17, attributes: serialized.data } } };
      },
    },
  });
  for (const field of ['overall', 'difficulty']) {
    const response = await ratingApi.updateObject(17, { [field]: null });
    assert.equal(response.data.attributes[field], null);
  }
  assert.deepEqual(ratingWrites, [
    { url: '/api/objects/17', data: { overall: null } },
    { url: '/api/objects/17', data: { difficulty: null } },
  ]);
  assert.equal(nativeTitles('<button title="bad" />'), 1);
  assert.equal(nativeTitles('<Modal title="heading" />'), 0);
  scan('src/components/library');
  scan('src/layouts/library');
  for (const file of [
    'src/pages/api/library/dev-session.ts',
    'src/pages/library/dev-share-session.tsx',
  ])
    assert.equal(fs.existsSync(file), false, 'Retired session route restored');
  const paths = load('src/lib/library/libraryPath.ts');
  assert.equal(paths.libraryPath('Wolf'), '/library/wolf');
  assert.equal(paths.libraryPath(' A/B # '), '/library/a%2Fb%20%23');
  assert.equal(paths.libraryPath(undefined), '/library');
  const redirect = load('src/api/library/getLibraryRedirect.ts', {
    '@lib/library/libraryPath': paths,
    './getLibraryIdByUsername': {
      getLibraryIdByUsername: async name => (name === '777' ? 9 : null),
    },
    './getSingleLibrary': {
      getSingleLibrary: async () => ({
        data: {
          attributes: { user: { data: { attributes: { username: 'Wolf' } } } },
        },
      }),
    },
  });
  assert.equal(
    await redirect.getLibraryRedirect('2', '/ru/library/2/book-12?x=1'),
    '/ru/library/wolf/book-12?x=1',
  );
  // A username made of digits is a name, not somebody else's library id.
  assert.equal(await redirect.getLibraryRedirect('777', '/library/777'), null);
  assert.equal(
    await redirect.getLibraryRedirect('wolf', '/library/wolf'),
    null,
  );
  const client = {
    get: async (_, { params }) => {
      assert.equal(
        Object.keys(params).some(k => k.startsWith('filters[user]')),
        false,
        'Restricted guest relation filter restored',
      );
      return {
        data: {
          data:
            params['pagination[page]'] === 1
              ? []
              : [
                  {
                    id: 2,
                    attributes: {
                      user: { data: { attributes: { username: 'Wolf' } } },
                    },
                  },
                ],
          meta: { pagination: { pageCount: 2 } },
        },
      };
    },
  };
  const lookup = load('src/api/library/getLibraryIdByUsername.ts', {
    axios: require('axios'),
    '@lib/library/axios': client,
    './getSingleLibrary': { LibraryLoadError: Error },
  });
  assert.equal(await lookup.getLibraryIdByUsername('WOLF'), 2);
  client.get = async () => {
    throw Error('offline');
  };
  await assert.rejects(() => lookup.getLibraryIdByUsername('Wolf'));
  const db = {
    cluster: 'test',
    columns: Object.entries(contract.fields).flatMap(([table_name, fields]) =>
      Object.entries(fields).map(([column_name, data_type]) => ({
        table_name,
        column_name,
        data_type,
      })),
    ),
    isOwner: true,
    hasFlag: true,
    canUpdate: true,
    publicCanUpdate: false,
  };
  contract.validateDatabase(db, 'test');
  for (const patch of [
    { columns: [] },
    { hasFlag: false },
    { canUpdate: false },
    { isOwner: false },
    { publicCanUpdate: true },
    { cluster: 'wrong' },
  ])
    assert.throws(() => contract.validateDatabase({ ...db, ...patch }, 'test'));
  const publicResponse = {
    data: {
      attributes: {
        favoritesVisibility: 'private',
        user: { data: { attributes: { username: 'Wolf' } } },
      },
    },
  };
  contract.validatePublic(publicResponse);
  delete publicResponse.data.attributes.favoritesVisibility;
  assert.throws(() => contract.validatePublic(publicResponse));
  const baseline = {
    cluster: 'test',
    tables: { objects: [{ id: 1, hash: 'a' }] },
  };
  contract.compareSnapshots(baseline, structuredClone(baseline));
  assert.throws(() =>
    contract.compareSnapshots(baseline, {
      cluster: 'test',
      tables: { objects: [] },
    }),
  );
  assert.throws(() =>
    contract.compareSnapshots(baseline, {
      cluster: 'test',
      tables: { objects: [{ id: 1, hash: 'b' }] },
    }),
  );
  execFileSync(process.execPath, ['scripts/release/library-auth-check.cjs'], {
    stdio: 'pipe',
  });
  report.status = 'PASS';
}
main()
  .catch(error => {
    report.error = error.message;
    process.exitCode = 1;
  })
  .finally(() => {
    fs.mkdirSync('docs/release-audits', { recursive: true });
    fs.appendFileSync(
      'docs/release-audits/journal.jsonl',
      JSON.stringify(report) + '\n',
      { mode: 0o600 },
    );
    console.log(JSON.stringify(report));
  });
