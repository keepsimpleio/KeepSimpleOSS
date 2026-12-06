import type { NextApiRequest, NextApiResponse } from 'next';

import {
  callbackRedirect,
  getSigningKey,
  logSso,
  signWindrunnerAssertion,
  SSO_STATE_PATTERN,
  type SsoUser,
} from '@lib/sso/windrunnerToken';

// POST /api/sso/windrunner
// Called by /sso/windrunner in the visitor's own browser, with the visitor's
// KeepSimple session as a Bearer token. Strapi confirms who the session
// belongs to; we answer with the Windrunner callback URL carrying a signed,
// short-lived assertion. Nothing here writes to Strapi or touches the
// existing sign-in flow.

const STRAPI_TIMEOUT_MS = 5000;

class StrapiUnavailable extends Error {}

// null = Strapi refused the session (401). Anything else that is not a user,
// a 403 from a proxy or access rule included, throws StrapiUnavailable, so an
// outage never reads as a bad session and never signs anyone out.
const fetchStrapiUser = async (jwt: string): Promise<SsoUser | null> => {
  const base = process.env.NEXT_PUBLIC_STRAPI;
  if (!base) throw new StrapiUnavailable('no strapi url');
  const response = await fetch(`${base}/api/users/me`, {
    headers: { Authorization: `Bearer ${jwt}` },
    signal: AbortSignal.timeout(STRAPI_TIMEOUT_MS),
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new StrapiUnavailable(String(response.status));
  const body = await response.json().catch(() => null);
  if (!body || body.id == null) throw new StrapiUnavailable('bad body');
  return body as SsoUser;
};

// Same-origin check against the host this request was served on, so it holds
// on every environment whatever NEXTAUTH_URL says.
const isSameOrigin = (req: NextApiRequest): boolean => {
  const origin = req.headers.origin;
  if (!origin) return false;
  const forwarded = req.headers['x-forwarded-host'];
  const host =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)
      ?.split(',')[0]
      .trim() || req.headers.host;
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader('Cache-Control', 'no-store');

  const reply = (
    status: number,
    why: string,
    body: Record<string, unknown>,
    sub?: string,
  ) => {
    logSso({ ok: status === 200, why, status, sub });
    return res.status(status).json(body);
  };

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(405, 'method', { error: 'method' });
  }

  if (!isSameOrigin(req)) {
    return reply(403, 'origin', {
      error: 'origin',
      redirect: callbackRedirect({ error: 'invalid_request' }),
    });
  }

  const state = typeof req.body?.state === 'string' ? req.body.state : '';
  if (!SSO_STATE_PATTERN.test(state)) {
    return reply(400, 'state', {
      error: 'state',
      redirect: callbackRedirect({ error: 'invalid_request' }),
    });
  }

  const key = getSigningKey();
  if (!key) {
    return reply(503, 'no-key', {
      error: 'unavailable',
      redirect: callbackRedirect({ error: 'server_error', state }),
    });
  }

  const auth = req.headers.authorization || '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jwt || jwt.length > 4096) {
    return reply(401, 'no-session', { error: 'session' });
  }

  let user: SsoUser | null = null;
  try {
    user = await fetchStrapiUser(jwt);
  } catch {
    return reply(502, 'strapi', {
      error: 'unavailable',
      redirect: callbackRedirect({ error: 'temporarily_unavailable', state }),
    });
  }
  if (!user) {
    return reply(401, 'session-refused', { error: 'session' });
  }

  const sub = String(user.id);
  if ((user as { blocked?: boolean }).blocked) {
    return reply(
      403,
      'blocked',
      {
        error: 'denied',
        redirect: callbackRedirect({ error: 'access_denied', state }),
      },
      sub,
    );
  }
  if (!user.email) {
    return reply(
      403,
      'no-email',
      {
        error: 'denied',
        redirect: callbackRedirect({ error: 'access_denied', state }),
      },
      sub,
    );
  }

  const token = signWindrunnerAssertion(key, user, state);
  return reply(
    200,
    'issued',
    { redirect: callbackRedirect({ token, state }) },
    sub,
  );
}
