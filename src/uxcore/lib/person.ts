import uxcatData from '@uxcore/data/uxcat';
import type { TRouter } from '@uxcore/local-types/global';
import type { Person } from '@uxcore/local-types/uxcat-types/types';

/** The hosts next/image is allowed to read, see next.config.js. Any other one
 * would break the page instead of the picture. */
const SERVED =
  /^https:\/\/(lh3\.googleusercontent\.com|cdn\.discordapp\.com|(staging-)?strapi\.keepsimple\.io)\//;

/** The address of a person's picture, or an empty string when there is none
 * we can show. */
export const pictureOf = (picture?: string | null): string => {
  if (!picture) return '';
  const url = picture.startsWith('/uploads/')
    ? `${process.env.NEXT_PUBLIC_STRAPI}${picture}`
    : picture;
  // Google serves the picture at the size its address asks for.
  return SERVED.test(url) ? url.replace(/=s\d+-c$/, '=s192-c') : '';
};

/** The title a person wears next to the level. The certified one goes to
 * everybody who passed and has not picked another. */
export const titleOf = (
  { title, isCertified }: Person,
  locale: TRouter['locale'],
): string => {
  const isDefault = title === uxcatData.en.certifiedLevel;
  return isDefault || (!title && isCertified)
    ? uxcatData[locale].certifiedLevel
    : title;
};
