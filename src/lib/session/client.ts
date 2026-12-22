/* The page's side of the account session. What the page keeps under
   `accessToken` is a handle, not the token: see session/server.ts. */

import { removeCookie } from '@lib/library/cookie';

const KEY = 'accessToken';
/** Set while a sign-out has not reached the server yet. */
const ENDING = 'sessionEnding';
const isHandle = (value: string) => value.startsWith('ks_');

/** The address a signed-in request goes to: the same one, asked through our
 * own server, which adds the account's token. */
export const accountUrl = (url: string): string => {
  const cms = `${process.env.NEXT_PUBLIC_STRAPI}/api/`;
  if (url.startsWith(cms)) return `/api/account/cms/${url.slice(cms.length)}`;
  const uxcat = process.env.NEXT_PUBLIC_UXCAT_API;
  if (uxcat && url.startsWith(uxcat)) {
    return `/api/account/uxcat/${url.slice(uxcat.length).replace(/^\/+/, '')}`;
  }
  return url;
};

/** One change of session at a time across the tabs of a browser, so a slow
 * answer to an earlier one cannot land on top of a later one. */
export const changeSession = <T>(change: () => Promise<T>): Promise<T> =>
  navigator.locks
    ? (navigator.locks.request('ks-session', change) as Promise<T>)
    : change();

/** Keep this the only writer, and call it inside changeSession, so that the
 * page's handle and the cookie always change together. */
const storeSession = (handle: string): void => {
  localStorage.setItem(KEY, handle);
  localStorage.removeItem(ENDING);
};

/** Asks one of our sign-in routes. A session in the answer is kept here;
 * the caller gets the answer either way. */
export const requestSession = (
  address: string,
  body: Record<string, unknown> = {},
): Promise<{ response: Response; body: any }> =>
  changeSession(async () => {
    const response = await fetch(address, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = await response.json().catch(() => null);
    if (response.ok && answer?.session) storeSession(answer.session);
    return { response, body: answer };
  });

const closeCookie = async (): Promise<void> => {
  // Somebody may have signed in while this waited its turn.
  if (localStorage.getItem(KEY)) return;
  const response = await fetch('/api/session', {
    method: 'DELETE',
    keepalive: true,
  }).catch(() => null);
  if (response?.ok) localStorage.removeItem(ENDING);
};

/** Signs out: the page's handle and the cookie behind it. A sign-out the
 * server did not hear is repeated on the next page load. */
export const endSession = async (): Promise<void> => {
  localStorage.setItem(ENDING, '1');
  localStorage.removeItem(KEY);
  removeCookie(KEY);
  await changeSession(closeCookie);
};

/** Runs on every page load: finishes a sign-out that did not get through, and
 * moves a token kept from before this change into the cookie. Until the move
 * works the token goes on working as it is, so nobody is signed out. */
export const settleSession = async (): Promise<void> => {
  // Left behind by earlier versions of the sign-in.
  localStorage.removeItem('googleToken');
  localStorage.removeItem('provider');
  removeCookie(KEY);
  const held = localStorage.getItem(KEY);
  if (!held && localStorage.getItem(ENDING)) {
    await changeSession(closeCookie);
    return;
  }
  if (!held || isHandle(held)) return;
  await changeSession(moveIntoCookie);
};

const moveIntoCookie = async (): Promise<void> => {
  // Another tab may have moved it, or signed in or out, by now.
  const held = localStorage.getItem(KEY);
  if (!held || isHandle(held)) return;
  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${held}` },
    });
    if (!response.ok) return;
    const { session } = await response.json();
    if (session && localStorage.getItem(KEY) === held) storeSession(session);
  } catch {
    /* the next page load tries again */
  }
};
