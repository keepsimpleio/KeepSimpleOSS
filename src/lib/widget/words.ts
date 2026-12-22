/* Word comparison for the Copilot's own lookups (page titles, Atlas
   cards). Russian inflects, so a title is compared by word stems:
   "эффекта привязки" names the page "Эффект привязки". No I/O. */

const RU_ENDING =
  /(иями|ями|ами|иях|ого|его|ому|ему|ыми|ими|ией|ей|ий|ый|ой|ая|яя|ое|ее|ые|ие|ых|их|ую|юю|ою|ею|ам|ям|ах|ях|ов|ев|ия|ию|ии|ом|ем|а|я|о|е|ы|и|у|ю|ь|й)$/;

export function stem(word: string): string {
  if (/[а-я]/.test(word)) {
    if (word.length < 4) return word;
    const cut = word.replace(RU_ENDING, '');
    return cut.length >= 3 ? cut : word;
  }
  if (word.length < 4) return word;
  // "queue" and "queuing", "frame" and "framing".
  if (word.length > 6 && /ing$/.test(word)) return word.slice(0, -3);
  if (/(s|x|sh|ch)es$/.test(word)) return word.slice(0, -2);
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  // "bias" and "illness" end in s without being plural.
  const singular =
    /s$/.test(word) && !/(ss|us|is|as)$/.test(word) ? word.slice(0, -1) : word;
  return singular.length > 4 ? singular.replace(/e$/, '') : singular;
}

export function stems(text: string): string[] {
  const words = (text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[’'`]/g, '')
    .match(/[a-z0-9]+|[а-я0-9]+/g);
  return (words ?? []).map(stem);
}

/** Where `needle` starts inside `haystack` as consecutive words, or -1. */
export function indexOfPhrase(haystack: string[], needle: string[]): number {
  if (needle.length === 0) return -1;
  for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    if (needle.every((word, k) => haystack[i + k] === word)) return i;
  }
  return -1;
}
