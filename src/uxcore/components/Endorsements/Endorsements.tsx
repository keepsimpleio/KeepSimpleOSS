import type { Endorsement } from '@uxcore/local-types/data';
import type { TRouter } from '@uxcore/local-types/global';
import cn from 'classnames';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { FC, useEffect, useState } from 'react';

import landingPage from '@data/landingPage';

import styles from './Endorsements.module.scss';

interface EndorsementsProps {
  endorsements: Endorsement[];
}

const SHOWN_MS = 9000;
/** React 19 knows `inert`, the installed React types do not yet. */
const OUT_OF_SIGHT = { inert: true } as object;

const Endorsements: FC<EndorsementsProps> = ({ endorsements }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const { supportedBy } = landingPage[locale === 'ru' ? 'ru' : 'en'];
  const [current, setCurrent] = useState(0);
  const [isHeld, setIsHeld] = useState(false);
  const count = endorsements.length;

  // Turns by itself, except while somebody is on it, the tab is in the
  // background, or the visitor asked for less motion.
  useEffect(() => {
    if (isHeld || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setCurrent(index => (index + 1) % count);
    }, SHOWN_MS);
    return () => clearInterval(timer);
  }, [isHeld, count, current]);

  if (!count) return null;

  return (
    <section
      className={cn(styles.endorsements, { [styles.narrow]: locale !== 'en' })}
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
    </section>
  );
};

export default Endorsements;
