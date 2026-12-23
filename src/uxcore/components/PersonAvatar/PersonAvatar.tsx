import { pictureOf } from '@uxcore/lib/person';
import cn from 'classnames';
import Image from 'next/image';
import { FC, useState } from 'react';

import styles from './PersonAvatar.module.scss';

interface PersonAvatarProps {
  username: string;
  picture?: string | null;
  size: number;
  className?: string;
}

const PersonAvatar: FC<PersonAvatarProps> = ({
  username,
  picture,
  size,
  className,
}) => {
  const url = pictureOf(picture);
  const [brokenUrl, setBrokenUrl] = useState('');

  return (
    <span className={cn(styles.avatar, className)}>
      {url && url !== brokenUrl ? (
        <Image
          src={url}
          alt=""
          width={size}
          height={size}
          draggable={false}
          className={styles.picture}
          onError={() => setBrokenUrl(url)}
        />
      ) : (
        username.charAt(0).toUpperCase()
      )}
    </span>
  );
};

export default PersonAvatar;
