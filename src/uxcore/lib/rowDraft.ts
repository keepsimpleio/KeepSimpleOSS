/**
 * The text a visitor typed into a persona's row before being asked to sign in.
 * It waits for them on the page it was typed on, for as long as an emailed
 * sign-in link lives, and goes once they save or close the row.
 */
const KEY = 'personaRowDraft';
const LIFETIME_MS = 15 * 60 * 1000;

export interface RowDraft {
  biasId: number;
  reason: string;
  method: string;
  instruction: string;
}

export const keepRowDraft = (draft: RowDraft): void => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      ...draft,
      page: window.location.pathname,
      at: Date.now(),
    }),
  );
};

export const readRowDraft = (): RowDraft | null => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const isHere =
      kept?.page === window.location.pathname &&
      Date.now() - kept.at < LIFETIME_MS;
    return isHere ? kept : null;
  } catch {
    return null;
  }
};

export const dropRowDraft = (): void => localStorage.removeItem(KEY);
