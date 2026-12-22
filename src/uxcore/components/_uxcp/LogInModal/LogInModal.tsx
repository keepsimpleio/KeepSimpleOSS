import { GlobalContext } from '@uxcore/components/Context/GlobalContext';
import auth from '@uxcore/data/auth';
import { getReturnAddress, setRedirectCookie } from '@uxcore/lib/cookies';
import { handleMixpanelSignUp, trackLogInSource } from '@uxcore/lib/mixpanel';
import { TRouter } from '@uxcore/local-types/global';
import { useRouter } from 'next/router';
import { signOut, useSession } from 'next-auth/react';
import { FC, useContext } from 'react';

import LogInPanel from '@components/LogIn/LogInPanel';

type LoginModalProps = {
  setShowModal: (showModal: boolean) => void;
  source?: string;
};
const LogInModal: FC<LoginModalProps> = ({ setShowModal, source }) => {
  const { locale } = useRouter() as TRouter;
  const { accountData } = useContext(GlobalContext);
  const router = useRouter();
  const { data: session } = useSession();

  const handleClose = () => {
    setShowModal(false);
  };

  const handleProviderSignIn = async (
    provider: string,
    logInSource: string,
  ) => {
    setRedirectCookie(getReturnAddress());

    if (session && accountData === null) {
      await signOut({ redirect: false });

      localStorage.removeItem('accessToken');
      sessionStorage.clear();

      router.replace(`/auth?provider=${provider}`);
      handleMixpanelSignUp(provider);
      trackLogInSource(logInSource);
      return;
    }

    router.push(`/auth?provider=${provider}`);
    handleMixpanelSignUp(provider);
    trackLogInSource(logInSource);
  };

  return (
    <LogInPanel
      copy={auth[locale] ?? auth.en}
      locale={locale}
      onClose={handleClose}
      onProvider={provider => handleProviderSignIn(provider, source)}
    />
  );
};
export default LogInModal;
