const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;

export function stripDiacritics(input: string): string {
  return (input || '').replace(ARABIC_DIACRITICS_REGEX, '');
}

export function normalizeDigits(input: string): string {
  if (!input) return '';
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(eastern.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)));
}

export function normalizeArabic(input: string): string {
  let text = stripDiacritics((input || '').trim().toLowerCase());
  text = text
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ');
  return text;
}

export function normalizeFirstLetter(char: string): string {
  const c = normalizeArabic(char).charAt(0);
  if (!c) return '';
  if (c === 'أ' || c === 'إ' || c === 'آ' || c === 'ا') return 'ا';
  if (c === 'ة' || c === 'ه') return 'ه';
  if (c === 'ى' || c === 'ي') return 'ي';
  return c;
}

export function wordStartsWithLetter(word: string, targetLetter: string): boolean {
  const cleanWord = stripDiacritics((word || '').trim());
  if (!cleanWord || cleanWord.length < 2) return false;
  const firstChar = normalizeFirstLetter(cleanWord.charAt(0));
  const target = normalizeFirstLetter(targetLetter);
  return firstChar !== '' && firstChar === target;
}

export function normalizeIsmFirstLetter(char: string): string {
  const raw = stripDiacritics((char || '').trim()).charAt(0);
  if (!raw) return '';
  if (raw === 'أ' || raw === 'إ' || raw === 'آ' || raw === 'ا' || raw === 'ٱ') return 'ا';
  if (raw === 'ج' || raw === 'غ') return 'ج_غ';
  if (raw === 'ظ' || raw === 'ض') return 'ظ_ض';
  if (raw === 'ة' || raw === 'ه') return 'ه';
  if (raw === 'ى' || raw === 'ي') return 'ي';
  return normalizeFirstLetter(raw);
}

export function ismWordStartsWithLetter(word: string, targetLetter: string): boolean {
  const cleanWord = stripDiacritics((word || '').trim());
  if (!cleanWord || cleanWord.length < 2) return false;
  const firstGroup = normalizeIsmFirstLetter(cleanWord.charAt(0));
  const targetGroup = normalizeIsmFirstLetter(targetLetter);
  return firstGroup !== '' && firstGroup === targetGroup;
}

export function getIsmEquivalentLetters(letter: string): string[] {
  const group = normalizeIsmFirstLetter(letter);
  if (group === 'ا') return ['ا', 'أ', 'إ', 'آ'];
  if (group === 'ج_غ') return ['ج', 'غ'];
  if (group === 'ظ_ض') return ['ظ', 'ض'];
  const clean = stripDiacritics((letter || '').trim()).charAt(0);
  return clean ? [clean] : [];
}

export function getIsmEquivalentHint(letter: string): string | null {
  const group = normalizeIsmFirstLetter(letter);
  if (group === 'ا') return 'يُقبل أيضاً: ا · أ · إ · آ';
  if (group === 'ج_غ') return 'يُقبل أيضاً: ج · غ';
  if (group === 'ظ_ض') return 'يُقبل أيضاً: ظ · ض';
  return null;
}

export function sanitizeText(input: string, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}
