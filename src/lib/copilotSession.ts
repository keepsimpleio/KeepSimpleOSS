/* Who is on the other end of a Copilot request. The browser session is an
   id we issued ourselves; anything else in that cookie, or in the thread id
   the widget sends, is not one and is not written to the analytics. */

import { randomUUID } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';

import { COPILOT_COOKIE } from '@lib/session/cookieName';
import { cookieJwt, handleOf } from '@lib/session/server';

const COOKIE_MAX_AGE = 30 * 24 * 60 * 60;
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
/** What the widget makes where crypto.randomUUID is missing. */
const FALLBACK_THREAD = /^th-\d{10,16}(-[a-z\d]{1,12})?$/;

const isHttps = (req: NextApiRequest): boolean => {
  const proto = [req.headers['x-forwarded-proto']].flat()[0];
  if (proto === 'https') return true;
  return Boolean((req.socket as { encrypted?: boolean })?.encrypted);
};

/** The browser's session id, issued on its first request. */
export const ensureSid = (req: NextApiRequest, res: NextApiResponse) => {
  const held = req.cookies?.[COPILOT_COOKIE];
  if (held && UUID.test(held)) return held;
  const sid = randomUUID();
  const secure = isHttps(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COPILOT_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}${secure}`,
  );
  return sid;
};

/** The thread the widget names, or the browser's session when it names none. */
export const threadOf = (value: unknown, sid: string): string =>
  typeof value === 'string' && (UUID.test(value) || FALLBACK_THREAD.test(value))
    ? value
    : sid;

const EMAIL_TTL_MS = 60 * 60 * 1000;
const EMAILS_KEPT = 2000;
const STRAPI_TIMEOUT_MS = 3000;
const emails = new Map<string, { at: number; email: string | null }>();

/** The email of the signed-in account, confirmed by the CMS, whichever way
 * the visitor signed in. Null for a guest. Never rejects. */
export async function accountEmail(
  req: NextApiRequest,
): Promise<string | null> {
  const jwt = cookieJwt(req);
  if (!jwt) return null;
  const key = handleOf(jwt);
  const known = emails.get(key);
  if (known && Date.now() - known.at < EMAIL_TTL_MS) return known.email;
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_STRAPI}/api/users/me`, {
      headers: { Authorization: `Bearer ${jwt}` },
      signal: AbortSignal.timeout(STRAPI_TIMEOUT_MS),
    });
    // An outage is asked about again; a refused token is not.
    if (!r.ok && r.status !== 401 && r.status !== 403) return null;
    const user = r.ok ? await r.json() : null;
    const email = typeof user?.email === 'string' ? user.email : null;
    if (emails.size >= EMAILS_KEPT) emails.clear();
    emails.set(key, { at: Date.now(), email });
    return email;
  } catch {
    return null;
  }
}
