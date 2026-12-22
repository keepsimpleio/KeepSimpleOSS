import type { NextApiRequest, NextApiResponse } from 'next';

import { isSameOrigin, openSession } from '@lib/session/server';

const TIMEOUT_MS = 15_000;
const text = (value: unknown): string | undefined =>
  typeof value === 'string' ? value.slice(0, 4000) : undefined;

/**
 * POST { step: 'consume', token }
 * POST { step: 'complete-registration', registrationToken, name, surname }
 *
 * Both can end in a signed-in account; the token of it goes into the cookie
 * and the page gets the handle. Refusals pass through as Strapi worded them.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ code: 'METHOD' });
  }
  if (!isSameOrigin(req)) return res.status(403).json({ code: 'ORIGIN' });

  const { step, token, registrationToken, name, surname } = req.body ?? {};
  if (step !== 'consume' && step !== 'complete-registration') {
    return res.status(400).json({ code: 'STEP' });
  }

  let status: number;
  let body: any;
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_STRAPI}/api/auth/magic-link/${step}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          step === 'consume'
            ? { token: text(token) }
            : {
                registrationToken: text(registrationToken),
                name: text(name),
                surname: text(surname),
              },
        ),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    status = response.status;
    body = await response.json().catch(() => null);
  } catch {
    return res.status(502).json({ code: 'NETWORK_ERROR' });
  }

  if (status >= 400 || !body) {
    return res.status(status >= 400 ? status : 502).json(body ?? {});
  }
  const { jwt, ...rest } = body;
  if (!jwt) return res.status(status).json(rest);

  const session = openSession(req, res, jwt);
  if (!session) return res.status(502).json({ code: 'NO_SESSION' });
  return res.status(200).json({ ...rest, session });
}
