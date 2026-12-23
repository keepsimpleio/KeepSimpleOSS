import { getStrapiBiases } from '@uxcore/api/biases';
import { getEndorsements } from '@uxcore/api/endorsements';
import { getUXCoreSeo } from '@uxcore/api/mainPageSeo';
import { GlobalContext } from '@uxcore/components/Context/GlobalContext';
import SeoGenerator from '@uxcore/components/SeoGenerator';
import Spinner from '@uxcore/components/Spinner';
import UXCoreLayout from '@uxcore/layouts/UXCoreLayout';
import type { BiasType, Endorsement } from '@uxcore/local-types/data';
import { TRouter } from '@uxcore/local-types/global';
import { GetStaticProps } from 'next';
import { useRouter } from 'next/router';
import React, { FC, useContext, useEffect, useState } from 'react';

interface UXCoreProps {
  biases: BiasType[];
  seo: { en: any; ru: any };
  endorsements: Endorsement[];
}

const Index: FC<UXCoreProps> = ({ seo, biases, endorsements }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const { uxcatUserInfo, setUxcatUserInfo } = useContext(GlobalContext);
  const [openPodcast, setOpenPodcast] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <>
      <SeoGenerator
        strapiSEO={seo[0]}
        ogTags={seo[0].OGTags}
        type={'CollectionPage'}
        createdDate={'2020-07-23'}
        modifiedDate={seo[0].updatedAt}
      />
      <UXCoreLayout
        mounted={mounted}
        userInfo={uxcatUserInfo}
        setUserInfo={setUxcatUserInfo}
        strapiBiases={!!biases && biases?.[locale]}
        endorsements={endorsements}
        openPodcast={openPodcast}
        setOpenPodcast={setOpenPodcast}
      />
      <Spinner />
    </>
  );
};

export const getStaticProps: GetStaticProps = async ({ locale }) => {
  const current = locale as 'en' | 'ru' | 'hy';
  const [biases, mainSeo, endorsements] = await Promise.all([
    getStrapiBiases(),
    getUXCoreSeo(current),
    getEndorsements(current),
  ]);

  return {
    props: {
      seo: mainSeo,
      endorsements,
      // The page reads `biases[locale]` and nothing else; shipping the other
      // two locales was two thirds of a megabyte of page data per view.
      biases: biases ? { [current]: biases[current] ?? [] } : null,
    },
    revalidate: 5,
  };
};

export default Index;
