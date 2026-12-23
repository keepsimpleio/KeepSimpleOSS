import PersonAvatar from '@uxcore/components/PersonAvatar';
import uxcatData from '@uxcore/data/uxcat';
import type { OpenCard } from '@uxcore/hooks/usePersonCard';
import { titleOf } from '@uxcore/lib/person';
import type { TRouter } from '@uxcore/local-types/global';
import cn from 'classnames';
import { useRouter } from 'next/router';
import { FC, FocusEventHandler, PointerEventHandler, Ref } from 'react';

import styles from './PersonCard.module.scss';

interface PersonCardProps {
  card: OpenCard;
  ref: Ref<HTMLDivElement>;
  onPointerEnter: PointerEventHandler;
  onPointerLeave: PointerEventHandler;
  onBlur: FocusEventHandler;
}

const DATE_LOCALES = { en: 'en-GB', ru: 'ru-RU', hy: 'hy-AM' };

// The entrance is a short CSS animation; the stylesheet leaves only the fade
// of it under prefers-reduced-motion.
const PersonCard: FC<PersonCardProps> = ({ card, ref, ...handlers }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const { person, side, style, isInstant } = card;
  const { username, picture, cover, certifiedAt, level } = person;
  const texts = uxcatData[locale];

  const levelText = `${texts.lvl} ${level}`;
  const title = titleOf(person, locale);
  const figures = [
    { label: texts.rank, value: person.rank ?? '–' },
    { label: texts.points, value: person.points },
    { label: texts.achievementTxt, value: person.achievements },
  ];

  return (
    <div
      key={username}
      ref={ref}
      role="group"
      aria-label={username}
      className={cn(styles.card, styles[side], {
        [styles.instant]: isInstant,
        [styles.certified]: !!certifiedAt,
      })}
      style={style}
      {...handlers}
    >
      <div
        className={styles.cover}
        style={
          cover
            ? {
                backgroundImage: `url("${process.env.NEXT_PUBLIC_STRAPI}${encodeURI(cover)}")`,
              }
            : undefined
        }
      />
      <div className={styles.portrait}>
        <PersonAvatar
          username={username}
          picture={picture}
          size={96}
          className={styles.avatar}
        />
      </div>
      <strong className={styles.name}>{username}</strong>
      <span className={styles.title}>
        {title ? `${title} (${levelText})` : levelText}
      </span>
      {!!certifiedAt && (
        <span className={styles.date}>
          {texts.certifiedOn}{' '}
          {new Date(certifiedAt).toLocaleDateString(DATE_LOCALES[locale], {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </span>
      )}
      <dl className={styles.figures}>
        {figures.map(({ label, value }) => (
          <div key={label} className={styles.figure}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <a
        href={`${locale === 'en' ? '' : `/${locale}`}/user/${encodeURIComponent(username)}`}
        target="_blank"
        rel="noopener"
        className={styles.open}
      >
        {texts.openProfile}
      </a>
    </div>
  );
};

export default PersonCard;
