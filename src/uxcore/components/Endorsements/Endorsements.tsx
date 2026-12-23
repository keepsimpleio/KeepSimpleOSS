import endorsementsData from '@uxcore/data/endorsements';
import type { Endorsement } from '@uxcore/local-types/data';
import type { TRouter } from '@uxcore/local-types/global';
import cn from 'classnames';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { FC, useEffect, useState } from 'react';

import landingPage from '@data/landingPage';

import styles from './Endorsements.module.scss';

interface EndorsementsProps {
  endorsements?: Endorsement[];
  /** What the page leaves free on the left: the corner of the diagram, or the
   * margin beside a centred column. */
  beside: 'diagram' | 'column';
}

const SHOWN_MS = 9000;
const DISMISSED_KEY = 'endorsementsDismissed';
/** React 19 knows `inert`, the installed React types do not yet. */
const OUT_OF_SIGHT = { inert: true } as object;

// A browser that refuses storage still hides the block until the page is left.
const wasDismissed = (): boolean => {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

const rememberDismissal = (): void => {
  try {
    sessionStorage.setItem(DISMISSED_KEY, '1');
  } catch {}
};

const Endorsements: FC<EndorsementsProps> = ({ endorsements = [], beside }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const { supportedBy } = landingPage[locale === 'ru' ? 'ru' : 'en'];
  const { dismiss } = endorsementsData[locale];
  // The server cannot know of a dismissal, so nothing is drawn until the
  // browser has been asked: a dismissed block never flashes.
  const [isShown, setIsShown] = useState(false);
  const [current, setCurrent] = useState(0);
  const [isHeld, setIsHeld] = useState(false);
  const count = endorsements.length;

  useEffect(() => setIsShown(!wasDismissed()), []);

  // Turns by itself, except while somebody is on it, the tab is in the
  // background, or the visitor asked for less motion.
  useEffect(() => {
    if (!isShown || isHeld || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setCurrent(index => (index + 1) % count);
    }, SHOWN_MS);
    return () => clearInterval(timer);
  }, [isShown, isHeld, count, current]);

  const handleDismiss = () => {
    rememberDismissal();
    setIsShown(false);
  };

  if (!count || !isShown) return null;

  return (
    <section
      className={cn(styles.endorsements, styles[beside], {
        [styles.narrow]: beside === 'diagram' && locale !== 'en',
      })}
      aria-label={supportedBy}
      onPointerEnter={() => setIsHeld(true)}
      onPointerLeave={() => setIsHeld(false)}
      onFocus={() => setIsHeld(true)}
      onBlur={() => setIsHeld(false)}
    >
      <div className={styles.slides}>
        {endorsements.map(({ name, quote, about, picture }, index) => (
          <figure
            key={name}
            className={cn(styles.slide, { [styles.shown]: index === current })}
            {...(index !== current && OUT_OF_SIGHT)}
          >
            <blockquote className={styles.quote}>{quote}</blockquote>
            <figcaption className={styles.person}>
              <Image
                src={`${process.env.NEXT_PUBLIC_STRAPI}${picture}`}
                alt=""
                width={48}
                height={48}
                className={styles.picture}
              />
              <span className={styles.words}>
                <strong className={styles.name}>{name}</strong>
                <span className={styles.about}>{about}</span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className={styles.controls}>
        {count > 1 && (
          <div className={styles.dots}>
            {endorsements.map(({ name }, index) => (
              <button
                key={name}
                type="button"
                className={styles.dot}
                aria-label={name}
                aria-current={index === current}
                onClick={() => setCurrent(index)}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          className={styles.dismiss}
          onClick={handleDismiss}
        >
          {dismiss}
        </button>
      </div>
    </section>
  );
};

export default Endorsements;
