import { getLeaderboard, getPerson } from '@uxcore/api/uxcat/leaderboard';
import PersonAvatar from '@uxcore/components/PersonAvatar';
import PersonCard from '@uxcore/components/PersonCard';
import uxcatData from '@uxcore/data/uxcat';
import usePersonCard from '@uxcore/hooks/usePersonCard';
import type { TRouter } from '@uxcore/local-types/global';
import type { LeaderboardRow } from '@uxcore/local-types/uxcat-types/types';
import cn from 'classnames';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FC, useEffect, useState } from 'react';

import styles from './Leaderboard.module.scss';

interface LeaderboardProps {
  accessToken?: string | null;
}

/** As many as the CMS answers with, so the page keeps its place. */
const ROWS = 7;
const MEDALS = ['firstPlace', 'secondPlace', 'thirdPlace'];

// Nothing moves here but the card, which honours prefers-reduced-motion itself.
const Leaderboard: FC<LeaderboardProps> = ({ accessToken }) => {
  const router = useRouter();
  const { locale } = router as TRouter;
  const { leaderboard, rank: rankTxt, points: pointsTxt } = uxcatData[locale];
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const { frame, card, open, hover, leave, blur, cardProps } =
    usePersonCard<HTMLElement>('beside');

  useEffect(() => {
    if (!accessToken) return;
    let isCurrent = true;
    getLeaderboard(accessToken).then(answer => {
      if (!isCurrent) return;
      setRows(answer);
      setIsMissing(!answer);
    });
    return () => {
      isCurrent = false;
    };
  }, [accessToken]);

  if (isMissing) return null;

  return (
    <section
      ref={frame}
      className={styles.leaderboard}
      aria-label={leaderboard}
      aria-busy={!rows}
    >
      <h3 className={styles.title}>{leaderboard}</h3>
      <div className={cn(styles.row, styles.header)}>
        <span className={styles.rank}>{rankTxt}</span>
        <span className={styles.points}>{pointsTxt}</span>
      </div>
      <ol className={styles.rows}>
        {rows
          ? rows.map(({ rank, username, points, picture, isMe }) => (
              <li key={username}>
                <Link
                  href={`/user/${encodeURIComponent(username)}`}
                  className={cn(styles.row, styles.person, {
                    [styles.me]: isMe,
                    [styles.apart]: isMe && rank === null,
                  })}
                  aria-current={isMe || undefined}
                  onPointerMove={event =>
                    hover(event, username, () => getPerson(username))
                  }
                  onPointerLeave={leave}
                  onFocus={event => {
                    if (!event.target.matches(':focus-visible')) return;
                    open(
                      event.currentTarget,
                      username,
                      () => getPerson(username),
                      0,
                    );
                  }}
                  onBlur={blur}
                >
                  <span className={styles.rank}>
                    {MEDALS[rank - 1] ? (
                      <Image
                        src={`/assets/uxcat/${MEDALS[rank - 1]}.png`}
                        alt={String(rank)}
                        width={24}
                        height={24}
                      />
                    ) : (
                      (rank ?? '–')
                    )}
                  </span>
                  <PersonAvatar
                    username={username}
                    picture={picture}
                    size={40}
                    className={styles.avatar}
                  />
                  <span className={styles.name}>{username}</span>
                  <span className={styles.points}>{points}</span>
                </Link>
              </li>
            ))
          : Array.from({ length: ROWS }, (_, index) => (
              <li key={index} className={cn(styles.row, styles.empty)}>
                <span className={styles.rank} />
                <span className={cn(styles.avatar, styles.blank)} />
                <span className={cn(styles.blankName, styles.blank)} />
              </li>
            ))}
      </ol>
      {!!card && <PersonCard card={card} {...cardProps} />}
    </section>
  );
};

export default Leaderboard;
