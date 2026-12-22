import { TArticle, TLocales } from '@local-types/data';

import { getAccessToken, removeCookie } from '@lib/library/cookie';
import { accountUrl } from '@lib/session/client';

export const getMyInfo = async () => {
  const token = getAccessToken();
  if (!token) return null;
  try {
    const response = await fetch(
      accountUrl(`${process.env.NEXT_PUBLIC_STRAPI}/api/users/me`),
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (response.status === 401 || response.status === 403) {
      if (getAccessToken() === token) {
        localStorage.removeItem('accessToken');
        removeCookie('accessToken');
        window.dispatchEvent(new Event('auth:expired'));
      }
      return null;
    }
    if (!response.ok) return null;
    const data = await response.json();
    return getAccessToken() === token && data?.id ? data : null;
  } catch {
    return null;
  }
};

export const getArticles = async (locale: TLocales) => {
  const currentLocale = locale === 'ru' ? 'ru' : 'en';

  const articleUrl = `${process.env.NEXT_PUBLIC_STRAPI}/api/articles?locale=${currentLocale}
&populate[coverImage]=*
&populate[footerImage]=*
&populate[OGTags][populate]=ogImage&pagination[pageSize]=100`;
  const response = await fetch(articleUrl);
  // A refused read must throw: read as "no articles" it turned a live article
  // into a 404 on the next page refresh. Thrown, the last good page stays.
  if (!response.ok) {
    throw new Error(`Articles request failed with status ${response.status}.`);
  }
  const articles: TArticle[] = (await response.json())?.data;
  if (!Array.isArray(articles)) {
    throw new Error('Articles request returned no list.');
  }

  return articles;
};

export const getHomeData = async (locale: TLocales) => {
  const homeUrl = `${process.env.NEXT_PUBLIC_STRAPI}/api/home-page?locale=${locale}&populate[tools][populate]=icon&populate[usedBy][populate]=*&populate[projects]=*&populate[pageSeo]=*&populate[supporters][populate]=image&populate[sliderImage][populate][image]=true&populate[sliderImage][populate][dark_image]=true&populate[OGTags][populate]=ogImage`;
  return await fetch(homeUrl)
    .then(resp => resp.json())
    .then(json => json?.data?.attributes || null);
};

export const getCurrentArticle = (articles: TArticle[], url: string) => {
  const article = articles.find(
    ({ attributes }: any) => attributes.newUrl === url,
  )?.attributes;
  return article || {};
};

export const getRecommendedArticles = (
  articles: TArticle[],
  currentUrl: string,
) => {
  const currentArticle = articles?.find(
    ({ attributes }: any) => attributes?.newUrl === currentUrl,
  );

  if (!currentArticle) return [];

  const currentCategory: string | undefined = (currentArticle as any)
    ?.attributes?.type;

  const pool = currentCategory
    ? articles.filter(
        ({ attributes }: any) =>
          attributes?.type === currentCategory &&
          attributes.newUrl !== currentUrl,
      )
    : articles.filter(
        ({ attributes }: any) => attributes.newUrl !== currentUrl,
      );

  if (pool.length === 0) return [];

  const poolWithCurrent = currentCategory
    ? articles.filter(
        ({ attributes }: any) => attributes?.type === currentCategory,
      )
    : articles;

  const currentIndex = poolWithCurrent.findIndex(
    ({ attributes }: any) => attributes.newUrl === currentUrl,
  );

  const n = poolWithCurrent.length;
  const wrap = (i: number) => ((i % n) + n) % n;

  const candidateIndices = [
    wrap(currentIndex - 2),
    wrap(currentIndex - 1),
    wrap(currentIndex + 1),
    wrap(currentIndex + 2),
  ].filter(i => i !== currentIndex);

  // @ts-ignore
  const uniqueIndices = [...new Set(candidateIndices)];

  return uniqueIndices.map(i => {
    const { attributes }: any = poolWithCurrent[i];
    return {
      id: (poolWithCurrent[i] as any).id,
      title: attributes.title,
      shortDescription:
        attributes?.shortDescription ?? attributes?.description ?? null,
      newUrl: attributes.newUrl,
      coverImage: attributes.coverImage,
    };
  });
};

export const getArticleNewPaths = async () => {
  try {
    const url = `${process.env.NEXT_PUBLIC_STRAPI}/api/articles?locale=all&populate=*`;

    const articles = await fetch(url)
      .then(resp => resp.json())
      .then(json => json?.data || []);

    const filteredArticles = articles.filter(
      article => article.attributes?.newUrl !== 'company-management',
    );
    const strapiPaths = filteredArticles
      .map((article: TArticle) => ({
        params: {
          page: article.attributes?.newUrl || '',
        },
        locale: article?.attributes?.locale,
      }))
      .filter(
        (path: any) =>
          !path?.params?.page?.[0]?.includes('http') &&
          path?.params?.page?.[0] !== 'uxeducation',
      );

    return strapiPaths;
  } catch (err) {
    // Build-time Strapi fetch can return HTML (502/maintenance) — don't fail
    // the whole build; rely on fallback: 'blocking' to SSG-on-demand at runtime.
    console.warn(
      '[getArticleNewPaths] build-time fetch failed, returning empty paths:',
      err,
    );
    return [];
  }
};

export const getPyramids = async (locale: TLocales) => {
  const url = `${process.env.NEXT_PUBLIC_STRAPI}/api/pyramids?locale=${locale}&populate=*`;
  return await fetch(url, {
    method: 'GET',
  }).then(data => data.json());
};

export const getCompanyManagementData = async (locale: TLocales) => {
  const url = `${process.env.NEXT_PUBLIC_STRAPI}/api/company-management?locale=${locale}&populate[OGTags][populate]=ogImage`;
  return await fetch(url, {
    method: 'GET',
  }).then(data => data.json());
};

export const getPyramidStats = async (locale: TLocales) => {
  const url = `${process.env.NEXT_PUBLIC_STRAPI}/api/pyramid-stats?locale=${locale}&populate%5Bstatistics%5D%5Bpopulate%5D=tooltip`;
  return await fetch(url, {
    method: 'GET',
  }).then(data => data.json());
};
