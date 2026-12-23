import { readPerson } from '@uxcore/api/uxcat/person';
import certified from '@uxcore/data/uxcat/certified';
import type { Person } from '@uxcore/local-types/uxcat-types/types';

const FRESH_MS = 10 * 60_000;
const RETRY_MS = 60_000;
/** Level 10 opens the final test, a passed one gives level 11. */
const CERTIFIED_LEVEL = 11;

let people: Person[] = [];
let readAgainAt = 0;
let reading: Promise<void> | null = null;

const read = async (): Promise<void> => {
  const answers = await Promise.all(
    certified.map(username => readPerson(username).catch(() => null)),
  );
  const found = answers.filter(person => person?.level >= CERTIFIED_LEVEL);
  // A bad minute of the service must not shorten the list already held.
  if (found.length >= people.length) people = found;
  readAgainAt =
    Date.now() + (found.length === certified.length ? FRESH_MS : RETRY_MS);
};

/** Only the first visitor after a start waits; later ones get the list held
 * while a new one is read. Empty when nobody could be read. */
export const getCertifiedPeople = async (): Promise<Person[]> => {
  if (Date.now() >= readAgainAt && !reading) {
    reading = read().finally(() => {
      reading = null;
    });
  }
  if (!people.length && reading) await reading;
  return people;
};
