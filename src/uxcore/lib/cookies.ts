// SHARED with keepsimpleio/KeepSimpleOSS at the same path — sync edits to both repos.
// Kept as long as an emailed sign-in link lives: fifteen minutes.
export const setRedirectCookie = (url: string) => {
  document.cookie = `redirectAfterLogin=${encodeURIComponent(url)}; path=/; max-age=900`;
};

export const getRedirectCookie = (): string | null => {
  const match = document.cookie.match(/(^| )redirectAfterLogin=([^;]+)/);
  return match ? decodeURIComponent(match[2]) : null;
};

export const deleteRedirectCookie = () => {
  document.cookie = 'redirectAfterLogin=; path=/; max-age=0';
};

// Where to come back to after signing in, read from the address bar: the
// router does not see what a page wrote there with the History API, and drops
// the language.
export const getReturnAddress = (): string => {
  const { pathname, search } = window.location;
  if (!search.includes('authError=')) return pathname + search;
  const query = new URLSearchParams(search);
  query.delete('authError');
  const rest = query.toString();
  return rest ? `${pathname}?${rest}` : pathname;
};
