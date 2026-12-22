// motion-passport: exempt — no motion of its own. AuthLoader draws it and has
// the reduced-motion branch.
import { useRouter } from 'next/router';
import { signIn, signOut, useSession } from 'next-auth/react';
import { FC, useContext, useEffect, useRef } from 'react';

import { deleteRedirectCookie, getRedirectCookie } from '@lib/cookies';

import { authenticate } from '@api/auth';

import AuthLoader from '@components/AuthLoader';
import { GlobalContext } from '@components/Context/GlobalContext';

const Auth: FC = () => {
  const { setAccountData, setToken } = useContext(GlobalContext);
  const { status } = useSession();
  const router = useRouter();
  const isFinishing = useRef(false);

  useEffect(() => {
    if (router.query.provider) {
      authenticateAndRedirect();
    }
  }, [status, router.query.provider]);

  const isEmbeddedBrowser = () => {
    const userAgent = navigator.userAgent || navigator.vendor;
    return /FBAN|FBAV|Instagram|LinkedIn|Line|WhatsApp|Telegram/i.test(
      userAgent,
    );
  };

  const authenticateAndRedirect = async () => {
    if (typeof window !== 'undefined') {
      const { provider } = router.query;

      if (!provider) {
        console.error('No provider found in query');
        return;
      }

      if (isEmbeddedBrowser()) {
        if (/Android/i.test(navigator.userAgent)) {
          window.location.href = `intent://${window.location.href.replace(
            'https://',
            '',
          )}#Intent;scheme=https;package=com.android.chrome;end;`;
        } else {
          const newWindow = window.open(window.location.href, '_blank');
          if (newWindow) {
            newWindow.opener = null;
            newWindow.focus();
          } else {
            window.location.href = window.location.href;
          }
          return;
        }
      }

      if (status === 'authenticated') {
        if (isFinishing.current) return;
        isFinishing.current = true;
        const result = await authenticate(setAccountData, setToken);

        // strict mode is off in this project, so the union doesn't narrow on
        // `ok`. `'code' in result` narrows to the failure variant.
        // An account another tab has signed in meanwhile stands.
        if ('code' in result && !localStorage.getItem('accessToken')) {
          // Tear down the next-auth session so the user can retry cleanly,
          // then bounce them back with an error code the LogIn modal renders.
          await signOut({ redirect: false });
          localStorage.removeItem('provider');
          const returnTo = getRedirectCookie() || '/';
          deleteRedirectCookie();
          const separator = returnTo.includes('?') ? '&' : '?';
          window.location.href = `${returnTo}${separator}authError=${result.code}`;
          return;
        }

        const redirectUrl = getRedirectCookie() || '/uxcore';
        deleteRedirectCookie();
        window.location.href = redirectUrl;
      } else if (status === 'unauthenticated') {
        signIn(provider as string); // Use the provider from query
      }
    }
  };

  useEffect(() => {
    const provider = router.query.provider as string;

    if (provider) {
      localStorage.setItem('provider', provider);
    }
  }, [router.query.provider]);

  // This page exists only to bounce through the provider, so the cover stays up
  // for every state it can be in — including `unauthenticated`, which fires
  // signIn() and leaves the visitor here until the provider takes over.
  return <AuthLoader />;
};

export default Auth;
