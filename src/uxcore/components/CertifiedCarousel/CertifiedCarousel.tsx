import ArrowRight from '@uxcore/assets/icons/ArrowRight';
import uxcatData from '@uxcore/data/uxcat';
import { sideOf, startRing, turnRing } from '@uxcore/lib/ring';
import type { TRouter } from '@uxcore/local-types/global';
import type { CertifiedPerson } from '@uxcore/local-types/uxcat-types/types';
import cn from 'classnames';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FC, KeyboardEvent, PointerEvent, useRef, useState } from 'react';

import styles from './CertifiedCarousel.module.scss';

interface CertifiedCarouselProps {
  people: CertifiedPerson[];
}

// The turn itself is a CSS transition; the stylesheet drops the movement under
// prefers-reduced-motion and leaves the fade.
const MOST_ON_A_SIDE = 4;
const SWIPE_PX = 36;

/** Google serves the picture at the size its address asks for. */
const sharpPicture = (url: string) => url.replace(/=s\d+-c$/, '=s192-c');

const CertifiedCarousel: FC<CertifiedCarouselProps> = ({ people }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const {
    certifiedTitle,
    certifiedLevel,
    lvlShort,
    previousPerson,
    nextPerson,
  } = uxcatData[locale];

  const [ring, setRing] = useState(() => startRing(people.length));
  const [brokenPictures, setBrokenPictures] = useState<string[]>([]);
  const swipeFrom = useRef<number | null>(null);
  const wasSwiped = useRef(false);

  const side = sideOf(people.length, MOST_ON_A_SIDE);
  const chosen = people[ring.findIndex(({ place }) => place === 0)];

  const turn = (by: number) => {
    if (people.length > 1) setRing(current => turnRing(current, by, side));
  };

  const handlePersonClick = (index: number) => {
    // The click that ends a swipe is not a choice.
    if (wasSwiped.current) return;
    if (ring[index].place === 0) {
      router.push(`/user/${encodeURIComponent(people[index].username)}`);
      return;
    }
    turn(ring[index].place);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    turn(event.key === 'ArrowRight' ? 1 : -1);
  };

  const handlePointerDown = (event: PointerEvent) => {
    swipeFrom.current = event.clientX;
    wasSwiped.current = false;
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (swipeFrom.current === null) return;
    const moved = event.clientX - swipeFrom.current;
    if (Math.abs(moved) < SWIPE_PX) return;
    wasSwiped.current = true;
    // Counting starts over, so a longer swipe passes more people.
    swipeFrom.current = event.clientX;
    turn(moved < 0 ? 1 : -1);
  };

  const endSwipe = () => {
    swipeFrom.current = null;
  };

  if (!chosen) return null;

  const title =
    !chosen.title || chosen.title === uxcatData.en.certifiedLevel
      ? certifiedLevel
      : chosen.title;

  return (
    <section className={styles.certified} aria-label={certifiedTitle}>
      <h3 className={styles.title}>{certifiedTitle}</h3>
      <div className={styles.stage} onKeyDown={handleKeyDown}>
        <button
          type="button"
          className={cn(styles.arrow, styles.previous)}
          aria-label={previousPerson}
          onClick={() => turn(-1)}
        >
          <ArrowRight />
        </button>
        <div
          className={styles.ring}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endSwipe}
          onPointerCancel={endSwipe}
          onPointerLeave={endSwipe}
        >
          {people.map(({ username, picture }, index) => {
            const { place, isWrapped } = ring[index];
            const isHidden = Math.abs(place) > side;
            const seat = Math.max(-side - 1, Math.min(side + 1, place));
            return (
              <button
                key={username}
                type="button"
                className={cn(styles.person, {
                  [styles.wrapped]: isWrapped,
                  [styles.hidden]: isHidden,
                })}
                data-seat={seat}
                aria-label={username}
                aria-pressed={place === 0}
                aria-hidden={isHidden}
                tabIndex={place === 0 ? 0 : -1}
                onClick={() => handlePersonClick(index)}
              >
                {picture && !brokenPictures.includes(username) ? (
                  <Image
                    src={sharpPicture(picture)}
                    alt=""
                    width={96}
                    height={96}
                    draggable={false}
                    className={styles.picture}
                    onError={() =>
                      setBrokenPictures(names => [...names, username])
                    }
                  />
                ) : (
                  <span className={styles.letter}>
                    {username.charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
            );
          })}
          <Image
            src="/assets/uxcat/milestone.png"
            alt=""
            width={40}
            height={40}
            draggable={false}
            className={styles.badge}
          />
        </div>
        <button
          type="button"
          className={styles.arrow}
          aria-label={nextPerson}
          onClick={() => turn(1)}
        >
          <ArrowRight />
        </button>
      </div>
      <div className={styles.chosen} aria-live="polite">
        <Link
          href={`/user/${encodeURIComponent(chosen.username)}`}
          className={styles.name}
        >
          {chosen.username}
        </Link>
        <span className={styles.level}>
          {title} ({lvlShort} {chosen.level})
        </span>
      </div>
    </section>
  );
};

export default CertifiedCarousel;
