import Head from 'next/head';
import { useRouter } from 'next/router';
import { FC, useEffect, useState } from 'react';

import { setRedirectCookie } from '@lib/cookies';

import AuthLoader from '@components/AuthLoader';
import LogIn from '@components/LogIn';

// Windrunner sends a visitor here to sign in with their KeepSimple account.
// Signed in: the server confirms the session and we hand the visitor back to
// Windrunner with a signed assertion. Not signed in: the usual KeepSimple
// sign-in opens, and every sign-in path returns here through the redirect
// cookie. This page reads the session and never changes it.

const WindrunnerSso: FC = () => {
  const router = useRouter();
  const [showLogIn, setShowLogIn] = useState(false);

  useEffect(() => {
    if (!router.isReady) return;

    const askForSignIn = () => {
      setRedirectCookie(router.asPath);
      setShowLogIn(true);
    };

    const jwt = localStorage.getItem('accessToken');
    if (!jwt) {
      askForSignIn();
      return;
    }

    const state = Array.isArray(router.query.state)
      ? router.query.state[0]
      : router.query.state;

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
          askForSignIn();
          return;
        }
        if (typeof body?.redirect === 'string') {
          window.location.replace(body.redirect);
        }
      })
      .catch(() => askForSignIn());
  }, [router.isReady]);

  const handleLogInVisibility = (show: boolean) => {
    setShowLogIn(show);
    if (!show) router.back();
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
