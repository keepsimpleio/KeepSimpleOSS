import type { NextApiRequest, NextApiResponse } from 'next';
import { getToken } from 'next-auth/jwt';

import { isSameOrigin, openSession, strapiMessage } from '@lib/session/server';

const TIMEOUT_MS = 15_000;

/** POST: turns a finished provider sign-in (Google, Discord, ...) into an
 * account session. The provider's own token stays on the server. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ code: 'METHOD' });
  }
  if (!isSameOrigin(req)) return res.status(403).json({ code: 'ORIGIN' });

  const signIn = await getToken({ req }).catch(() => null);
  if (
    typeof signIn?.provider !== 'string' ||
    typeof signIn.accessToken !== 'string'
  ) {
    return res.status(401).json({ code: 'NO_PROVIDER' });
  }

  let status: number;
  let body: any;
  try {
    const query = new URLSearchParams({ access_token: signIn.accessToken });
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_STRAPI}/api/auth/${encodeURIComponent(signIn.provider)}/callback?${query}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    status = response.status;
    body = await response.json().catch(() => null);
  } catch {
    return res.status(502).json({ code: 'NETWORK_ERROR' });
  }

  const session = body?.user ? openSession(req, res, body.jwt) : null;
  if (session) return res.status(200).json({ session, user: body.user });

  // Strapi refuses the callback when the email already belongs to another
  // sign-in method. The page tells the visitor to use that one.
  const message = strapiMessage(body);
  return res.status(status >= 400 && status < 500 ? status : 502).json({
    code: /taken|exist/i.test(message) ? 'EMAIL_TAKEN' : 'AUTH_FAILED',
    message,
  });
}
