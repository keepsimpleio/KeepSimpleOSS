#!/usr/bin/env node
// The visitor's address for rate limits is read past Cloudflare's own machines
// (src/lib/clientIp.ts). When Cloudflare adds a range the list must follow, or
// everyone behind the new range is counted as one visitor.
const fs = require('node:fs');
const path = require('node:path');

const file = path.resolve(__dirname, '../../src/lib/clientIp.ts');

async function main() {
  const list = /CLOUDFLARE_RANGES = \[([^\]]*)\]/.exec(
    fs.readFileSync(file, 'utf8'),
  );
  const ours = Array.from(list[1].matchAll(/'([^']+)'/g), m => m[1]);
  const published = [];
  for (const version of ['v4', 'v6']) {
    const answer = await fetch(`https://www.cloudflare.com/ips-${version}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!answer.ok) throw Error(`Cloudflare answered ${answer.status}`);
    published.push(...(await answer.text()).split(/\s+/).filter(Boolean));
  }
  if (
    published.length < 10 ||
    !published.every(r => /^[\da-f.:]+\/\d+$/.test(r))
  )
    throw Error('Cloudflare returned no list of ranges');
  const missing = published.filter(range => !ours.includes(range));
  const retired = ours.filter(range => !published.includes(range));
  const status = missing.length || retired.length ? 'FAIL' : 'PASS';
  console.log(
    JSON.stringify({
      at: new Date().toISOString(),
      event: 'cloudflare-ranges',
      status,
      missing,
      retired,
    }),
  );
  if (status === 'FAIL') process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
