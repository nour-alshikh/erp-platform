/** Spells out money amounts for printed vouchers. Supports up to 999 billion. */

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALES = ['', 'thousand', 'million', 'billion'];

const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر',
  'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
/** [one, two, 3–10, 11 and above] */
const AR_SCALES = [[], ['ألف', 'ألفان', 'آلاف', 'ألف'], ['مليون', 'مليونان', 'ملايين', 'مليون'], ['مليار', 'ملياران', 'مليارات', 'مليار']];

/** Splits 1234567 into [[1, 2], [234, 1], [567, 0]]: value and scale, largest first, without zeros. */
function groups(n: number): [number, number][] {
  const result: [number, number][] = [];
  for (let scale = 0; n > 0; scale++, n = Math.floor(n / 1000)) {
    if (n % 1000) result.unshift([n % 1000, scale]);
  }
  return result;
}

function englishGroup(n: number): string {
  const rest = n % 100;
  const tens = rest < 20 ? EN_ONES[rest] : [EN_TENS[Math.floor(rest / 10)], EN_ONES[rest % 10]].filter(Boolean).join('-');
  return [n >= 100 ? `${EN_ONES[Math.floor(n / 100)]} hundred` : '', tens].filter(Boolean).join(' ');
}

function arabicGroup(n: number): string {
  const rest = n % 100;
  const tens = rest < 20 ? [AR_ONES[rest]] : [AR_ONES[rest % 10], AR_TENS[Math.floor(rest / 10)]];
  return [AR_HUNDREDS[Math.floor(n / 100)], ...tens].filter(Boolean).join(' و');
}

function arabicScaled(n: number, scale: number): string {
  if (scale === 0) return arabicGroup(n);
  const [one, two, few, many] = AR_SCALES[scale];
  const rest = n % 100;
  const exact = rest === 1 ? one : rest === 2 ? two : null;
  if (exact) return n > 100 ? `${AR_HUNDREDS[Math.floor(n / 100)]} ${many} و${exact}` : exact;
  return `${arabicGroup(n)} ${rest >= 3 && rest <= 10 ? few : many}`;
}

const cents = (amount: number) => String(amount % 100).padStart(2, '0');

/** 125050 → "One thousand two hundred fifty and 50/100 USD only" */
export function amountInEnglish(amount: number, currency = ''): string {
  const words = groups(Math.floor(amount / 100))
    .map(([n, scale]) => `${englishGroup(n)} ${EN_SCALES[scale]}`.trim()).join(' ') || 'zero';
  const text = amount % 100 ? `${words} and ${cents(amount)}/100` : words;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${currency} only`.replace(/\s+/g, ' ');
}

/** 125050 → "فقط ألف ومائتان وخمسون و50/100 USD لا غير" */
export function amountInArabic(amount: number, currency = ''): string {
  const words = groups(Math.floor(amount / 100)).map(([n, scale]) => arabicScaled(n, scale)).join(' و') || 'صفر';
  const text = amount % 100 ? `${words} و${cents(amount)}/100` : words;
  return `فقط ${text} ${currency} لا غير`.replace(/\s+/g, ' ');
}
