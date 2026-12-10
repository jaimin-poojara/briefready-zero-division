import type { QuoteMatchResult } from '@/types/audit';

function normalizeQuoteTypography(char: string): string {
  switch (char) {
    case '\u2018':
    case '\u2019':
    case '\u2032':
      return "'";
    case '\u201C':
    case '\u201D':
    case '\u2033':
      return '"';
    case '\u2013':
    case '\u2014':
      return '-';
    case '\u00A0':
      return ' ';
    default:
      return char;
  }
}

interface NormalizedIndexMap {
  normalized: string;
  /** Maps index in normalized string back to index in original string */
  indexMap: number[];
}

function buildNormalizedTextWithMap(source: string): NormalizedIndexMap {
  let normalized = '';
  const indexMap: number[] = [];
  let inWhitespace = false;

  for (let i = 0; i < source.length; i++) {
    const ch = normalizeQuoteTypography(source[i]);
    const isWs = /\s/.test(ch);

    if (isWs) {
      if (!inWhitespace && normalized.length > 0) {
        normalized += ' ';
        indexMap.push(i);
      }
      inWhitespace = true;
    } else {
      normalized += ch;
      indexMap.push(i);
      inWhitespace = false;
    }
  }

  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    indexMap.pop();
  }

  return { normalized, indexMap };
}

function stripOuterQuotes(quote: string): string {
  const trimmed = quote.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) ||
    (trimmed.startsWith('\u201C') && trimmed.endsWith('\u201D') && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Verifies whether `rawQuote` genuinely appears verbatim in `originalMessage`.
 * Never marks fabricated or absent text as verified.
 */
export function verifyVerbatimQuote(
  originalMessage: string,
  rawQuote: string | null | undefined
): QuoteMatchResult {
  if (!rawQuote || typeof rawQuote !== 'string') {
    return {
      verified: false,
      startIndex: -1,
      endIndex: -1,
      matchType: 'unmatched',
      matchedText: '',
    };
  }

  const trimmed = rawQuote.trim();
  if (trimmed.length === 0) {
    return {
      verified: false,
      startIndex: -1,
      endIndex: -1,
      matchType: 'unmatched',
      matchedText: '',
    };
  }

  // 1. Direct exact substring match
  const exactIdx = originalMessage.indexOf(trimmed);
  if (exactIdx !== -1) {
    return {
      verified: true,
      startIndex: exactIdx,
      endIndex: exactIdx + trimmed.length,
      matchType: 'exact',
      matchedText: originalMessage.slice(exactIdx, exactIdx + trimmed.length),
    };
  }

  // 2. Try without accidental outer quote marks added by AI
  const unwrapped = stripOuterQuotes(trimmed);
  if (unwrapped.length > 0 && unwrapped !== trimmed) {
    const unwrappedIdx = originalMessage.indexOf(unwrapped);
    if (unwrappedIdx !== -1) {
      return {
        verified: true,
        startIndex: unwrappedIdx,
        endIndex: unwrappedIdx + unwrapped.length,
        matchType: 'exact',
        matchedText: originalMessage.slice(unwrappedIdx, unwrappedIdx + unwrapped.length),
      };
    }
  }

  // 3. Normalized whitespace + smart-punctuation match (case-sensitive first, then case-insensitive)
  const sourceNorm = buildNormalizedTextWithMap(originalMessage);
  const quoteNorm = buildNormalizedTextWithMap(unwrapped || trimmed).normalized;

  if (quoteNorm.length < 2) {
    return {
      verified: false,
      startIndex: -1,
      endIndex: -1,
      matchType: 'unmatched',
      matchedText: '',
    };
  }

  let normMatchIdx = sourceNorm.normalized.indexOf(quoteNorm);
  if (normMatchIdx === -1) {
    normMatchIdx = sourceNorm.normalized.toLowerCase().indexOf(quoteNorm.toLowerCase());
  }

  if (normMatchIdx !== -1) {
    const startIndex = sourceNorm.indexMap[normMatchIdx];
    const lastNormCharIdx = normMatchIdx + quoteNorm.length - 1;
    const endIndex = (sourceNorm.indexMap[lastNormCharIdx] ?? startIndex) + 1;

    return {
      verified: true,
      startIndex,
      endIndex,
      matchType: 'normalized_whitespace',
      matchedText: originalMessage.slice(startIndex, endIndex),
    };
  }

  return {
    verified: false,
    startIndex: -1,
    endIndex: -1,
    matchType: 'unmatched',
    matchedText: '',
  };
}
