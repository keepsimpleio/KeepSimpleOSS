import { UxCatRoute } from '@uxcore/api/uxcat/configs';
import certified from '@uxcore/data/uxcat/certified';
import type { CertifiedPerson } from '@uxcore/local-types/uxcat-types/types';

const FRESH_MS = 10 * 60_000;
const RETRY_MS = 60_000;
const TIMEOUT_MS = 2500;
/** Level 10 opens the final test, a passed one gives level 11. */
const CERTIFIED_LEVEL = 11;

let people: CertifiedPerson[] = [];
let readAgainAt = 0;
let reading: Promise<void> | null = null;

const readPerson = async (
  username: string,
): Promise<CertifiedPerson | null> => {
  try {
    const response = await fetch(
      `${UxCatRoute}users/${encodeURIComponent(username)}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!response.ok) return null;
    const user = await response.json();
    if (!(user?.level >= CERTIFIED_LEVEL)) return null;
    return {
      username: user.username,
      title: user.title || '',
      level: user.level,
      picture: user.picture || '',
    };
  } catch {
    return null;
  }
};

const read = async (): Promise<void> => {
  const answers = await Promise.all(certified.map(readPerson));
  const found = answers.filter(Boolean);
  // A bad minute of the service must not shorten the list already held.
  if (found.length >= people.length) people = found;
  readAgainAt =
    Date.now() + (found.length === certified.length ? FRESH_MS : RETRY_MS);
};

/** Only the first visitor after a start waits; later ones get the list held
 * while a new one is read. Empty when nobody could be read. */
export const getCertifiedPeople = async (): Promise<CertifiedPerson[]> => {
  if (Date.now() >= readAgainAt && !reading) {
    reading = read().finally(() => {
      reading = null;
    });
  }
  if (!people.length && reading) await reading;
  return people;
};
