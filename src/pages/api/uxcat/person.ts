import { readPerson } from '@uxcore/api/uxcat/person';
import type { NextApiRequest, NextApiResponse } from 'next';

const LONGEST_NAME = 100;

/** GET /api/uxcat/person?username=<name>: what the card of a person shows. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { username } = req.query;
  if (
    typeof username !== 'string' ||
    !username ||
    username.length > LONGEST_NAME ||
    /^\.+$/.test(username)
  ) {
    return res.status(400).json({ error: 'A username is needed' });
  }
  try {
    const person = await readPerson(username);
    if (!person) return res.status(404).json({ error: 'Not found' });
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.status(200).json(person);
  } catch {
    return res.status(502).json({ error: 'The service did not answer' });
  }
}
