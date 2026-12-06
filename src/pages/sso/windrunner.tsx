import Head from 'next/head';
import { useRouter } from 'next/router';
import { FC, useEffect, useState } from 'react';

import { deleteRedirectCookie } from '@lib/cookies';
import { getAccessToken, removeCookie } from '@lib/library/cookie';

import AuthLoader from '@components/AuthLoader';
import LogIn from '@components/LogIn';

// Windrunner sends a visitor here to sign in with their KeepSimple account.
// Signed in: the server confirms the session and we hand the visitor back to
// Windrunner with a signed assertion. Not signed in: the usual KeepSimple
// sign-in opens, and every sign-in path returns here through the redirect
// cookie. The only session change this page makes is the one the app already
// makes everywhere: a token Strapi refuses is dropped.

// An emailed sign-in link lives 15 minutes; the return cookie outlives it so
// a visitor who signs in by email still comes back to Windrunner.
const RETURN_COOKIE_SECONDS = 30 * 60;

// Used only when the server could not be reached to name the callback.
const FALLBACK_CALLBACK = 'https://windrunner.si/auth/keepsimple';

const rememberReturn = (path: string) => {
  document.cookie = `redirectAfterLogin=${encodeURIComponent(
    path,
  )}; path=/; max-age=${RETURN_COOKIE_SECONDS}`;
};

const WindrunnerSso: FC = () => {
  const router = useRouter();
  const [showLogIn, setShowLogIn] = useState(false);

  useEffect(() => {
    if (!router.isReady) return;
    let cancelled = false;

    const askForSignIn = () => {
      if (cancelled) return;
      rememberReturn(router.asPath);
      setShowLogIn(true);
    };

    const state = Array.isArray(router.query.state)
      ? router.query.state[0]
      : router.query.state;

    const leave = (url?: string) => {
      if (cancelled) return;
      if (url) {
        window.location.replace(url);
        return;
      }
      const params = new URLSearchParams({ error: 'temporarily_unavailable' });
      if (state) params.set('state', state);
      window.location.replace(`${FALLBACK_CALLBACK}#${params}`);
    };

    const jwt = getAccessToken();
    if (!jwt) {
      askForSignIn();
      return;
    }

    fetch('/api/sso/windrunner', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
      body: JSON.stringify({ state: state ?? '' }),
    })
      .then(async response => {
        const body = await response.json().catch(() => null);
        if (response.status === 401) {
          // Strapi refused this token: drop it the way the rest of the app
          // does, so the sign-in below starts clean instead of stalling on
          // a dead session.
          if (getAccessToken() === jwt) {
            localStorage.removeItem('accessToken');
            removeCookie('accessToken');
            window.dispatchEvent(new Event('auth:expired'));
          }
          askForSignIn();
          return;
        }
        if (getAccessToken() !== jwt) {
          // The account changed in another tab while we waited: start over
          // with the session the browser holds now.
          if (!cancelled) window.location.reload();
          return;
        }
        leave(typeof body?.redirect === 'string' ? body.redirect : undefined);
      })
      .catch(() => leave());

    return () => {
      cancelled = true;
    };
  }, [router.isReady]);

  const handleLogInVisibility = (show: boolean) => {
    setShowLogIn(show);
    if (!show) {
      deleteRedirectCookie();
      router.back();
    }
  };

  return (
    <>
      <Head>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      {showLogIn ? (
        <LogIn setShowLogIn={handleLogInVisibility} />
      ) : (
        <AuthLoader />
      )}
    </>
  );
};

export default WindrunnerSso;
