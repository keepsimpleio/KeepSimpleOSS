/* The page's side of the account session. What the page keeps under
   `accessToken` is a handle, not the token: see session/server.ts. */

import { removeCookie } from '@lib/library/cookie';

const KEY = 'accessToken';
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

/** Keep this the only writer: every way of signing in ends here. */
export const storeSession = (handle: string): void => {
  localStorage.setItem(KEY, handle);
};

/** Forgets the account in this browser's page storage only. */
export const forgetSession = (): void => {
  localStorage.removeItem(KEY);
  localStorage.removeItem('googleToken');
  localStorage.removeItem('provider');
  removeCookie(KEY);
};

/** Signs out: the page's handle and the cookie behind it. */
export const endSession = async (): Promise<void> => {
  forgetSession();
  await changeSession(() =>
    fetch('/api/session', { method: 'DELETE', keepalive: true }),
  ).catch(() => undefined);
};

/** Moves a token kept from before this change into the cookie. Until that
 * works the token goes on working as it is, so nobody is signed out. */
export const adoptSession = async (): Promise<void> => {
  localStorage.removeItem('googleToken');
  removeCookie(KEY);
  const held = localStorage.getItem(KEY);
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
