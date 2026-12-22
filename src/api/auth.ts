import { signOut } from 'next-auth/react';

import {
  accountUrl,
  changeSession,
  endSession,
  storeSession,
} from '@lib/session/client';

type MagicLinkLocale = 'en' | 'ru' | 'hy';

export type MagicLinkConsumeData =
  | { session: string; user: any }
  | { requiresProfile: true; registrationToken: string; email: string };

export type MagicLinkResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; status: number; message?: string };

export const logout = async (): Promise<void> => {
  const ended = endSession();
  window.dispatchEvent(new Event('auth:expired'));
  try {
    await Promise.all([ended, signOut({ redirect: false, callbackUrl: '/' })]);
  } finally {
    window.location.reload();
  }
};

// Shared by the provider and magic-link flows, so that both leave the page in
// the same state once an account is signed in.
export const enterAccount = (
  session: string,
  user: any,
  setAccountData: (value: any) => void,
  setToken: (value: any) => void,
): void => {
  storeSession(session);
  setAccountData(user);
  setToken(session);
};

export type AuthenticateErrorCode =
  | 'EMAIL_TAKEN'
  | 'NO_PROVIDER'
  | 'AUTH_FAILED'
  | 'NETWORK_ERROR';

export type AuthenticateResult =
  | { ok: true }
  | { ok: false; code: AuthenticateErrorCode; message?: string };

/** Finishes a provider sign-in. The server knows which provider it was and
 * holds the provider's token; the page only asks. */
export const authenticate = async (
  setAccountData: (value: any) => void,
  setToken: (value: any) => void,
): Promise<AuthenticateResult> => {
  try {
    const response = await changeSession(() =>
      fetch('/api/session/provider', { method: 'POST' }),
    );
    const body = await response.json().catch(() => null);
    if (response.ok && body?.session && body?.user) {
      enterAccount(body.session, body.user, setAccountData, setToken);
      return { ok: true };
    }
    return {
      ok: false,
      code: body?.code ?? 'AUTH_FAILED',
      message: body?.message,
    };
  } catch (e: any) {
    console.error(e);
    return { ok: false, code: 'NETWORK_ERROR', message: e?.message };
  }
};

const magicLinkUrl = (path: string) =>
  `${process.env.NEXT_PUBLIC_STRAPI}/api/auth/magic-link/${path}`;

const parseError = async (
  response: Response,
): Promise<{ code: string; status: number; message?: string }> => {
  let body: any = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return {
    code: body?.error?.code || body?.code || 'UNKNOWN_ERROR',
    status: response.status,
    message: body?.error?.message || body?.message,
  };
};

export const requestMagicLink = async ({
  email,
  locale,
}: {
  email: string;
  locale: MagicLinkLocale;
}): Promise<MagicLinkResult<null>> => {
  try {
    const response = await fetch(magicLinkUrl('request'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, locale }),
    });
    if (!response.ok) {
      return { ok: false, ...(await parseError(response)) };
    }
    return { ok: true, data: null };
  } catch (e: any) {
    return { ok: false, code: 'NETWORK_ERROR', status: 0, message: e?.message };
  }
};

export const consumeMagicLink = async (
  token: string,
): Promise<MagicLinkResult<MagicLinkConsumeData>> => {
  try {
    const response = await changeSession(() =>
      fetch('/api/session/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 'consume', token }),
      }),
    );
    if (!response.ok) {
      return { ok: false, ...(await parseError(response)) };
    }
    const data = await response.json();
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, code: 'NETWORK_ERROR', status: 0, message: e?.message };
  }
};

export const completeMagicLinkRegistration = async ({
  registrationToken,
  name,
  surname,
}: {
  registrationToken: string;
  name: string;
  surname: string;
}): Promise<MagicLinkResult<{ session: string; user: any }>> => {
  try {
    const response = await changeSession(() =>
      fetch('/api/session/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          step: 'complete-registration',
          registrationToken,
          name,
          surname,
        }),
      }),
    );
    if (!response.ok) {
      return { ok: false, ...(await parseError(response)) };
    }
    const data = await response.json();
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, code: 'NETWORK_ERROR', status: 0, message: e?.message };
  }
};

const twitterEmailChangeUrl = (path: string) =>
  `${process.env.NEXT_PUBLIC_STRAPI}/api/auth/twitter/email-change/${path}`;

export const requestTwitterEmailChange = async ({
  email,
  locale,
  token,
}: {
  email: string;
  locale: MagicLinkLocale;
  token: string;
}): Promise<MagicLinkResult<null>> => {
  try {
    const response = await fetch(accountUrl(twitterEmailChangeUrl('request')), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ email, locale }),
    });
    if (!response.ok) {
      return { ok: false, ...(await parseError(response)) };
    }
    return { ok: true, data: null };
  } catch (e: any) {
    return { ok: false, code: 'NETWORK_ERROR', status: 0, message: e?.message };
  }
};

export const confirmTwitterEmailChange = async (
  token: string,
): Promise<MagicLinkResult<{ email: string }>> => {
  try {
    const response = await fetch(twitterEmailChangeUrl('confirm'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!response.ok) {
      return { ok: false, ...(await parseError(response)) };
    }
    const data = await response.json();
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, code: 'NETWORK_ERROR', status: 0, message: e?.message };
  }
};
