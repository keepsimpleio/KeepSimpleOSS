const fs = require('fs');
const vm = require('vm');
const ts = require('typescript');
const assert = require('assert/strict');
let stored = 'probe-current';
let removed = 0;
let expired = 0;
const localStorage = {
  getItem: () => stored,
  removeItem: () => {
    stored = null;
  },
};
const globals = {
  window: { localStorage, dispatchEvent: () => expired++ },
  localStorage,
  Event: class Event {},
  process: { env: { NEXT_PUBLIC_STRAPI: 'https://example.invalid' } },
  fetch: async () => ({ status: 401, ok: false }),
};
function load(file, imports, extra = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const context = {
    ...globals,
    ...extra,
    exports: {},
    require: id => {
      if (id in imports) return imports[id];
      throw Error('Unexpected import ' + id);
    },
  };
  vm.runInNewContext(code, context, { filename: file });
  return { exports: context.exports, context };
}
/** Two tabs of one browser: shared storage, shared cookie, one lock. */
async function checkSessionChanges() {
  const kept = {};
  let cookie = null;
  let isOnline = true;
  let queue = Promise.resolve();
  const answers = { a: ['ks_a', 30], b: ['ks_b', 1] };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const tab = () =>
    load(
      'src/lib/session/client.ts',
      { '@lib/library/cookie': { removeCookie: () => {} } },
      {
        localStorage: {
          getItem: key => kept[key] ?? null,
          setItem: (key, value) => (kept[key] = value),
          removeItem: key => delete kept[key],
        },
        navigator: {
          locks: {
            request: (_, change) => {
              const turn = queue.then(change);
              queue = turn.catch(() => {});
              return turn;
            },
          },
        },
        fetch: async (_, { method, body, headers }) => {
          if (!isOnline) throw Error('offline');
          const [session, delay] = headers?.Authorization
            ? ['ks_moved', 20]
            : method === 'DELETE'
              ? [null, 5]
              : answers[JSON.parse(body).as];
          await wait(delay);
          cookie = session;
          return { ok: true, json: async () => ({ session }) };
        },
      },
    ).exports;
  const [one, two] = [tab(), tab()];
  // Whichever sign-in ends last, the handle and the cookie are of one account.
  await Promise.all([
    one.requestSession('/x', { as: 'a' }),
    two.requestSession('/x', { as: 'b' }),
  ]);
  assert.equal(kept.accessToken, 'ks_b');
  assert.equal(cookie, 'ks_b');
  // An older token on the move does not land on top of a sign-in.
  kept.accessToken = 'a.b.c';
  await Promise.all([
    one.settleSession(),
    two.requestSession('/x', { as: 'b' }),
  ]);
  assert.equal(kept.accessToken, 'ks_b');
  assert.equal(cookie, 'ks_b');
  // A sign-out the server did not hear is repeated on the next load.
  isOnline = false;
  await one.endSession();
  assert.equal(kept.accessToken, undefined);
  assert.equal(cookie, 'ks_b');
  isOnline = true;
  await two.settleSession();
  assert.equal(cookie, null);
  assert.deepEqual(kept, {});
}
(async () => {
  await checkSessionChanges();
  const cookie = load('src/lib/library/cookie/index.ts', {
    'js-cookie': { remove: () => removed++ },
  });
  assert.equal(cookie.exports.getAccessToken(), 'probe-current');
  stored = null;
  assert.equal(cookie.exports.getAccessToken(), undefined);
  assert.equal(removed, 0);
  delete cookie.context.window;
  assert.equal(cookie.exports.getAccessToken(), undefined);
  cookie.context.window = globals.window;
  const session = load('src/lib/session/client.ts', {
    '@lib/library/cookie': cookie.exports,
  });
  const axios = load('src/lib/library/axios/index.ts', {
    axios: require('axios'),
    '@lib/library/cookie': cookie.exports,
    '@lib/session/client': session.exports,
  }).exports.default;
  // A signed-in request goes through our own server, a guest's straight on.
  const askedAt = [];
  axios.defaults.adapter = async config => {
    askedAt.push(axios.getUri({ ...config, params: undefined }));
    return { status: 200, data: {}, config, headers: {} };
  };
  await axios.get('/api/libraries');
  stored = 'ks_probe';
  await axios.get('/api/libraries');
  assert.deepEqual(askedAt, [
    'https://example.invalid/api/libraries',
    '/api/account/cms/libraries',
  ]);
  stored = 'probe-current';
  axios.defaults.adapter = async config => {
    throw { response: { status: 401 }, config };
  };
  await axios.get('/probe').catch(() => {});
  assert.equal(stored, null);
  assert.equal(removed, 1);
  assert.equal(expired, 1);
  stored = 'probe-new';
  axios.defaults.adapter = async config => {
    config.headers.Authorization = 'Bearer probe-old';
    throw { response: { status: 401 }, config };
  };
  await axios.get('/probe').catch(() => {});
  assert.equal(stored, 'probe-new');
  assert.equal(removed, 1);
  assert.equal(expired, 1);
  const profile = load('src/api/strapi.ts', {
    '@lib/library/cookie': cookie.exports,
    '@lib/session/client': session.exports,
  });
  assert.equal(await profile.exports.getMyInfo(), null);
  assert.equal(stored, null);
  assert.equal(removed, 2);
  assert.equal(expired, 2);
  console.log(
    'PASS: token reads and SSR are pure; current-token 401 clears storage/cookie; stale 401 preserves the new session; profile expiry clears both stores.',
  );
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
