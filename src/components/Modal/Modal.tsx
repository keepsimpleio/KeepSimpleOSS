import cn from 'classnames';
import Image from 'next/image';
import React, {
  FC,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import styles from './Modal.module.scss';

type ModalProps = {
  children?: ReactNode;
  size?: 'small' | 'medium' | 'large' | 'full';
  onClick?: () => void;
  title?: string | ReactNode;
  close?: boolean;
  hasBorder?: boolean;
  withoutHeader?: boolean;
  isConfirmationModal?: boolean;
  blackTitle?: boolean;
  removeHeader?: boolean;
  className?: string;
  bodyClassName?: string;
  wrapperClassName?: string;
  fullSizeMobile?: boolean;
  removeBorderMobile?: boolean;
  disableBackgroundClick?: boolean;
  isLongevityProtocolModal?: boolean;
  grayTitle?: boolean;
  dataCy?: string;
  backgroundImageUrl?: string;
  hasHr?: boolean;
  // Id of the title element. Makes the window a named dialog that takes focus
  // on open, keeps Tab inside and gives focus back on close.
  labelledBy?: string;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

const Modal: FC<ModalProps> = ({
  size,
  close,
  title,
  onClick,
  children,
  hasBorder,
  className,
  blackTitle,
  removeHeader,
  bodyClassName,
  withoutHeader,
  wrapperClassName,
  isConfirmationModal,
  removeBorderMobile,
  fullSizeMobile,
  disableBackgroundClick,
  grayTitle,
  dataCy,
  isLongevityProtocolModal,
  backgroundImageUrl,
  hasHr,
  labelledBy,
}) => {
  const [closing, setClosing] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const handleClose = () => {
    // With reduced motion there is no fade to wait for.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClick();
      return;
    }
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      onClick();
    }, 180);
  };

  useEffect(() => {
    if (!isConfirmationModal) {
      // @ts-ignore
      const isChrome = !!window.chrome;
      const overflowDefaultValue = isChrome ? 'overlay' : 'auto';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (!close) {
          if (e.key === 'Escape') handleClose();
        }
      };

      if (!close) {
        document.documentElement.style.overflowY = 'hidden';
        document.documentElement.classList.add('hide-body-move');
      } else {
        document.documentElement.style.overflowY = overflowDefaultValue;
        document.documentElement.classList.remove('hide-body-move');
      }

      // @ts-ignore
      document.addEventListener('keydown', handleKeyDown);

      return () => {
        document.documentElement.style.overflowY = overflowDefaultValue;
        document.documentElement.classList.remove('hide-body-move');
        // @ts-ignore
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [close]);

  useEffect(() => {
    if (!labelledBy) return;
    const opener = document.activeElement as HTMLElement | null;
    const wrapper = wrapperRef.current;
    wrapper?.focus({ preventScroll: true });

    const keepTabInside = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Tab' || !wrapper) return;
      const items = Array.from(
        wrapper.querySelectorAll<HTMLElement>(FOCUSABLE),
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !wrapper.contains(active) || active === wrapper;
      if (e.shiftKey && (outside || active === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', keepTabInside);
    return () => {
      document.removeEventListener('keydown', keepTabInside);
      opener?.focus?.({ preventScroll: true });
    };
  }, [labelledBy]);

  return createPortal(
    <div
      className={cn(styles.overlay, {
        [className]: className,
        [styles.overlayClosing]: closing,
      })}
      data-cy={dataCy}
    >
      <div
        className={cn(styles.background, {})}
        onClick={!disableBackgroundClick ? handleClose : () => {}}
        data-cy={'modal-background-click'}
      />
      <div
        ref={wrapperRef}
        role={labelledBy ? 'dialog' : undefined}
        aria-modal={labelledBy ? true : undefined}
        aria-labelledby={labelledBy}
        tabIndex={labelledBy ? -1 : undefined}
        className={cn(styles.wrapper, styles.small, {
          [styles.large]: size === 'large',
          [styles.medium]: size === 'medium',
          [styles.full]: size === 'full',
          [wrapperClassName]: wrapperClassName,
          [styles.fullSizeMobile]: fullSizeMobile,
          [styles.isLongevityProtocolModal]: isLongevityProtocolModal,
          [styles.withBackgroundImage]: backgroundImageUrl,
          [styles.wrapperClosing]: closing,
        })}
        style={{
          backgroundImage: backgroundImageUrl
            ? `url(${backgroundImageUrl})`
            : 'none',
        }}
      >
        {!removeHeader && (
          <div
            className={cn(styles.header, {
              [styles.hasBorder]: hasBorder,
              [styles.removeBorderMobile]: removeBorderMobile,
              [styles.withoutHeader]: withoutHeader,
            })}
          >
            <span
              className={cn(styles.title, {
                [styles.blackTitle]: blackTitle,
                [styles.grayTitle]: grayTitle,
              })}
            >
              {title}
            </span>
            {hasHr && <hr className={styles.hr} />}
            <button
              type="button"
              aria-label="Close"
              className={styles.closeIconWrapper}
              onClick={onClick}
              data-cy="modal-close-icon"
            >
              <span className={`${styles.lineWrapper} ${styles.rightWrapper}`}>
                <Image
                  src="/keepsimple_/assets/close-right-line.svg"
                  alt=""
                  width={24}
                  height={24}
                  className={styles.lineImage}
                />
              </span>
              <span className={`${styles.lineWrapper} ${styles.leftWrapper}`}>
                <Image
                  src="/keepsimple_/assets/close-left-line.svg"
                  alt=""
                  width={24}
                  height={24}
                  className={styles.lineImage}
                />
              </span>
            </button>
          </div>
        )}
        {withoutHeader && (
          <img
            src="/keepsimple_/assets/biases/close-icon-white.svg"
            alt="modal close button"
            className={styles.closeBtnWithoutHeader}
            onClick={handleClose}
          />
        )}
        <div
          className={cn(styles.body, {
            [bodyClassName]: bodyClassName,
          })}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
