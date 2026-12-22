/* Server-only. The account's token (the Strapi JWT) lives in a cookie no
   script can read. The page holds a handle instead: a fingerprint of the
   token, good for nothing without the cookie next to it. A request carries
   both, and they must match, so another site cannot send one on the
   visitor's behalf, and a tab left on the previous account is refused rather
   than served as the new one. */

import { createHash } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';

import { SESSION_COOKIE } from '@lib/session/cookieName';

const HANDLE_PREFIX = 'ks_';
const JWT = /^[\w-]+\.[\w-]+\.[\w-]+$/;
const MAX_JWT_LENGTH = 3500;
const DEFAULT_AGE_S = 30 * 24 * 60 * 60;

const isJwt = (value: string): boolean =>
  value.length <= MAX_JWT_LENGTH && JWT.test(value);

/** The same token always gives the same handle, so two tabs that move the
 * same session into the cookie at once end up agreeing. */
export const handleOf = (jwt: string): string =>
  HANDLE_PREFIX + createHash('sha256').update(jwt).digest('hex').slice(0, 40);

/** The CMS calls carry it as a bearer, the UXCAT calls in their own header. */
const bearerOf = (req: NextApiRequest): string | null => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim() || null;
  const own = req.headers.accesstoken;
  return typeof own === 'string' ? own.trim() || null : null;
};

/** The token in the cookie, whoever is asking. Not enough to act on. */
export const cookieJwt = (req: NextApiRequest): string | null => {
  const jwt = req.cookies?.[SESSION_COOKIE];
  return jwt && isJwt(jwt) ? jwt : null;
};

/** The token this request may act with, or null. A page opened before the
 * token moved into the cookie still sends the token itself. */
export const sessionJwt = (req: NextApiRequest): string | null => {
  const bearer = bearerOf(req);
  if (!bearer) return null;
  if (isJwt(bearer)) return bearer;
  const jwt = cookieJwt(req);
  return jwt && handleOf(jwt) === bearer ? jwt : null;
};

const secondsLeft = (jwt: string): number => {
  try {
    const { exp } = JSON.parse(
      Buffer.from(jwt.split('.')[1], 'base64url').toString(),
    ) as { exp?: number };
    if (typeof exp !== 'number') return DEFAULT_AGE_S;
    return Math.max(0, Math.floor(exp - Date.now() / 1000));
  } catch {
    return 0;
  }
};

const cookie = (name: string, value: string, maxAge: number): string =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

/** Puts the token into the cookie and answers the page's handle. Null for a
 * token that is malformed or has run out. */
export const openSession = (
  res: NextApiResponse,
  jwt: unknown,
): string | null => {
  if (typeof jwt !== 'string' || !isJwt(jwt)) return null;
  const age = secondsLeft(jwt);
  if (age === 0) return null;
  res.setHeader('Set-Cookie', cookie(SESSION_COOKIE, jwt, age));
  return handleOf(jwt);
};

export const closeSession = (res: NextApiResponse): void => {
  res.setHeader('Set-Cookie', cookie(SESSION_COOKIE, '', 0));
};

/** Against the host this request was served on, so it holds on every
 * environment whatever NEXTAUTH_URL says. */
export const isSameOrigin = (req: NextApiRequest): boolean => {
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

/** What Strapi said went wrong, wherever this version of it put the text. */
export const strapiMessage = (body: any): string =>
  body?.error?.message ||
  body?.message?.[0]?.messages?.[0]?.message ||
  (typeof body?.message === 'string' ? body.message : '') ||
  '';
