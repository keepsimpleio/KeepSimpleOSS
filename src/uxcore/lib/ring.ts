/* Places on a ring of people: 0 is the middle, negative is to the left. */

export type RingPlace = {
  place: number;
  /** Came round from the far side, so it appears in place instead of
   * travelling across everybody else. */
  isWrapped: boolean;
};

/** The shortest way round from the middle. */
const nearest = (place: number, count: number): number => {
  const onRing = ((place % count) + count) % count;
  return onRing > count / 2 ? onRing - count : onRing;
};

/** How many people are seen on each side. The ring keeps at least one out of
 * sight, or there would be nowhere to come round. */
export const sideOf = (count: number, most: number): number =>
  Math.min(most, Math.max(0, Math.floor((count - 1) / 2)));

export const startRing = (count: number): RingPlace[] =>
  Array.from({ length: count }, (_, index) => ({
    place: nearest(index, count),
    isWrapped: false,
  }));

/** Brings whoever stands `by` places from the middle into it. */
export const turnRing = (
  ring: RingPlace[],
  by: number,
  side: number,
): RingPlace[] =>
  ring.map(({ place }) => {
    const moved = place - by;
    const next = nearest(moved, ring.length);
    if (Math.abs(next) > side) {
      // Leaves by the side it was moving to.
      return Math.abs(place) <= side
        ? { place: moved, isWrapped: false }
        : { place: next, isWrapped: true };
    }
    return { place: next, isWrapped: next !== moved };
  });
