export const getTools = async (locale: string) => {
  const fields = [
    'idForDev',
    'link',
    'title',
    'description',
    'poweredBy',
    'isInDevelopment',
  ]
    .map((f, i) => `populate[tools_list][fields][${i}]=${f}`)
    .join('&');
  const url = `${process.env.NEXT_PUBLIC_STRAPI}/api/tool-setting?${fields}&populate[Seo]=*&locale=${locale}`;
  const response = await fetch(url);
  // Thrown so the last good page stays; read as "no tools" it emptied /tools
  // for an hour.
  if (!response.ok) {
    throw new Error(`Tools request failed with status ${response.status}.`);
  }
  const tools = (await response.json())?.data?.attributes;
  if (!tools) throw new Error('Tools request returned no data.');
  return tools;
};
