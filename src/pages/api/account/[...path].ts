import type { NextApiRequest, NextApiResponse } from 'next';

import { isSameOrigin, sessionJwt } from '@lib/session/server';

/**
 * /api/account/cms/<path>    -> the CMS, /api/<path>
 * /api/account/uxcat/<path>  -> the UXCAT service, /<path>
 *
 * Everything a signed-in page asks for goes through here: the account's
 * token is added on the server, because the page does not have it.
 */

export const config = {
  // The body is passed on as it arrives, uploads included.
  api: { bodyParser: false, responseLimit: false, externalResolver: true },
};

const TIMEOUT_MS = 60_000;
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
/** The CMS answers sign-in routes with a token of its own, which must not
 * reach a page. This one does not, and needs the account. */
const OPEN_AUTH_PATH = 'auth/twitter/email-change/request';

const targetOf = (segments: string[], jwt: string) => {
  const [service, ...rest] = segments;
  // A separator inside a segment could be read as a path further on.
  if (!rest.length || rest.some(part => !part || /^\.+$|[/\\]/.test(part))) {
    return null;
  }
  const path = rest.map(encodeURIComponent).join('/');
  if (service === 'cms' && process.env.NEXT_PUBLIC_STRAPI) {
    if (rest[0].toLowerCase() === 'auth' && path !== OPEN_AUTH_PATH) {
      return null;
    }
    return {
      url: `${process.env.NEXT_PUBLIC_STRAPI}/api/${path}`,
      headers: { Authorization: `Bearer ${jwt}` },
    };
  }
  if (service === 'uxcat' && process.env.NEXT_PUBLIC_UXCAT_API) {
    return {
      url: `${process.env.NEXT_PUBLIC_UXCAT_API.replace(/\/+$/, '')}/${path}`,
      headers: { accessToken: jwt },
    };
  }
  return null;
};

/** In the shape the service itself refuses in: the callers read that one. */
const refuse = (
  req: NextApiRequest,
  res: NextApiResponse,
  status: number,
  message: string,
) => {
  res.status(status);
  if ([req.query.path ?? []].flat()[0] === 'uxcat') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end(message);
  }
  return res.json({ data: null, error: { status, message } });
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader('Cache-Control', 'no-store');
  if (!METHODS.includes(req.method ?? '')) {
    res.setHeader('Allow', METHODS.join(', '));
    return refuse(req, res, 405, 'Method not allowed');
  }
  if (req.method !== 'GET' && !isSameOrigin(req)) {
    return refuse(req, res, 403, 'Forbidden');
  }
  const jwt = sessionJwt(req);
  if (!jwt) return refuse(req, res, 401, 'Sign in again');

  const target = targetOf([req.query.path ?? []].flat(), jwt);
  if (!target) return refuse(req, res, 404, 'Not found');

  const url = req.url ?? '';
  const query = url.includes('?') ? url.slice(url.indexOf('?')) : '';
  const length = req.headers['content-length'];
  const hasBody =
    req.method !== 'GET' &&
    (length ? length !== '0' : !!req.headers['transfer-encoding']);
  try {
    const answer = await fetch(target.url + query, {
      method: req.method,
      headers: {
        ...target.headers,
        Accept: 'application/json',
        ...(req.headers['content-type']
          ? { 'Content-Type': req.headers['content-type'] }
          : {}),
        ...(hasBody && length ? { 'Content-Length': length } : {}),
      },
      ...(hasBody ? { body: req as unknown as BodyInit, duplex: 'half' } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    } as RequestInit);
    const body = Buffer.from(await answer.arrayBuffer());
    res.status(answer.status);
    if (!body.length) return res.end();
    // Never as a page: this address is the site's own.
    res.setHeader(
      'Content-Type',
      /^application\/json\b/i.test(answer.headers.get('content-type') ?? '')
        ? 'application/json; charset=utf-8'
        : 'text/plain; charset=utf-8',
    );
    return res.end(body);
  } catch {
    if (res.headersSent) return res.end();
    return refuse(req, res, 502, 'The service did not answer');
  }
}
