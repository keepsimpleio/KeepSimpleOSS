import type { Person } from '@uxcore/local-types/uxcat-types/types';
import {
  CSSProperties,
  FocusEvent,
  PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

type Placement = 'over' | 'beside';

export type OpenCard = {
  person: Person;
  style: CSSProperties;
  side: 'above' | 'below' | 'beside';
  /** Opened in place of another one, or from the keyboard: no entrance. */
  isInstant: boolean;
};

type Load = () => Person | Promise<Person | null>;

const WIDTH = 320;
/** The tallest the card gets, to decide which side has room for it. */
const HEIGHT = 348;
const GAP = 12;
/** What the site header covers. */
const HEADER = 64;
/** Kept clear on the right of a table for its last column. */
const LAST_COLUMN = 136;
const OPEN_MS = 150;
const SWITCH_MS = 80;
const CLOSE_MS = 180;

const between = (value: number, least: number, most: number) =>
  Math.max(least, Math.min(value, Math.max(least, most)));

const placeCard = (
  frame: DOMRect,
  anchor: DOMRect,
  placement: Placement,
): Pick<OpenCard, 'style' | 'side'> => {
  const width = Math.min(WIDTH, frame.width);
  if (placement === 'beside') {
    const top = between(
      anchor.top + anchor.height / 2 - HEIGHT / 2,
      HEADER,
      window.innerHeight - HEIGHT - GAP,
    );
    return {
      side: 'beside',
      style: {
        width,
        top: top - frame.top,
        left: Math.max(0, frame.width - LAST_COLUMN - width),
      },
    };
  }
  const middle = anchor.left + anchor.width / 2 - frame.left;
  const left = between(middle - width / 2, 0, frame.width - width);
  const roomAbove = anchor.top - HEADER;
  const isAbove =
    roomAbove >= HEIGHT + GAP || roomAbove > window.innerHeight - anchor.bottom;
  return {
    side: isAbove ? 'above' : 'below',
    style: {
      width,
      left,
      ...(isAbove
        ? { bottom: frame.bottom - anchor.top + GAP }
        : { top: anchor.bottom - frame.top + GAP }),
      transformOrigin: `${middle - left}px ${isAbove ? '100%' : '0'}`,
    },
  };
};

// Only the timing lives here. The entrance is in PersonCard.module.scss, which
// keeps the fade alone under prefers-reduced-motion.

/** One card of a person at a time inside `frame`, opened by resting the
 * pointer on somebody and kept while the pointer is on the card itself. */
const usePersonCard = <T extends HTMLElement>(placement: Placement) => {
  const frame = useRef<T>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<OpenCard | null>(null);
  /** Whose card is open, and whose is open or on the way. */
  const shown = useRef('');
  const wanted = useRef('');
  const anchorRef = useRef<HTMLElement | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout>>();
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const quietUntil = useRef(0);

  const close = useCallback(() => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    wanted.current = '';
    shown.current = '';
    setCard(null);
  }, []);

  /** Closes, and ignores the pointer while people move under it. */
  const closeFor = useCallback(
    (ms: number) => {
      close();
      quietUntil.current = performance.now() + ms;
    },
    [close],
  );

  const open = (
    anchor: HTMLElement,
    username: string,
    load: Load,
    delay: number,
  ) => {
    clearTimeout(closeTimer.current);
    if (wanted.current === username) return;
    clearTimeout(openTimer.current);
    wanted.current = username;
    const loading = load();
    const show = async () => {
      const person = await loading;
      if (wanted.current !== username) return;
      if (!person || !frame.current || !anchor.isConnected) return close();
      const isInstant = !delay || !!shown.current;
      shown.current = username;
      anchorRef.current = anchor;
      setCard({
        person,
        isInstant,
        ...placeCard(
          frame.current.getBoundingClientRect(),
          anchor.getBoundingClientRect(),
          placement,
        ),
      });
    };
    openTimer.current = setTimeout(show, delay);
  };

  const hover = (
    event: PointerEvent<HTMLElement>,
    username: string,
    load: Load,
  ) => {
    // A finger does not hover, and a pressed button is a swipe.
    if (event.pointerType === 'touch' || event.buttons) return;
    if (performance.now() < quietUntil.current) return;
    const delay = shown.current ? SWITCH_MS : OPEN_MS;
    open(event.currentTarget, username, load, delay);
  };

  const leave = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    wanted.current = shown.current;
    if (shown.current) closeTimer.current = setTimeout(close, CLOSE_MS);
  };

  const keep = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    wanted.current = shown.current;
  };

  /** Focus that went nowhere is a press on something that takes none, and
   * must not take the card away from under the pointer. */
  const blur = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null;
    if (next && !cardRef.current?.contains(next)) close();
  };

  const isOpen = !!card;
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onPointerDown = (event: Event) => {
      const target = event.target as Node;
      if (cardRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      close();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', close);
    };
  }, [isOpen, close]);

  useEffect(
    () => () => {
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
      wanted.current = '';
    },
    [],
  );

  return {
    frame,
    card,
    open,
    hover,
    leave,
    blur,
    close,
    closeFor,
    cardProps: {
      ref: cardRef,
      onPointerEnter: keep,
      onPointerLeave: leave,
      onBlur: blur,
    },
  };
};

export default usePersonCard;
