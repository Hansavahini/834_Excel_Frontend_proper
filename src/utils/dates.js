/**
 * Date display, in one place.
 *
 * Part 4 asks for MM-DD-YYYY everywhere. The reason this is a module rather
 * than a line of code repeated in five components is that it was previously
 * repeated in five components: the Archive screen called toLocaleDateString
 * with its own options, the Info screen printed the raw ISO string, and the
 * Member screen printed whatever the serialiser happened to send. Three
 * screens, three answers, and 01-02-2025 meant January in one of them and
 * February in another depending on the reader's locale.
 *
 * The backend now sends a *_display field alongside every date, already
 * formatted. Prefer that when it is present; this is the fallback for values
 * that arrive as raw ISO, and the single place to change if the format ever
 * moves again.
 */

/** ISO, CCYYMMDD, or an already-formatted string, to MM-DD-YYYY. */
export const formatDateMDY = (value) => {
  if (!value) return '';

  const text = String(value).trim();
  if (!text) return '';

  // Already MM-DD-YYYY. Returned untouched so a *_display value passed through
  // here by mistake is not re-parsed and mangled.
  if (/^\d{2}-\d{2}-\d{4}$/.test(text)) return text;

  // CCYYMMDD, as an 834 spells it.
  if (/^\d{8}$/.test(text)) {
    return `${text.slice(4, 6)}-${text.slice(6, 8)}-${text.slice(0, 4)}`;
  }

  // ISO date or timestamp. Split rather than passing to Date(), because
  // new Date('2025-01-02') is UTC midnight and prints as 01-01-2025 for
  // anyone west of Greenwich — which is every user of this portal.
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (isoMatch) {
    return `${isoMatch[2]}-${isoMatch[3]}-${isoMatch[1]}`;
  }

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${mm}-${dd}-${parsed.getFullYear()}`;
};

/**
 * Prefer the server's pre-formatted string, fall back to formatting locally,
 * and show a dash when there is genuinely no date rather than an empty cell.
 */
export const displayDate = (displayValue, rawValue, empty = '—') =>
  displayValue || formatDateMDY(rawValue) || empty;

/** MM-DD-YYYY for an <input type="date">, which only speaks ISO. */
export const toIsoDate = (value) => {
  if (!value) return '';
  const text = String(value).trim();
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  if (match) return `${match[3]}-${match[1]}-${match[2]}`;
  return text.slice(0, 10);
};
