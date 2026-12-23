import { UxCatRoute } from '@uxcore/api/uxcat/configs';
import type { Person } from '@uxcore/local-types/uxcat-types/types';

const TIMEOUT_MS = 2500;
/** Level 10 opens the final test, a passed one gives level 11. */
const CERTIFIED_LEVEL = 11;

/** What a public profile says of its owner, cut down to what a card shows:
 * the service answers with more than that, the address included. Runs on the
 * server. Null when there is nobody by that name. */
export const readPerson = async (username: string): Promise<Person | null> => {
  const response = await fetch(
    `${UxCatRoute}users/${encodeURIComponent(username)}`,
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The profile answered ${response.status}`);
  const user = await response.json();
  if (!user?.username) return null;
  const level = Number(user.level) || 0;
  const rank = Number(user.rankingStatistics?.rank);
  return {
    username: user.username,
    title: user.title || '',
    level,
    points: Number(user.points) || 0,
    rank: rank > 0 ? Math.floor(rank) : null,
    achievements: user.achieves?.length ?? 0,
    picture: user.picture || '',
    cover: user.coverImageUrl || '',
    isCertified: level >= CERTIFIED_LEVEL,
  };
};
