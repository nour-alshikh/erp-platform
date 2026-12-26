import ar from './ar.json';
import { TERMS } from './terms';

export type Locale = 'en' | 'ar';

const dictionary: Record<string, string> = ar;

/**
 * The language of the whole app. LocaleProvider sets it before anything is drawn and draws everything
 * again when it changes, so plain functions can use it too. On the server it always stays English.
 */
let current: Locale = 'en';

export const setLocale = (locale: Locale) => { current = locale; };
export const getLocale = () => current;
/** The one given to Intl. Arabic has its own month names, but the digits and separators of 1,234.56: they are easier to read. */
export const intlLocale = () => (current === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');

/** Marks a text that is translated later, where it is shown, so that `npm run i18n:check` knows it. */
export const msg = <T extends string>(text: T): T => text;

/** Keeps a Latin name in one piece inside an Arabic sentence: without it, `Laptop 15"` shows its last sign first. */
export const isolate = (value: string | number | null | undefined) =>
  current === 'ar' && /[A-Za-z]/.test(String(value ?? '')) ? `\u2068${value}\u2069` : String(value ?? '');

/** The English text is the key: t('Delete {name}?', { name }). A text without a translation shows in English. */
export function t(text: string, params?: Record<string, string | number | null | undefined>): string {
  const translated = current === 'ar' ? dictionary[text] ?? text : text;
  return params ? translated.replace(/\{(\w+)\}/g, (whole, name) => (name in params ? isolate(params[name]) : whole)) : translated;
}

/** A word the API uses, such as a status or a type: "partially_received" → "Partially received". */
export function term(value: string | null | undefined): string {
  if (!value) return '—';
  return t(TERMS[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' '));
}
