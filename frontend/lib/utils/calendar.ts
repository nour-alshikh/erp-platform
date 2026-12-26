/** Counting with days as "2026-03-05", away from time zones: the text is the day, and texts compare like days. */

const two = (n: number) => String(n).padStart(2, '0');
const toText = (date: Date) => `${String(date.getUTCFullYear()).padStart(4, '0')}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}`;
const parts = (day: string) => day.split('-').map(Number) as [number, number, number];

/** 0 is Sunday. */
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

export function addDays(day: string, count: number): string {
  const [year, month, date] = parts(day);
  return toText(new Date(Date.UTC(year, month - 1, date + count)));
}

export function monthEnd(day: string): string {
  const [year, month] = parts(day);
  return toText(new Date(Date.UTC(year, month, 0)));
}

/** A month after 31 January is the last day of February. */
export function addMonths(day: string, count: number): string {
  const [year, month, date] = parts(day);
  const last = monthEnd(toText(new Date(Date.UTC(year, month - 1 + count, 1))));
  return `${last.slice(0, 8)}${two(Math.min(date, Number(last.slice(8))))}`;
}

export const clamp = (day: string, min?: string, max?: string) => (min && day < min ? min : max && day > max ? max : day);

const latin = (text: string) => text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
const fullYear = (year: string) => (year.length > 2 ? Number(year) : Number(year) + (Number(year) < 70 ? 2000 : 1900));

/** Cuts "05032026" into its parts. */
function cut(digits: string, month: boolean): string[] {
  const lengths = month ? [2, 4] : [2, 2, 4];
  const found: string[] = [];
  let rest = digits;
  for (const length of lengths) { if (rest) found.push(rest.slice(0, length)); rest = rest.slice(length); }
  return rest ? [] : found;
}

/**
 * Reads a day the way people write it: 5/3/2026, 5-3-26, 05032026, 5/3 of this year, or 5 of this month. A month is
 * 3/2026 or 3. Gives "2026-03-05", the first day for a month, or null for what is no date.
 */
export function readDate(text: string, now: string, month = false): string | null {
  const plain = latin(text).trim();
  const iso = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(plain);
  const pieces = iso ? [iso[3] ?? '1', iso[2], iso[1]] : /^\d+$/.test(plain) ? cut(plain, month) : plain.split(/\s*[/.\-\s]\s*/);
  if (month && !iso) pieces.unshift('1');
  if (!pieces.length || pieces.length > 3 || pieces.some((piece) => !/^\d{1,4}$/.test(piece))) return null;

  const [day, monthNumber = now.slice(5, 7), year = now.slice(0, 4)] = pieces;
  if (year.length === 3 || day.length > 2 || monthNumber.length > 2) return null;
  const date = new Date(Date.UTC(fullYear(year), Number(monthNumber) - 1, Number(day)));
  const real = date.getUTCMonth() === Number(monthNumber) - 1 && date.getUTCDate() === Number(day);
  return real ? toText(date) : null;
}

/** True once the year is there too, so that a half written date is not taken for another one. */
export const isWhole = (text: string) => /\d{4}$/.test(latin(text).trim()) && /[/.\-\s]\d{4}$|^\d{8}$/.test(latin(text).trim());

/** "2026-03-05" → "05/03/2026", and "2026-03" → "03/2026": the way it is written in a field. */
export const writeDate = (value: string) => value.slice(0, 10).split('-').reverse().join('/');

/** Reads 8, 830, 8:30, 8.30, 8:30 pm and ٨:٣٠ م. Gives "20:30", or null for what is no time. */
export function readTime(text: string): string | null {
  const found = /^(\d{1,2})(?:[:.\s]?(\d{2}))?\s*(am|pm|ص|م)?$/i.exec(latin(text).trim());
  if (!found) return null;
  const [, hour, minute = '00', half] = found;
  if (half && (Number(hour) < 1 || Number(hour) > 12)) return null;
  const hours = half ? (Number(hour) % 12) + (/pm|م/i.test(half) ? 12 : 0) : Number(hour);
  return hours < 24 && Number(minute) < 60 ? `${two(hours)}:${minute}` : null;
}
