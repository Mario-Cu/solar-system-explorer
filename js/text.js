/**
 * text.js — Accent-insensitive, typo-tolerant word matching for Spanish speech
 */

export function normalizeText(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,!?;:¡¿"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const next = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + cost);
      diagonal = row[j];
      row[j] = next;
    }
  }
  return row[b.length];
}

/**
 * Whole words only: short words must match exactly, longer ones may be
 * inflected ("reanuda" / "reanudar") or misheard by one letter.
 */
function sameWord(word, keyword) {
  if (word === keyword) return true;
  if (keyword.length >= 4 && word.startsWith(keyword)) return true;
  if (word.length >= 4 && keyword.startsWith(word)) return true;
  return word.length >= 5 && keyword.length >= 5 && levenshtein(word, keyword) <= 1;
}

/** Both arguments must already be normalized. */
export function hasWord(text, keyword) {
  if (keyword.includes(' ')) return ` ${text} `.includes(` ${keyword} `);
  return text.split(' ').some((word) => sameWord(word, keyword));
}
