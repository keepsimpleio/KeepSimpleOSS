// Signs in, asks as the account and signs out against stand-ins for the CMS
// and the UXCAT service, over real HTTP. Nothing outside this machine is asked.
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '../..');
const loaded = {};
const stubs = {
  'next-auth/jwt': { getToken: async () => providerSignIn },
};
let providerSignIn = null;

function load(file) {
  if (loaded[file]) return loaded[file].exports;
  const code = ts.transpileModule(
    fs.readFileSync(path.join(ROOT, file), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2021,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const module = (loaded[file] = { exports: {} });
  const find = id => {
    if (stubs[id]) return stubs[id];
    if (id.startsWith('@lib/')) return load(`src/lib/${id.slice(5)}.ts`);
    return require(id);
  };
  new Function('require', 'exports', 'module', code)(
    find,
    module.exports,
    module,
  );
  return module.exports;
}

const base64 = value =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
const NOW = Math.floor(Date.now() / 1000);
const jwtFor = (id, exp = NOW + 3600, iat = NOW - 100) => {
  const body = `${base64({ alg: 'HS256' })}.${base64({ id, iat, exp })}`;
  const seal = createHmac('sha256', 'probe').update(body).digest('base64url');
  return `${body}.${seal}`;
};

const listen = handler =>
  new Promise(resolve => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` }),
    );
  });
const read = async req => {
  const parts = [];
  for await (const part of req) parts.push(part);
  return Buffer.concat(parts);
};

async function main() {
  const asked = [];
  const alice = jwtFor(1);
  const bob = jwtFor(2, NOW + 3600, NOW - 50);
  const service = name => async (req, res) => {
    const body = await read(req);
    asked.push({
      name,
      method: req.method,
      url: req.url,
      headers: req.headers,
      body,
    });
    const json = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (req.url.includes('/google/callback')) {
      return req.url.includes('taken')
        ? json(400, { error: { message: 'Email is already taken.' } })
        : json(200, { jwt: alice, user: { id: 1 } });
    }
    if (req.url.endsWith('/magic-link/consume')) {
      const { token } = JSON.parse(body);
      if (token === 'used')
        return json(400, { error: { code: 'TOKEN_ALREADY_USED' } });
      if (token === 'new')
        return json(200, { requiresProfile: true, registrationToken: 'r' });
      return json(200, { jwt: bob, user: { id: 2 } });
    }
    if (req.url === '/api/page') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<script>1</script>');
    }
    if (req.method === 'DELETE') {
      res.writeHead(204);
      return res.end();
    }
    return json(200, { ok: true });
  };
  const cms = await listen(service('cms'));
  const uxcat = await listen(service('uxcat'));
  process.env.NEXT_PUBLIC_STRAPI = cms.url;
  process.env.NEXT_PUBLIC_UXCAT_API = `${uxcat.url}/`;

  const routes = [
    ['/api/session/provider', 'src/pages/api/session/provider.ts'],
    ['/api/session/magic-link', 'src/pages/api/session/magic-link.ts'],
    ['/api/session', 'src/pages/api/session/index.ts'],
    ['/api/account/', 'src/pages/api/account/[...path].ts'],
  ].map(([at, file]) => [at, load(file)]);

  // The parts of Next these routes lean on.
  const site = await listen(async (req, res) => {
    const [at, route] = routes.find(([start]) => req.url.startsWith(start));
    const url = new URL(req.url, 'http://site');
    req.cookies = Object.fromEntries(
      (req.headers.cookie ?? '')
        .split('; ')
        .filter(Boolean)
        .map(part => part.split(/=(.*)/s)),
    );
    req.query = {
      path: url.pathname.slice(at.length).split('/').map(decodeURIComponent),
    };
    if (route.config?.api?.bodyParser !== false) {
      const raw = await read(req);
      req.body = raw.length ? JSON.parse(raw) : undefined;
    }
    res.status = code => {
      res.statusCode = code;
      return res;
    };
    res.json = value => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(value));
    };
    await route.default(req, res);
  });

  let jar = '';
  const ask = async (at, options = {}) => {
    const response = await fetch(site.url + at, {
      ...options,
      headers: {
        Origin: site.url,
        ...(jar ? { Cookie: jar } : {}),
        ...options.headers,
      },
    });
    const set = response.headers.getSetCookie();
    for (const line of set)
      assert.match(line, /; HttpOnly; Secure; SameSite=Lax$/);
    const own = set.find(line => line.startsWith('ks_session='));
    if (own) jar = /Max-Age=0;/.test(own) ? '' : own.split(';')[0];
    const isNewVisitor = set.some(line => /^aux_sid=;.*Max-Age=0;/.test(line));
    const text = await response.text();
    for (const jwt of [alice, bob]) {
      assert.ok(!text.includes(jwt), `${at} gave the page the token`);
    }
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return {
      status: response.status,
      body,
      headers: response.headers,
      isNewVisitor,
    };
  };
  const as = session => ({ Authorization: `Bearer ${session}` });
  const post = (value, headers = {}) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(value),
  });

  // A provider sign-in: the token goes to the cookie, the page gets a handle.
  assert.equal(
    (await ask('/api/session/provider', post({}))).body.code,
    'NO_PROVIDER',
  );
  providerSignIn = { provider: 'google', accessToken: 'taken' };
  const taken = await ask('/api/session/provider', post({}));
  assert.equal(taken.body.code, 'EMAIL_TAKEN');
  assert.equal(jar, '');
  providerSignIn = { provider: 'google', accessToken: 'g&token' };
  const foreign = await ask(
    '/api/session/provider',
    post({}, { Origin: 'https://elsewhere.example' }),
  );
  assert.equal(foreign.status, 403);
  const first = await ask('/api/session/provider', post({}));
  assert.match(first.body.session, /^ks_[\da-f]{40}$/);
  assert.equal(first.body.user.id, 1);
  assert.ok(asked.at(-1).url.includes('access_token=g%26token'));

  // Asking as the account.
  const query = '?populate[a]=*&filters[name][$eq]=%D0%B0';
  await ask(`/api/account/cms/personas${query}`, {
    headers: as(first.body.session),
  });
  assert.equal(asked.at(-1).url, `/api/personas${query}`);
  assert.equal(asked.at(-1).headers.authorization, `Bearer ${alice}`);
  assert.equal(asked.at(-1).headers.cookie, undefined);
  await ask('/api/account/uxcat/tests/start?ref=x', {
    ...post({ system: 'uxcat' }),
    headers: {
      'Content-Type': 'application/json',
      accessToken: first.body.session,
    },
  });
  assert.equal(asked.at(-1).name, 'uxcat');
  assert.equal(asked.at(-1).url, '/tests/start?ref=x');
  assert.equal(asked.at(-1).headers.accesstoken, alice);
  assert.equal(String(asked.at(-1).body), '{"system":"uxcat"}');

  // An upload arrives byte for byte.
  const bytes = Buffer.alloc(3 * 1024 * 1024, 7);
  const form = new FormData();
  form.append('files', new Blob([bytes]), 'cover.png');
  await ask('/api/account/cms/upload', {
    method: 'POST',
    headers: as(first.body.session),
    body: form,
  });
  assert.match(asked.at(-1).headers['content-type'], /^multipart\/form-data;/);
  assert.ok(asked.at(-1).body.includes(bytes));
  // An empty body stays empty, and an empty answer is passed on.
  const gone = await ask('/api/account/cms/personas/4', {
    method: 'DELETE',
    headers: as(first.body.session),
  });
  assert.equal(gone.status, 204);
  assert.equal(asked.at(-1).body.length, 0);

  // What must not go through.
  const before = asked.length;
  const refused = async (at, headers, status) =>
    assert.equal((await ask(at, { headers })).status, status, at);
  await refused('/api/account/cms/users/me', {}, 401);
  await refused(
    '/api/account/cms/users/me',
    as('ks_0000000000000000000000000000000000000000'),
    401,
  );
  const own = as(first.body.session);
  const elsewhere = await ask('/api/account/cms/personas/4', {
    method: 'DELETE',
    headers: { ...own, Origin: 'https://elsewhere.example' },
  });
  assert.equal(elsewhere.status, 403);
  await refused('/api/account/cms/auth/google/callback', own, 404);
  await refused('/api/account/cms/AUTH/local', own, 404);
  await refused('/api/account/cms/users/%2e%2e%2f..%2fadmin', own, 404);
  await refused('/api/account/cms', own, 404);
  await refused('/api/account/elsewhere/users', own, 404);
  assert.equal(asked.length, before);
  const page = await ask('/api/account/cms/page', { headers: own });
  assert.match(page.headers.get('content-type'), /^text\/plain/);

  // Emailed links: a used one leaves the account signed in, a new visitor
  // gets no session yet, a good one replaces the account.
  const link = token =>
    ask('/api/session/magic-link', post({ step: 'consume', token }));
  const kept = jar;
  const used = await link('used');
  assert.equal(used.status, 400);
  assert.equal(used.body.error.code, 'TOKEN_ALREADY_USED');
  assert.equal((await link('new')).body.registrationToken, 'r');
  assert.equal(jar, kept);
  const second = await link('good');
  assert.equal(second.body.user.id, 2);
  // The Copilot files the second account's questions apart from the first's.
  assert.equal(first.isNewVisitor, false);
  assert.equal(second.isNewVisitor, true);
  // A tab that slept through this cannot bring the first account back.
  const late = await ask('/api/session', {
    method: 'POST',
    headers: as(alice),
  });
  assert.equal(late.status, 409);
  // A tab still on the first account is refused, not served as the second.
  await refused('/api/account/cms/users/me', own, 401);
  await refused('/api/account/cms/users/me', as(second.body.session), 200);
  assert.equal(asked.at(-1).headers.authorization, `Bearer ${bob}`);

  // Accounts signed in before the change: the token moves into the cookie,
  // twice in a row to the same handle, and works until it has moved.
  jar = '';
  await refused('/api/account/cms/users/me', as(alice), 200);
  const move = () =>
    ask('/api/session', { method: 'POST', headers: as(alice) });
  const moved = await move();
  assert.equal(moved.body.session, first.body.session);
  assert.equal((await move()).body.session, first.body.session);
  const old = await ask('/api/session', {
    method: 'POST',
    headers: as(jwtFor(1, 1)),
  });
  assert.equal(old.status, 401);

  assert.equal(
    (await ask('/api/session', { method: 'DELETE' })).isNewVisitor,
    true,
  );
  assert.equal(jar, '');
  await refused('/api/account/cms/users/me', own, 401);

  for (const { server } of [cms, uxcat, site]) server.close();
  console.log(JSON.stringify({ event: 'session-check', status: 'PASS' }));
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
