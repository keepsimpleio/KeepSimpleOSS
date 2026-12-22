import { memo, useEffect, useRef } from 'react';

import useSnowfall from '@hooks/useSnowfall';

import styles from './Snowfall.module.scss';

const flakes = Array.from({ length: 48 }, (_, index) => (
  <i key={index} className={styles.flake} />
));

const Snowfall = memo(function Snowfall() {
  const [enabled] = useSnowfall();
  const glint = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const star = glint.current;
    if (!enabled || !star) return;

    let timer: number;
    let animation: Animation | undefined;
    function sparkle() {
      timer = window.setTimeout(sparkle, 3500 + Math.random() * 3500);
      const targets = document.querySelectorAll(
        'main a, main button, main h1, main h2, main img, main [role="button"], header a, header button',
      );
      const start = Math.floor(Math.random() * targets.length);
      for (let i = 0; i < Math.min(12, targets.length); i++) {
        const target = targets[(start + i) % targets.length];
        const rect = target.getBoundingClientRect();
        if (
          rect.width < 12 ||
          rect.height < 12 ||
          rect.bottom < 0 ||
          rect.top >= innerHeight
        )
          continue;
        const x = rect.left + rect.width * (0.15 + Math.random() * 0.7);
        const y = rect.top + 4;
        if (!target.contains(document.elementFromPoint(x, y))) continue;
        star.style.left = x + 'px';
        star.style.top = y + 'px';
        animation = star.animate(
          [
            { transform: 'scale(0) rotate(-35deg)', opacity: 0 },
            { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0.4 },
            { transform: 'scale(0) rotate(55deg)', opacity: 0 },
          ],
          { duration: 1100, easing: 'ease-in-out' },
        );
        break;
      }
    }

    function pause() {
      animation?.cancel();
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(sparkle, 2000);
    }
    pause();
    document.addEventListener('visibilitychange', pause);
    window.addEventListener('scroll', pause, true);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      window.removeEventListener('scroll', pause, true);
      window.clearTimeout(timer);
      animation?.cancel();
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div className={styles.container} aria-hidden="true">
      {flakes}
      <div className={styles.glint} ref={glint} />
    </div>
  );
});

export default Snowfall;
