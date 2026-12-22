/* Widget-side event endpoint for non-Q&A signals: clears, card
   clicks, nav, page_view, dwell, outbound clicks, panel opens, answers the
   widget gives by itself.
   The visitor's Q&A turns are logged server-side from inside
   /api/concierge after the response is built — this endpoint covers
   everything that doesn't pass through there. All work is fire-and-
   forget; we always reply 204 quickly so the widget never waits.

   Anyone can call it, so it takes only what the widget sends: known kinds,
   ids in our own format, short fields, and a limited number per address. */

import type { NextApiRequest, NextApiResponse } from 'next';

import { clientIp } from '@lib/clientIp';
import {
  bumpThread,
  type EventKind,
  logTurn,
  markAuthLink,
} from '@lib/copilotAnalytics';
import { budgetExhausted, scrubAny } from '@lib/copilotSafety';
import { accountEmail, ensureSid, threadOf } from '@lib/copilotSession';
import { warmPage } from '@lib/widget/retrieve';

export const config = { api: { bodyParser: { sizeLimit: '16kb' } } };

/* A page view makes about three events, and an office shares one address. */
const EVENTS_PER_WINDOW = 600;
const WINDOW_MS = 10 * 60 * 1000;
const SWEEP_AT = 5000;
const MAX_OBJECT_CHARS = 4000;

const windows = new Map<string, { count: number; resetAt: number }>();

function takeEvent(ip: string): boolean {
  const now = Date.now();
  if (windows.size > SWEEP_AT) {
    windows.forEach((w, key) => {
      if (w.resetAt < now) windows.delete(key);
    });
  }
  const held = windows.get(ip);
  if (!held || held.resetAt < now) {
    windows.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  held.count += 1;
  return held.count <= EVENTS_PER_WINDOW;
}

const KINDS: EventKind[] = [
  'clear',
  'card_click',
  'nav',
  'page_view',
  'dwell',
  'tab_close',
  'outbound_click',
  'panel_open',
  'canned_answer',
];

const textOf = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' ? value.slice(0, max) : undefined;

const objectOf = (value: unknown): Record<string, unknown> | undefined =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  JSON.stringify(value).length <= MAX_OBJECT_CHARS
    ? (scrubAny(value) as Record<string, unknown>)
    : undefined;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== 'POST') {
    res.status(405).end();
    return;
  }
  const ip = clientIp(req);
  if (!takeEvent(ip)) {
    res.status(429).end();
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const kind = KINDS.find(known => known === body.kind);
  if (!kind) {
    res.status(400).end();
    return;
  }

  const sid = ensureSid(req, res);
  const threadId = threadOf(body.threadId, sid);
  const lang = textOf(body.lang, 3) ?? 'en';
  const pageUrl = textOf(body.pageUrl, 500);
  const pageTitle = textOf(body.pageTitle, 300);

  /* A question may follow: have the page's text ready by then. */
  if (kind === 'panel_open' && !budgetExhausted(ip)) {
    void warmPage(pageUrl, lang === 'ru' ? 'ru' : 'en');
  }

  /* The event service keeps the first account it is told about, so this is
     safe to send with every event. */
  void accountEmail(req).then(user => {
    if (user) markAuthLink({ sid, threadId, user, pageUrl, pageTitle });
  });

  if (kind === 'clear') {
    bumpThread({ sid, oldThreadId: threadOf(body.oldThreadId, threadId) });
  } else {
    /* Session-row metadata (lang / userAgent / firstUrl) is carried on
       every track call: the service COALESCEs whichever non-null value
       arrives first into the session row. */
    logTurn({
      sid,
      threadId,
      kind,
      ...(kind === 'card_click'
        ? { cardClicked: objectOf(body.cardClicked) }
        : {}),
      pageUrl,
      pageTitle,
      meta: objectOf(body.meta),
      lang,
      userAgent: textOf(req.headers['user-agent'], 500),
      firstUrl: pageUrl,
    });
  }

  res.status(204).end();
}
