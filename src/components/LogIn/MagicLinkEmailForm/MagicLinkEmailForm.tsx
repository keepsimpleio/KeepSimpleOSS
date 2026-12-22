import cn from 'classnames';
import { FC, FormEvent, useState } from 'react';

import { getReturnAddress, setRedirectCookie } from '@lib/cookies';

import { requestMagicLink } from '@api/auth';

import styles from './MagicLinkEmailForm.module.scss';

export type MagicLinkFormCopy = Record<
  | 'divider'
  | 'emailLabel'
  | 'emailPlaceholder'
  | 'submit'
  | 'submitting'
  | 'invalidEmail'
  | 'sentHeading'
  | 'sentBody'
  | 'limitReached',
  string
>;

interface MagicLinkEmailFormProps {
  copy: MagicLinkFormCopy;
  genericError: string;
  locale: 'en' | 'ru' | 'hy';
  className?: string;
}

type Status = 'idle' | 'submitting' | 'sent' | 'limitReached' | 'failed';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MagicLinkEmailForm: FC<MagicLinkEmailFormProps> = ({
  copy,
  genericError,
  locale,
  className,
}) => {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = email.trim();

    if (!EMAIL_REGEX.test(trimmed)) {
      setStatus('failed');
      setErrorMessage(copy.invalidEmail);
      return;
    }

    setStatus('submitting');
    setErrorMessage(null);

    const result = await requestMagicLink({ email: trimmed, locale });

    if (result.ok) {
      setRedirectCookie(getReturnAddress());
      setStatus('sent');
      return;
    }

    // strict mode is off in this project, so the union doesn't narrow on `ok`.
    // `'code' in result` narrows to the failure variant.
    if ('code' in result) {
      if (result.status === 429 || result.code === 'LIMIT_REACHED') {
        setStatus('limitReached');
        return;
      }

      if (result.status === 400) {
        setStatus('failed');
        setErrorMessage(copy.invalidEmail);
        return;
      }
    }

    // The address was fine and the request failed: say so, or the visitor
    // keeps correcting an email that has nothing wrong with it.
    setStatus('failed');
    setErrorMessage(genericError);
  };

  if (status === 'sent') {
    return (
      <div
        className={cn(styles.confirmation, className)}
        data-cy="magic-link-sent"
        role="status"
      >
        <h3 className={styles.confirmationHeading}>{copy.sentHeading}</h3>
        <p className={styles.confirmationBody}>{copy.sentBody}</p>
      </div>
    );
  }

  if (status === 'limitReached') {
    return (
      <p
        className={cn(styles.banner, className)}
        data-cy="magic-link-limit-reached"
        role="alert"
      >
        {copy.limitReached}
      </p>
    );
  }

  return (
    <div className={cn(styles.wrapper, className)}>
      <p className={styles.divider}>{copy.divider}</p>
      <form
        className={styles.form}
        onSubmit={handleSubmit}
        data-cy="magic-link-email-form"
        noValidate
      >
        <input
          id="magic-link-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          className={styles.input}
          value={email}
          onChange={e => {
            setEmail(e.target.value);
            if (status === 'failed') {
              setStatus('idle');
              setErrorMessage(null);
            }
          }}
          placeholder={copy.emailPlaceholder}
          aria-label={copy.emailLabel}
          aria-invalid={errorMessage ? true : undefined}
          aria-describedby="magic-link-email-error"
          required
          data-cy="magic-link-email-input"
        />
        <button
          type="submit"
          className={styles.submit}
          disabled={status === 'submitting'}
          data-cy="magic-link-email-submit"
        >
          {status === 'submitting' ? copy.submitting : copy.submit}
        </button>
      </form>
      {/* The line is always there, so a message does not move the window. */}
      <p id="magic-link-email-error" className={styles.error} role="alert">
        {errorMessage && (
          <span data-cy="magic-link-email-error">{errorMessage}</span>
        )}
      </p>
    </div>
  );
};

export default MagicLinkEmailForm;
