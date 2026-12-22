/** The cookie that holds the account's token. The browser never reads it. */
export const SESSION_COOKIE = 'ks_session';

/** The Copilot's id of this browser. It ends with the account, so that the
 * next person's questions are not filed under the previous one. */
export const COPILOT_COOKIE = 'aux_sid';
