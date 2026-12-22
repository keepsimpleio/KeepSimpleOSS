/** Public library links use the owner's username; database ids stay in API calls. */
export const libraryPath = (username?: string | null): string => {
  const owner = username?.trim().toLowerCase();
  return owner ? `/library/${encodeURIComponent(owner)}` : '/library';
};

/**
 * Whether a browser pathname is this owner's library, with or without a
 * locale prefix (`/library/mary`, `/ru/library/mary/`). Compares decoded and
 * lowercased, as usernames are case-insensitive in the address.
 */
export const isOnLibraryAddress = (
  pathname: string,
  username?: string | null,
): boolean => {
  const owner = username?.trim().toLowerCase();
  if (!owner) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  const path = decoded.toLowerCase().replace(/\/+$/, '');
  return path.endsWith(`/library/${owner}`);
};
