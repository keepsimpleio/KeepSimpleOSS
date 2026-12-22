import { useRouter } from 'next/router';
import { signOut, useSession } from 'next-auth/react';
import React, { FC, useContext } from 'react';

import { getReturnAddress, setRedirectCookie } from '@lib/cookies';

import auth from '@data/auth';

import { GlobalContext } from '@components/Context/GlobalContext';

import type { LogInProps } from './LogIn.types';
import LogInPanel from './LogInPanel';

const LogIn: FC<LogInProps> = ({ setShowLogIn }) => {
  const { accountData } = useContext(GlobalContext);
  const router = useRouter();
  const { data: session } = useSession();
  const locale = router.locale === 'ru' ? 'ru' : 'en';
  const copy = auth[locale].logIn;

  const queryAuthError = Array.isArray(router.query.authError)
    ? router.query.authError[0]
    : router.query.authError;
  const rawAuthError = queryAuthError ? String(queryAuthError) : undefined;
  const errorBannerMessage = (() => {
    if (!rawAuthError) return undefined;
    if (rawAuthError === 'EMAIL_TAKEN') return copy.errors.emailTaken;
    if (
      rawAuthError === 'AUTH_FAILED' ||
      rawAuthError === 'NO_PROVIDER' ||
      rawAuthError === 'NETWORK_ERROR'
    ) {
      return copy.errors.generic;
    }
    // Free-text messages (e.g. from MagicLinkProfileForm) come through as-is.
    return rawAuthError;
  })();

  const handleClose = () => {
    setShowLogIn(false);
    if (router.query.authError) {
      const { authError, ...rest } = router.query;
      router.replace({ pathname: router.pathname, query: rest }, undefined, {
        shallow: true,
      });
    }
  };

  const handleProviderSignIn = async (provider: string) => {
    setRedirectCookie(getReturnAddress());

    if (session && accountData === null) {
      await signOut({ redirect: false });

      localStorage.removeItem('accessToken');
      sessionStorage.clear();
      document.cookie =
        'next-auth.session-token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';

      setTimeout(() => {
        router.replace(`/auth?provider=${provider}`);
      }, 100);
    } else {
      router.push(`/auth?provider=${provider}`);
    }
  };

  return (
    <LogInPanel
      copy={auth[locale]}
      locale={locale}
      onClose={handleClose}
      onProvider={handleProviderSignIn}
      error={errorBannerMessage}
    />
  );
};

export default LogIn;
