import { resolveStrapiUrl } from '@utils/library/resolveStrapiUrl';
import classNames from 'classnames';
import Link from 'next/link';

import type { IObject } from '@local-types/library/object';

import { libraryPath } from '@lib/library/libraryPath';
import { noteToSafeHtml } from '@lib/library/noteHtml';
import { notesLabel } from '@lib/library/notesLabel';
import {
  formatObjectDate,
  formatObjectDuration,
} from '@lib/library/objectMeta';

import { CalendarIcon, CloseIcon } from '@icons/library/svg';

import { InkLine } from '@components/library/atoms/InkLine';
import {
  TagType,
  Text,
  TypographyVariant,
} from '@components/library/atoms/Text';
import modal from '@components/library/molecules/Modal/Modal.module.scss';
import { RatingBox } from '@components/library/molecules/RatingBox';
import { Tag } from '@components/library/molecules/Tag';
import { overviewConfigByType } from '@components/library/organisms/ObjectOverviewModal/ObjectOverviewModal.config';
import overview from '@components/library/organisms/ObjectOverviewModal/ObjectOverviewModal.module.scss';

import styles from './ObjectArticle.module.scss';

interface ObjectArticleProps {
  object: IObject;
  /** The owner's username, for the way back to the library. */
  username: string | null;
  /** The shelf this object stands on, when it is known. */
  shelfName?: string | null;
  /** Its place on that shelf, from 1. */
  position?: number | null;
}

/**
 * The overview of an object at its own address, written into the HTML the
 * server sends.
 *
 * The dialog a reader clicks is drawn by the browser once the scripts run, so
 * the response alone would hold the library and no book. This is the same
 * window in the page itself, dressed by the dialog's own stylesheets: it
 * stands over the shelves from the first paint, the dialog takes its place
 * the moment the browser can draw one, and with no scripts it stays, with a
 * way out to the library. A row added to a visitor's dialog belongs here too.
 */
export function ObjectArticle({
  object,
  username,
  shelfName,
  position,
}: ObjectArticleProps) {
  const { attributes } = object;
  const { title, author, type } = attributes;
  const config = overviewConfigByType[type];
  const cover = resolveStrapiUrl(attributes.coverImage?.data?.attributes.url);
  const note = noteToSafeHtml(attributes.description);
  const tags = attributes.tags?.data ?? [];
  const published = formatObjectDate(attributes.publicationDate);
  const sourceUrl = type === 'book' ? null : attributes.sourceUrl;

  const heading = (
    <Text
      id="library-object-title"
      tag={TagType.H1}
      variant={TypographyVariant.TitleSecondaryBold}
      className={classNames(overview.objectTitle, styles.title)}
    >
      {title}
    </Text>
  );

  return (
    <div className={classNames(modal.modal, modal.arrived)}>
      <article
        className={classNames(modal.content, overview.modal)}
        aria-labelledby="library-object-title"
      >
        <div className={overview.header}>
          <Text
            variant={TypographyVariant.SubtitleSecondaryAlt}
            className={overview.title}
          >
            {config.modalTitle}
          </Text>
          <Link
            className={overview.closeButton}
            href={libraryPath(username)}
            aria-label="Close"
          >
            <CloseIcon width={24} height={24} />
          </Link>
        </div>
        <InkLine seed={4} className={overview.headerRule} />

        <div className={overview.body}>
          <div className={overview.left}>
            <div
              className={classNames(
                overview.cover,
                overview[config.coverShape],
              )}
            >
              {cover ? (
                // Next's Image would ask for a loader and a size this cover
                // does not declare; the dialog draws the same file.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={overview.coverImage}
                  src={cover}
                  alt={`Cover of ${title}`}
                />
              ) : (
                <span className={overview.coverPlaceholder}>No cover</span>
              )}
            </div>
            {config.showSourceDurationRow && (
              <div className={overview.sourceDurationRow}>
                <div className={overview.metaCell}>
                  <Text
                    variant={TypographyVariant.TextSmall}
                    className={overview.metaLabel}
                  >
                    Source
                  </Text>
                  <Text className={overview.metaValue}>
                    {attributes.source || '—'}
                  </Text>
                </div>
                <div className={overview.metaCell}>
                  <Text
                    variant={TypographyVariant.TextSmall}
                    className={overview.metaLabel}
                  >
                    Duration
                  </Text>
                  <Text className={overview.metaValue}>
                    {formatObjectDuration(attributes.duration)}
                  </Text>
                </div>
              </div>
            )}
          </div>

          <div className={overview.right}>
            {sourceUrl ? (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={overview.objectTitleLink}
              >
                {heading}
              </a>
            ) : (
              heading
            )}

            <div className={overview.identityRow}>
              {author && (
                <div className={overview.row}>
                  <Text
                    variant={TypographyVariant.TextSmall}
                    className={overview.rowLabel}
                  >
                    Author
                  </Text>
                  <Text className={overview.rowValue}>{author}</Text>
                </div>
              )}
              {/* Where the dialog puts Copy URL, which needs the scripts. */}
              <span className={styles.actionsPlace} aria-hidden="true" />
            </div>

            {tags.length > 0 && (
              <div className={overview.row}>
                <Text
                  variant={TypographyVariant.TextSmall}
                  className={overview.rowLabel}
                >
                  Tags
                </Text>
                <div className={overview.tags}>
                  {tags.map(tag => (
                    <span key={tag.id} className={overview.tagSlot}>
                      <Tag
                        label={tag.attributes.name}
                        color={tag.attributes.color}
                      />
                    </span>
                  ))}
                </div>
              </div>
            )}

            {published && (
              <div className={overview.row}>
                <Text
                  variant={TypographyVariant.TextSmall}
                  className={overview.rowLabel}
                >
                  Published
                </Text>
                <span className={overview.publishedValue}>
                  <CalendarIcon width={14} height={14} />
                  <Text>
                    {/* The day is read in the reader's own time zone, which
                        the server does not know. */}
                    <span suppressHydrationWarning>{published}</span>
                  </Text>
                </span>
              </div>
            )}

            <div className={overview.row}>
              <Text
                variant={TypographyVariant.TextSmall}
                className={overview.rowLabel}
              >
                {notesLabel(username)}
              </Text>
              {note ? (
                <div
                  className={overview.description}
                  // The owner's own note, escaped and then let through tag by
                  // tag on the way out; see `noteToSafeHtml`.
                  dangerouslySetInnerHTML={{ __html: note }}
                />
              ) : (
                <Text className={overview.rowValue}>{config.notesEmpty}</Text>
              )}
            </div>

            <div className={overview.row}>
              <Text
                variant={TypographyVariant.TextSmall}
                className={overview.rowLabel}
              >
                Destination
              </Text>
              <div className={overview.destination}>
                <Text className={overview.destinationLine}>
                  <span className={overview.destinationKey}>SHELF:</span>{' '}
                  {shelfName ?? attributes.shelfName ?? '—'}
                </Text>
                <Text className={overview.destinationLine}>
                  <span className={overview.destinationKey}>Position:</span>{' '}
                  {position ?? '—'}
                </Text>
              </div>
            </div>

            {config.showRatingBox && (
              <RatingBox
                username={username ?? ''}
                itemLabel={type}
                overallRating={attributes.overall}
                difficulty={attributes.difficulty}
                readOnly
              />
            )}
          </div>
        </div>
      </article>
    </div>
  );
}

export default ObjectArticle;
