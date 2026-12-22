import unescape from 'lodash.unescape';
import { FC, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkBreaks from 'remark-breaks';

import useContentType from '@hooks/useContentType';

// The default list has neither tag, so an article lost its underlines and its
// folding sections. The file is appended to the CMS address, so it must be a
// path on it.
const CMS_PATH = /^\/(?![\/\\])/;
const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'u', 'accordion'],
  attributes: {
    ...defaultSchema.attributes,
    accordion: ['title', ['file', CMS_PATH], 'open'],
  },
};

type ContentParserProps = {
  data: any;
  styles?: any;
  usePTag?: boolean;
};

const ContentParser: FC<ContentParserProps> = ({
  data,
  styles = {},
  usePTag = true,
}) => {
  const { componentList } = useContentType(styles, usePTag);
  const modifiedData = useMemo(
    () => unescape(data).replaceAll('</accordion><br>', '</accordion>'),
    [data],
  );

  if (!data) return null;

  return (
    <>
      <ReactMarkdown
        className={styles.content}
        components={componentList}
        remarkPlugins={[[remarkBreaks]]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
      >
        {modifiedData}
      </ReactMarkdown>
    </>
  );
};

export default ContentParser;
