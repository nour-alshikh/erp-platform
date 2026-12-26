/** Text as it is compared: one form for the letters that Arabic writes in several ways, no vowel marks, Latin digits. */
export const plain = (text: string) => text.toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

/** Are all the typed words in the text, in any order? */
export const found = (typed: string, text: string) => {
  const inside = plain(text);
  return plain(typed).split(/\s+/).every((word) => inside.includes(word));
};
