import { accountUrl } from '@lib/session/client';

export const getVibesuite = async (locale: string) => {
  const base = process.env.NEXT_PUBLIC_STRAPI;
  if (!base) return null;

  const url = `${base}/api/vibesuite?populate[pageSeo]=*&populate[OGTags][populate]=ogImage&locale=${locale}`;
  return await fetch(url)
    .then(resp => resp.json())
    .then(json => json?.data?.attributes || null)
    .catch(() => null);
};

/** `token` is the session the list was read with: a list opened on one
 * account must not be saved over another's. */
export const updateLearnedSkills = async (
  learnedSkills: string[],
  token: string | null,
) => {
  if (!token) return;

  const url = accountUrl(
    `${process.env.NEXT_PUBLIC_STRAPI}/api/user/learned-skills`,
  );
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ learnedSkills }),
  });

  if (!res.ok) {
    throw new Error('Failed to update learned skills');
  }

  return res.json();
};
