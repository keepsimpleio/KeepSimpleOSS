import { getStrapiBiases } from '@uxcore/api/biases';
import { getEndorsements } from '@uxcore/api/endorsements';
import { getUXCPSeo } from '@uxcore/api/mainPageSeo';
import { getStrapiQuestions } from '@uxcore/api/questions';
import { getTags } from '@uxcore/api/tags';
import SeoGenerator from '@uxcore/components/SeoGenerator';
import Spinner from '@uxcore/components/Spinner';
import UXCPLayout from '@uxcore/layouts/UXCPLayout';
import type {
  Endorsement,
  QuestionType,
  StrapiBiasType,
  TagType,
} from '@uxcore/local-types/data';
import { TRouter } from '@uxcore/local-types/global';
import { GetStaticProps } from 'next';
import { useRouter } from 'next/router';
import React, { FC, useMemo } from 'react';

interface UXCPProps {
  questions: QuestionType[];
  strapiBiases: StrapiBiasType[];
  tags: TagType[];
  seo: { en: any; ru: any };
  endorsements: Endorsement[];
}

const Index: FC<UXCPProps> = ({
  questions,
  strapiBiases,
  tags,
  seo,
  endorsements,
}) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const isRu = locale === 'ru';
  const seoData = useMemo(() => seo[isRu ? 'ru' : 'en'], [seo, locale]);

  function flattenStrapiBiases(data): [] {
    return data.map(({ id, attributes }) => ({
      _id: id,
      ...attributes,
    }));
  }

  function flattenStrapiQuestions<T>(data): [] {
    return data.map(({ attributes }) => ({
      ...attributes,
      aliases: [attributes.aliases],
      tags: JSON.parse(attributes?.tags) || [],
      relatedQuestions: JSON.parse(attributes?.relatedQuestions) || [],
    }));
  }
  const strapiBiasesData = flattenStrapiBiases(strapiBiases[locale]);
  const questionsData = flattenStrapiQuestions(questions[locale]);

  return (
    <>
      <SeoGenerator
        strapiSEO={seoData}
        ogTags={seoData.OGTags}
        createdDate={'2022-05-05'}
        modifiedDate={seoData.updatedAt}
      />
      <UXCPLayout
        questions={questionsData}
        allLangBiases={strapiBiases}
        tags={tags}
        biases={strapiBiasesData}
        endorsements={endorsements}
      />
      <Spinner />
    </>
  );
};

export const getStaticProps: GetStaticProps = async ({ locale }) => {
  const current = locale as 'en' | 'ru' | 'hy';
  const tags = getTags();
  const [questions, strapiBiases, mainSeo, endorsements] = await Promise.all([
    getStrapiQuestions(),
    getStrapiBiases(),
    getUXCPSeo(),
    getEndorsements(locale),
  ]);

  return {
    props: {
      // The page and its layout read only the visitor's locale
      // (`strapiBiases[locale]`, `allLangBiases[locale]`, `questions[locale]`);
      // the other two locales were a megabyte of page data per view.
      strapiBiases: { [current]: strapiBiases[current] ?? [] },
      questions: { [current]: questions[current] ?? [] },
      tags,
      seo: mainSeo,
      endorsements,
    },
    revalidate: 5,
  };
};

export default Index;
