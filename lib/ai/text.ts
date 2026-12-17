/**
 * Hygiene for untrusted text before it enters a prompt: strip control and
 * zero-width characters, then redact obvious personal identifiers. The UI
 * always renders the original text from the database - these helpers only
 * shape what is sent to a provider.
 */

const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g;
// C0/C1 controls except tab, newline and carriage return.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** Removes invisible/control characters and collapses whitespace. */
export function sanitizeUntrustedText(text: string): string {
  return text
    .replace(ZERO_WIDTH, "")
    .replace(CONTROL, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 9+ digits with optional separators: long enough to skip dates (8 digits)
// and scores, short enough to catch phone and account numbers.
const PHONE_LIKE = /(?<!\d)\+?\d(?:[\s().-]?\d){8,}(?!\d)/g;

/** Replaces email addresses and phone/account-like digit runs with markers. */
export function redactPII(text: string): string {
  return text.replace(EMAIL, "[email]").replace(PHONE_LIKE, "[phone]");
}
