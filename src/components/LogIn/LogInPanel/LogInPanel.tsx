import { FC, ReactNode } from 'react';

import DiscordIcon from '@icons/DiscordIcon';
import GoogleIcon from '@icons/GoogleIcon';
import MailRuIcon from '@icons/MailRuIcon';
import XIcon from '@icons/XIcon';
import YandexIcon from '@icons/YandexIcon';

import MagicLinkEmailForm from '@components/LogIn/MagicLinkEmailForm';
import type { MagicLinkFormCopy } from '@components/LogIn/MagicLinkEmailForm/MagicLinkEmailForm';
import Modal from '@components/Modal';

import styles from './LogInPanel.module.scss';

type Provider = 'google' | 'discord' | 'twitter' | 'mailru' | 'yandex';

interface LogInPanelProps {
  copy: {
    logIn: Record<Provider | 'heading', string> & {
      errors: { generic: string };
    };
    magicLinkForm: MagicLinkFormCopy;
  };
  locale: 'en' | 'ru' | 'hy';
  onClose: () => void;
  onProvider: (provider: Provider) => void;
  error?: string;
}

const PROVIDERS: { id: Provider; icon: ReactNode }[] = [
  { id: 'google', icon: <GoogleIcon /> },
  { id: 'discord', icon: <DiscordIcon /> },
  { id: 'twitter', icon: <XIcon /> },
  { id: 'mailru', icon: <MailRuIcon /> },
  { id: 'yandex', icon: <YandexIcon /> },
];

const TITLE_ID = 'log-in-title';

// The one sign-in window of the site. Keepsimple pages and UX Core open it
// with their own copy and their own handling of a chosen provider.
const LogInPanel: FC<LogInPanelProps> = ({
  copy,
  locale,
  onClose,
  onProvider,
  error,
}) => (
  <Modal
    onClick={onClose}
    title={
      <span id={TITLE_ID} className={styles.title}>
        {copy.logIn.heading}
      </span>
    }
    labelledBy={TITLE_ID}
    hasHr
    wrapperClassName={styles.dialog}
    bodyClassName={styles.body}
    dataCy="login-modal"
  >
    <div className={styles.content}>
      {error && (
        <p
          className={styles.errorBanner}
          role="alert"
          data-cy="login-error-banner"
        >
          {error}
        </p>
      )}
      <div className={styles.providers}>
        {PROVIDERS.map(({ id, icon }) => (
          <button
            key={id}
            type="button"
            className={styles.provider}
            onClick={() => onProvider(id)}
          >
            <span className={styles.icon} aria-hidden="true">
              {icon}
            </span>
            <span className={styles.label}>{copy.logIn[id]}</span>
          </button>
        ))}
      </div>
      <MagicLinkEmailForm
        copy={copy.magicLinkForm}
        genericError={copy.logIn.errors.generic}
        locale={locale}
      />
    </div>
  </Modal>
);

export default LogInPanel;
