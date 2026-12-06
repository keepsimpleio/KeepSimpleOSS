import type { NextApiRequest, NextApiResponse } from 'next';

import {
  fetchGoogleTokenInfo,
  isEmailVerified,
  isWindrunnerClient,
  strapiGoogleSignIn,
  WINDRUNNER_GOOGLE_CLIENT_IDS,
} from '@lib/sso/windrunnerGoogle';
import {
  getSigningKey,
  logSso,
  signWindrunnerAssertion,
  SSO_STATE_PATTERN,
  type SsoUser,
} from '@lib/sso/windrunnerToken';

// POST /api/sso/windrunner-google
// Server to server. Windrunner signs a visitor in with its own Google client
// and posts { access_token, nonce }. We check with Google that the token was
// issued to Windrunner, let Strapi find or create the KeepSimple account for
// that Google identity, and answer with the same signed assertion the
// browser bridge issues. The KeepSimple session Strapi creates is discarded.

const MAX_TOKEN_LENGTH = 4096;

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
    logSso({ ok: status === 200, why: `google:${why}`, status, sub });
    return res.status(status).json(body);
  };

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(405, 'method', { error: 'invalid_request' });
  }

  const accessToken =
    typeof req.body?.access_token === 'string' ? req.body.access_token : '';
  const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce : '';
  if (
    !accessToken ||
    accessToken.length > MAX_TOKEN_LENGTH ||
    !SSO_STATE_PATTERN.test(nonce)
  ) {
    return reply(400, 'request', { error: 'invalid_request' });
  }

  const key = getSigningKey();
  if (!key || WINDRUNNER_GOOGLE_CLIENT_IDS.length === 0) {
    return reply(503, key ? 'no-client' : 'no-key', { error: 'server_error' });
  }

  let info;
  try {
    info = await fetchGoogleTokenInfo(accessToken);
  } catch {
    return reply(502, 'google', { error: 'temporarily_unavailable' });
  }
  if (!info) return reply(401, 'token', { error: 'invalid_token' });
  if (!isWindrunnerClient(info)) {
    return reply(403, 'client', { error: 'unauthorized_client' });
  }
  if (!isEmailVerified(info)) {
    return reply(403, 'email-unverified', { error: 'access_denied' });
  }

  let result;
  try {
    result = await strapiGoogleSignIn(accessToken);
  } catch {
    return reply(502, 'strapi', { error: 'temporarily_unavailable' });
  }
  if (result.kind === 'email-taken') {
    return reply(409, 'email-taken', { error: 'account_conflict' });
  }
  if (result.kind === 'refused') {
    return reply(401, 'strapi-refused', { error: 'invalid_token' });
  }

  const user = result.user as SsoUser & { blocked?: boolean };
  const sub = String(user.id);
  if (user.blocked) {
    return reply(403, 'blocked', { error: 'access_denied' }, sub);
  }
  const email = String(user.email || '').toLowerCase();
  if (!email || email !== String(info.email).toLowerCase()) {
    return reply(403, 'email-mismatch', { error: 'access_denied' }, sub);
  }

  // The account was reached through Google, so the address is verified
  // whatever method created it.
  const token = signWindrunnerAssertion(
    key,
    { ...user, provider: 'google' },
    nonce,
  );
  return reply(200, 'issued', { token }, sub);
}
