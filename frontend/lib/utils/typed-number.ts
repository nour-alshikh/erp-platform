/** What people type, in the digits that code can read. A value is '' or a number with a point: '1234.5'. */

const digitOf = (c: string) => String(c.charCodeAt(0) & 0xf);

/**
 * The text of a number while it is being typed: Arabic digits become 0-9, and "1,234.56 EGP" pasted from a table
 * loses its commas and its currency. Null for what is not part of a number, such as "1,5" or a date.
 */
export function readTyped(text: string, { negative, whole }: { negative: boolean; whole: boolean }): string | null {
  let typed = text
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, digitOf)
    .replace(/\u066b/g, '.').replace(/\u066c/g, ',').replace(/[\u2212\u2013]/g, '-')
    .replace(/[\s\u061c\u200e\u200f\u2066-\u2069]/g, '')
    .replace(/^[^\d.,-]+|[^\d.-]+$/g, '');
  if (/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(typed)) typed = typed.replace(/,/g, '');

  if (!/^-?\d*\.?\d*$/.test(typed)) return null;
  if ((typed.startsWith('-') && !negative) || (typed.includes('.') && whole)) return null;
  return typed;
}

/** The value of a typed text, '' while it is not a number yet ("-", "."). */
export const valueOfTyped = (typed: string) => (/\d/.test(typed) ? typed.replace(/\.$/, '') : '');

export const decimalsOf = (value: string | number) => String(value).split('.')[1]?.length ?? 0;

/** One step up or down from a value, inside its limits. */
export function stepped(value: string, by: number, min: number, max: number): string {
  const next = Math.min(max, Math.max(min, Number(value || 0) + by));
  const decimals = next === min || next === max ? decimalsOf(next) : Math.max(decimalsOf(value), decimalsOf(by));
  return next.toFixed(decimals);
}
