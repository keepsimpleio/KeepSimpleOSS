import ArrowRight from '@uxcore/assets/icons/ArrowRight';
import PersonAvatar from '@uxcore/components/PersonAvatar';
import PersonCard from '@uxcore/components/PersonCard';
import uxcatData from '@uxcore/data/uxcat';
import usePersonCard from '@uxcore/hooks/usePersonCard';
import { titleOf } from '@uxcore/lib/person';
import { sideOf, startRing, turnRing } from '@uxcore/lib/ring';
import type { TRouter } from '@uxcore/local-types/global';
import type { Person } from '@uxcore/local-types/uxcat-types/types';
import cn from 'classnames';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  FC,
  FocusEvent,
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import styles from './CertifiedCarousel.module.scss';

interface CertifiedCarouselProps {
  people: Person[];
}

// The turn itself is a CSS transition; the stylesheet drops the movement under
// prefers-reduced-motion and leaves the fade.
const MOST_ON_A_SIDE = 4;
const SWIPE_PX = 36;
/** React 19 knows `inert`, the installed React types do not yet. */
const OUT_OF_SIGHT = { inert: true } as object;
/** The turn, and a moment more. */
const TURN_MS = 340;

const CertifiedCarousel: FC<CertifiedCarouselProps> = ({ people }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const { certifiedTitle, lvlShort, previousPerson, nextPerson } =
    uxcatData[locale];

  const [ring, setRing] = useState(() => startRing(people.length));
  const swipeFrom = useRef<number | null>(null);
  const wasSwiped = useRef(false);
  const isTouch = useRef(false);
  const isTurnedByKey = useRef(false);
  const ringRef = useRef<HTMLDivElement>(null);
  const { frame, card, open, hover, leave, blur, close, closeFor, cardProps } =
    usePersonCard<HTMLElement>('over');

  const side = sideOf(people.length, MOST_ON_A_SIDE);
  const chosen = people[ring.findIndex(({ place }) => place === 0)];

  const turn = (by: number) => {
    if (people.length < 2) return;
    closeFor(TURN_MS);
    setRing(current => turnRing(current, by, side));
  };

  /** The middle does not move, unlike whoever is on the way to it. */
  const openChosen = (index: number) =>
    open(ringRef.current, people[index].username, () => people[index], 0);

  const handlePersonClick = (index: number) => {
    // The click that ends a swipe is not a choice.
    if (wasSwiped.current) return;
    if (ring[index].place === 0) {
      // A finger has no hover: the first tap shows the card.
      if (isTouch.current) {
        if (card) close();
        else openChosen(index);
        return;
      }
      router.push(`/user/${encodeURIComponent(people[index].username)}`);
      return;
    }
    turn(ring[index].place);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    isTurnedByKey.current = !!ringRef.current?.contains(event.target as Node);
    turn(event.key === 'ArrowRight' ? 1 : -1);
  };

  // Whoever the keys brought to the middle takes the focus along.
  useEffect(() => {
    if (!isTurnedByKey.current) return;
    isTurnedByKey.current = false;
    ringRef.current?.querySelector<HTMLElement>('[data-seat="0"]')?.focus();
  }, [ring]);

  const handleFocus = (event: FocusEvent, index: number) => {
    if (ring[index].place !== 0) return;
    if (event.target.matches(':focus-visible')) openChosen(index);
  };

  const handlePointerDown = (event: PointerEvent) => {
    isTouch.current = event.pointerType === 'touch';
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

  return (
    <section
      ref={frame}
      className={styles.certified}
      aria-label={certifiedTitle}
    >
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
          ref={ringRef}
          className={styles.ring}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endSwipe}
          onPointerCancel={endSwipe}
          onPointerLeave={endSwipe}
        >
          {people.map((person, index) => {
            const { username, picture } = person;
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
                {...(isHidden && OUT_OF_SIGHT)}
                tabIndex={place === 0 ? 0 : -1}
                onClick={() => handlePersonClick(index)}
                onPointerMove={event => hover(event, username, () => person)}
                onPointerLeave={leave}
                onFocus={event => handleFocus(event, index)}
                onBlur={blur}
              >
                <PersonAvatar
                  username={username}
                  picture={picture}
                  size={96}
                  className={styles.picture}
                />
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
        {/* Next in line after the person for the Tab key. */}
        {!!card && <PersonCard card={card} {...cardProps} />}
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
          {titleOf(chosen, locale)} ({lvlShort} {chosen.level})
        </span>
      </div>
    </section>
  );
};

export default CertifiedCarousel;
