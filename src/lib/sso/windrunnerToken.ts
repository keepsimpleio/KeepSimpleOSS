import {
  createHash,
  createPrivateKey,
  createPublicKey,
  KeyObject,
  randomBytes,
  sign,
} from 'crypto';

// Server-only. Signs the one-time identity assertion that lets a KeepSimple
// account sign in on Windrunner. KeepSimple holds the Ed25519 private key;
// Windrunner pins the public key, so Windrunner can check an assertion but
// can never mint one.

export const SSO_TOKEN_TTL_SECONDS = 120;
export const SSO_STATE_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

const DEFAULT_CALLBACK = 'https://windrunner.si/auth/keepsimple';

// Providers whose sign-in proves the visitor controls the email address.
// Other providers can hand Strapi a placeholder or an unchecked address, so
// they are reported unverified even when the address happens to be real.
const VERIFIED_EMAIL_PROVIDERS = new Set(['google', 'magic-link']);

export type SsoUser = {
  id: number | string;
  email?: string | null;
  username?: string | null;
  name?: string | null;
  surname?: string | null;
  provider?: string | null;
};

const b64url = (input: Buffer | string): string =>
  Buffer.from(input).toString('base64url');

let cachedKey: KeyObject | null | undefined;

export const getSigningKey = (): KeyObject | null => {
  if (cachedKey !== undefined) return cachedKey;
  const raw = process.env.WINDRUNNER_SSO_PRIVATE_KEY;
  if (!raw) {
    cachedKey = null;
    return cachedKey;
  }
  try {
    const key = createPrivateKey({
      key: Buffer.from(raw, 'base64'),
      format: 'der',
      type: 'pkcs8',
    });
    cachedKey = key.asymmetricKeyType === 'ed25519' ? key : null;
  } catch {
    cachedKey = null;
  }
  return cachedKey;
};

export const keyId = (key: KeyObject): string => {
  const spki = createPublicKey(key).export({ format: 'der', type: 'spki' });
  return createHash('sha256').update(spki).digest('base64url').slice(0, 16);
};

export const getCallbackUrl = (): URL => {
  const url = new URL(process.env.WINDRUNNER_SSO_CALLBACK || DEFAULT_CALLBACK);
  if (url.protocol !== 'https:') throw new Error('callback must be https');
  return url;
};

export const getIssuer = (): string =>
  new URL(process.env.NEXTAUTH_URL || 'https://keepsimple.io').origin;

export const displayName = (user: SsoUser): string => {
  const full = [user.name, user.surname].filter(Boolean).join(' ').trim();
  return full || user.username || '';
};

export const signWindrunnerAssertion = (
  key: KeyObject,
  user: SsoUser,
  nonce: string,
  now: number = Math.floor(Date.now() / 1000),
): string => {
  const provider = String(user.provider || '');
  const header = { alg: 'EdDSA', typ: 'JWT', kid: keyId(key) };
  const payload = {
    iss: getIssuer(),
    aud: getCallbackUrl().origin,
    sub: String(user.id),
    email: String(user.email || '').toLowerCase(),
    email_verified: VERIFIED_EMAIL_PROVIDERS.has(provider),
    name: displayName(user),
    provider,
    nonce,
    iat: now,
    exp: now + SSO_TOKEN_TTL_SECONDS,
    jti: randomBytes(16).toString('base64url'),
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(
    JSON.stringify(payload),
  )}`;
  const signature = sign(null, Buffer.from(signingInput), key);
  return `${signingInput}.${b64url(signature)}`;
};

// Parameters travel in the URL fragment: browsers never send it to a server,
// so the assertion and the email inside it stay out of every access log.
export const callbackRedirect = (params: Record<string, string>): string => {
  const url = getCallbackUrl();
  url.hash = new URLSearchParams(params).toString();
  return url.toString();
};

// One JSON line per request: the trail of this mechanism. The account id is
// hashed so the log never names a person.
export const logSso = (entry: {
  ok: boolean;
  why: string;
  status: number;
  sub?: string;
}): void => {
  const line = {
    ts: new Date().toISOString(),
    evt: 'sso.windrunner',
    ok: entry.ok,
    why: entry.why,
    status: entry.status,
    user: entry.sub
      ? createHash('sha256').update(entry.sub).digest('hex').slice(0, 12)
      : undefined,
  };
  console.log(JSON.stringify(line));
};
