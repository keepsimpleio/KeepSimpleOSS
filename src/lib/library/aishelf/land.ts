import type {
  BannedBook,
  RecommendedPick,
  RecommendedPreference,
} from '@local-types/library/recommendation';

import {
  AI_SHELF_BENCH,
  AI_SHELF_FIT,
  AI_SHELF_SIZE,
  AI_SHELF_STRETCH,
  arrangeBoard,
  closeGaps,
} from '@lib/library/aishelf/engine';
import { normaliseTitle } from '@lib/library/magic/digest';
import type { StoredBoard } from '@lib/library/magic/store';

const isBanned = (banned: BannedBook[], title: string): boolean => {
  const key = normaliseTitle(title);
  return banned.some(b => normaliseTitle(b.title) === key);
};

/** The board without the picks the library has since acquired or the owner
 * has banned, with the bench stepping into the places they leave. */
export const settle = (
  board: StoredBoard,
  owned: Set<string>,
  banned: BannedBook[],
): StoredBoard => {
  const gone = (pick: RecommendedPick) =>
    owned.has(normaliseTitle(pick.title)) || isBanned(banned, pick.title);
  const bench = board.bench.filter(pick => !gone(pick));
  const places: (RecommendedPick | null)[] = [];
  for (const pick of board.picks) {
    if (!gone(pick)) {
      places.push(pick);
      continue;
    }
    const spare =
      bench.findIndex(b => b.kind === pick.kind) >= 0
        ? bench.splice(
            bench.findIndex(b => b.kind === pick.kind),
            1,
          )[0]
        : bench.shift();
    places.push(spare ?? null);
  }
  const picks = closeGaps(places, pick => board.locked.includes(pick.id));
  const locked = board.locked.filter(id => picks.some(p => p.id === id));
  return { ...board, picks, bench, locked };
};

/** What the owner locked, each in its own place, and how many fresh picks of
 * each kind the rest of the board takes. */
export const heldPlaces = (board?: StoredBoard) => {
  const keep: (RecommendedPick | null)[] = Array.from(
    { length: AI_SHELF_SIZE },
    (_, index) => {
      const pick = board?.picks[index];
      return pick && board.locked.includes(pick.id) ? pick : null;
    },
  );
  const kept = keep.filter((p): p is RecommendedPick => !!p);
  const need = {
    fit: AI_SHELF_FIT - kept.filter(p => p.kind === 'fit').length,
    stretch: AI_SHELF_STRETCH - kept.filter(p => p.kind === 'stretch').length,
  };
  return { keep, kept, need };
};

interface FreshRoll {
  fit: RecommendedPick[];
  stretch: RecommendedPick[];
  history: string[];
  preference: RecommendedPreference;
}

/**
 * The board a finished roll leaves. A roll takes minutes and the owner goes on
 * locking and banning meanwhile, so it lands on the board as it stands now,
 * never on the one it started from.
 */
export const landRoll = (
  board: StoredBoard | undefined,
  roll: FreshRoll,
  owned: Set<string>,
  banned: BannedBook[],
): StoredBoard => {
  const { keep, kept, need } = heldPlaces(board);
  const standing = new Set(kept.map(p => normaliseTitle(p.title)));
  const isNew = (p: RecommendedPick) => !standing.has(normaliseTitle(p.title));
  const fit = roll.fit.filter(isNew);
  const stretch = roll.stretch.filter(isNew);
  const fitPlaces = Math.max(0, need.fit);
  const stretchPlaces = Math.max(0, need.stretch);
  return settle(
    {
      picks: arrangeBoard(keep, {
        fit: fit.slice(0, fitPlaces),
        stretch: stretch.slice(0, stretchPlaces),
      }),
      bench: [...fit.slice(fitPlaces), ...stretch.slice(stretchPlaces)].slice(
        0,
        AI_SHELF_BENCH,
      ),
      locked: kept.map(p => p.id),
      history: roll.history,
      rolledWith: roll.preference,
      updatedAt: new Date().toISOString(),
    },
    owned,
    banned,
  );
};
