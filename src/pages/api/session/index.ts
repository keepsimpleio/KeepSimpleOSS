import type { NextApiRequest, NextApiResponse } from 'next';

import {
  closeSession,
  isSameOrigin,
  openSession,
  sessionJwt,
} from '@lib/session/server';

/**
 * POST    moves a token the page still holds into the cookie, answers its
 *         handle. This is how accounts signed in before the change stay in.
 * DELETE  signs out.
 */
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isSameOrigin(req)) return res.status(403).json({ code: 'ORIGIN' });

  if (req.method === 'DELETE') {
    closeSession(res);
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, DELETE');
    return res.status(405).json({ code: 'METHOD' });
  }

  const session = openSession(res, sessionJwt(req));
  if (!session) return res.status(401).json({ code: 'NO_SESSION' });
  return res.status(200).json({ session });
}
