import cn from 'classnames';
import { useRouter } from 'next/router';

import useSnowfall from '@hooks/useSnowfall';

import styles from './WinterToggle.module.scss';

interface WinterToggleProps {
  className?: string;
}

const WinterToggle = ({ className }: WinterToggleProps) => {
  const [enabled, toggle] = useSnowfall();
  const { locale } = useRouter();
  return (
    <button
      type="button"
      className={cn(styles.tree, className)}
      aria-label={
        locale === 'ru'
          ? 'Снег и искры'
          : locale === 'hy'
            ? 'Ձյուն և կայծեր'
            : 'Snow and sparkles'
      }
      aria-pressed={enabled}
      onClick={toggle}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 5 7 11h2l-4 5h3l-4 4h16l-4-4h3l-4-5h2L12 5ZM12 20v2"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeWidth="1.5"
        />
        <path
          className={styles.star}
          d="M12 0l.9 2.1L15 3l-2.1.9L12 6l-.9-2.1L9 3l2.1-.9Z"
        />
        {enabled && (
          <g fill="currentColor">
            <circle cx="11" cy="10" r="1" />
            <circle cx="14" cy="14" r="1" />
            <circle cx="10" cy="17" r="1" />
          </g>
        )}
      </svg>
    </button>
  );
};

export default WinterToggle;
