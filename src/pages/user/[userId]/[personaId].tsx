import { getStrapiBiases } from '@uxcore/api/biases';
import { getEndorsements } from '@uxcore/api/endorsements';
import { getUXCPSeo } from '@uxcore/api/mainPageSeo';
import { getPersona } from '@uxcore/api/personas';
import { getStrapiQuestions } from '@uxcore/api/questions';
import { getTags } from '@uxcore/api/tags';
import SeoGenerator from '@uxcore/components/SeoGenerator';
import Spinner from '@uxcore/components/Spinner';
import pageNotFoundData from '@uxcore/data/404';
import UXCPLayout from '@uxcore/layouts/UXCPLayout';
import type {
  Endorsement,
  QuestionType,
  StrapiBiasType,
  TagType,
} from '@uxcore/local-types/data';
import { TRouter } from '@uxcore/local-types/global';
import { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import React, { FC, Fragment, useMemo } from 'react';

import NotFoundPage from '../../404';

interface UXCPProps {
  questions: QuestionType[];
  biases: StrapiBiasType[];
  tags: TagType[];
  seo: { en: any; ru: any };
  singlePersona: any;
  endorsements: Endorsement[];
}

const PersonaId: FC<UXCPProps> = ({
  questions,
  biases,
  singlePersona,
  tags,
  seo,
  endorsements,
}) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const seoData = useMemo(() => seo[locale], [seo, locale]);
  const { personaId } = router.query;

  const existingPersonaName = singlePersona?.name;

  function flattenStrapiBiases<T>(data): [] {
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

  // Stable between renders: UXCPLayout re-reads the saved persona whenever
  // these change, which would throw away what the owner is editing.
  const strapiBiasesData = useMemo(
    () => flattenStrapiBiases(biases[locale]),
    [biases, locale],
  );
  const questionsData = useMemo(
    () => flattenStrapiQuestions(questions[locale]),
    [questions, locale],
  );
  const personaDecisionTable = useMemo(() => {
    if (!singlePersona?.decisionTable) return null;
    try {
      return JSON.parse(singlePersona.decisionTable);
    } catch (e) {
      console.error('Failed to parse decisionTable:', e);
      return null;
    }
  }, [singlePersona?.decisionTable]);

  const isValidId = personaId === singlePersona?.id;

  if (!isValidId) {
    return <NotFoundPage intl={pageNotFoundData[locale]} locale={locale} />;
  }

  return (
    <>
      <Fragment>
        <SeoGenerator strapiSEO={seoData} />
        <UXCPLayout
          // One persona's edits must not carry over to the next one opened.
          key={singlePersona.id}
          questions={questionsData}
          allLangBiases={biases}
          tags={tags}
          biases={strapiBiasesData}
          isSinglePersona
          existingPersonaName={existingPersonaName}
          personaDecisionTable={personaDecisionTable}
          endorsements={endorsements}
        />
      </Fragment>
      <Spinner />
    </>
  );
};

export const getServerSideProps: GetServerSideProps = async context => {
  const tags = getTags();
  const [questions, biases, endorsements] = await Promise.all([
    getStrapiQuestions(),
    getStrapiBiases(),
    getEndorsements(context.locale),
  ]);
  // Without them the table draws empty, and an owner who saves it then would
  // write the empty table over their persona.
  if (!biases?.[context.locale]?.length) {
    throw new Error('Biases were not read for the persona page.');
  }
  const { query } = context;
  const personaId = query.personaId as string;
  const userId = query.userId as string;
  const singlePersona = await getPersona(personaId, userId);
  if (
    singlePersona?.id !== personaId &&
    !context.req.headers['x-nextjs-data']
  ) {
    context.res.statusCode = 404;
  }

  const mainSeo = await getUXCPSeo();

  return {
    props: {
      biases,
      questions,
      tags,
      seo: mainSeo,
      singlePersona,
      endorsements,
    },
  };
};

export default PersonaId;
