// Server-only. Windrunner signs visitors in with its own Google client and
// never shows them a KeepSimple page. Its server hands us the Google access
// token; we confirm with Google that the token was issued to Windrunner's
// client, then let Strapi find or create the KeepSimple account for that
// Google identity, exactly as a Google sign-in on keepsimple.io does.

// Google OAuth client IDs that belong to Windrunner. Client IDs are public:
// they travel in every Google sign-in URL. An empty list keeps the endpoint
// closed.
export const WINDRUNNER_GOOGLE_CLIENT_IDS: readonly string[] = [
  '854079612714-6e7e8c3upvo9nbv00p3lalmjjgrej4ib.apps.googleusercontent.com',
];

const GOOGLE_TOKENINFO = 'https://oauth2.googleapis.com/tokeninfo';
const TIMEOUT_MS = 5000;

export class UpstreamUnavailable extends Error {}

export type GoogleTokenInfo = {
  aud?: string;
  azp?: string;
  email?: string;
  email_verified?: string | boolean;
  expires_in?: string | number;
};

// null = Google does not recognise the token (expired, revoked, forged).
export const fetchGoogleTokenInfo = async (
  accessToken: string,
): Promise<GoogleTokenInfo | null> => {
  const response = await fetch(GOOGLE_TOKENINFO, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ access_token: accessToken }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 400 || response.status === 401) return null;
  if (!response.ok) throw new UpstreamUnavailable(String(response.status));
  const body = await response.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    throw new UpstreamUnavailable('bad body');
  }
  return body as GoogleTokenInfo;
};

export const isWindrunnerClient = (info: GoogleTokenInfo): boolean => {
  const client = info.azp || info.aud;
  return Boolean(client) && WINDRUNNER_GOOGLE_CLIENT_IDS.includes(client);
};

export const isEmailVerified = (info: GoogleTokenInfo): boolean =>
  Boolean(info.email) &&
  (info.email_verified === true || info.email_verified === 'true');

export type StrapiGoogleResult =
  | { kind: 'user'; user: Record<string, unknown> & { id: number | string } }
  | { kind: 'email-taken' }
  | { kind: 'refused' };

// Strapi's own Google callback: it asks Google who owns the token and finds
// or creates the account by that email. The Strapi session it returns is
// dropped here and never leaves this server.
export const strapiGoogleSignIn = async (
  accessToken: string,
): Promise<StrapiGoogleResult> => {
  const base = process.env.NEXT_PUBLIC_STRAPI;
  if (!base) throw new UpstreamUnavailable('no strapi url');
  const url = `${base}/api/auth/google/callback?${new URLSearchParams({
    access_token: accessToken,
  })}`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.json().catch(() => null);
  if (response.ok && body?.jwt && body?.user?.id != null) {
    return { kind: 'user', user: body.user };
  }
  if (response.status >= 500 || response.status === 429 || !body) {
    throw new UpstreamUnavailable(String(response.status));
  }
  const message: string =
    body?.error?.message ||
    body?.message?.[0]?.messages?.[0]?.message ||
    (typeof body?.message === 'string' ? body.message : '') ||
    '';
  // Same reading as the browser sign-in: the email is bound to another
  // sign-in method on KeepSimple.
  if (/taken|exist/i.test(message)) return { kind: 'email-taken' };
  return { kind: 'refused' };
};
