import { useLayoutEffect, useState, useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * False while React is taking over the HTML the server sent, true from the
 * layout pass of that same commit, so what depends on it changes before the
 * browser paints. A component mounted later, by a click or a move inside the
 * site, is live from its first render.
 *
 * A dialog waits for it: a portal drawn during the takeover does not match the
 * server's HTML, and React then throws the whole page away and builds it again.
 */
export function useIsLive(): boolean {
  const isTakingOver = useSyncExternalStore(
    never,
    () => false,
    () => true,
  );
  const [isLive, setIsLive] = useState(!isTakingOver);
  useLayoutEffect(() => setIsLive(true), []);
  return isLive;
}
