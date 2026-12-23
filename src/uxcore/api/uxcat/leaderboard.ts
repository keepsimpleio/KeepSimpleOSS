import type {
  LeaderboardRow,
  Person,
} from '@uxcore/local-types/uxcat-types/types';

import { accountUrl } from '@lib/session/client';

/** The signed-in person's place with the people around it, or null when the
 * CMS does not answer. */
export const getLeaderboard = async (
  accessToken: string,
): Promise<LeaderboardRow[] | null> => {
  try {
    const response = await fetch(
      accountUrl(`${process.env.NEXT_PUBLIC_STRAPI}/api/uxcat-leaderboard`),
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!response.ok) return null;
    const body = await response.json();
    return Array.isArray(body?.data) && body.data.length ? body.data : null;
  } catch {
    return null;
  }
};

const asked = new Map<string, Promise<Person | null>>();

/** What the card shows, asked for once per person and page. */
export const getPerson = (username: string): Promise<Person | null> => {
  const held = asked.get(username);
  if (held) return held;
  const asking = fetch(
    `/api/uxcat/person?username=${encodeURIComponent(username)}`,
  )
    .then(response => (response.ok ? response.json() : null))
    .catch(() => null)
    .then(person => {
      // A failure is not worth remembering.
      if (!person) asked.delete(username);
      return person;
    });
  asked.set(username, asking);
  return asking;
};
