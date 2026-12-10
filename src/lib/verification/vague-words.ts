import type { VagueTermDefinition, VagueTermMatch } from '@/types/audit';

/**
 * Extensible dictionary of vague/subjective terms commonly found in client requests.
 * Add new terms or aliases here to extend detection across the entire verification pipeline.
 */
export const VAGUE_TERM_DICTIONARY: readonly VagueTermDefinition[] = [
  {
    term: 'modern',
    category: 'Visual / Design',
    impactArea: 'Scope',
    clarificationQuestion:
      'What specific visual style or reference websites represent the "modern" look you have in mind?',
    explanation: '"Modern" is subjective and does not specify layout, typography, colors, or reference examples.',
  },
  {
    term: 'simple',
    aliases: ['simply'],
    category: 'Scope / Complexity',
    impactArea: 'Scope',
    clarificationQuestion:
      'When you say "simple", which exact pages or features are essential vs. out of scope?',
    explanation: '"Simple" does not define page count, workflow depth, or feature limits.',
  },
  {
    term: 'clean',
    category: 'Visual / Design',
    impactArea: 'Scope',
    clarificationQuestion:
      'Could you share 1-2 design references showing what a "clean" layout means for your brand?',
    explanation: '"Clean" is an aesthetic preference rather than a concrete layout or component spec.',
  },
  {
    term: 'professional',
    category: 'Visual / Design',
    impactArea: 'Scope',
    clarificationQuestion:
      'What brand guidelines, tone, or example sites reflect the "professional" look you expect?',
    explanation: '"Professional" varies widely by industry and does not define visual or content standards.',
  },
  {
    term: 'attractive',
    aliases: ['nice', 'sleek', 'stunning', 'eye-catching', 'good-looking', 'cool'],
    category: 'Visual / Design',
    impactArea: 'Scope',
    clarificationQuestion:
      'Which visual references or design elements should we follow to meet your expectation for an "attractive" design?',
    explanation: 'Subjective appearance words do not provide measurable design or UI criteria.',
  },
  {
    term: 'minimal',
    aliases: ['minimalist'],
    category: 'Visual / Design',
    impactArea: 'Scope',
    clarificationQuestion:
      'Does "minimal" refer to visual styling only, or also a reduced set of sections and features?',
    explanation: '"Minimal" can mean either visual whitespace or stripped-down functionality.',
  },
  {
    term: 'quickly',
    aliases: ['quick', 'fast', 'soon', 'shortly'],
    category: 'Timeline / Urgency',
    impactArea: 'Timeline',
    clarificationQuestion:
      'What exact target launch date or week are you aiming for instead of "quickly"?',
    explanation: 'Relative speed words give no calendar deadline or milestone schedule.',
  },
  {
    term: 'ASAP',
    aliases: ['as soon as possible'],
    category: 'Timeline / Urgency',
    impactArea: 'Timeline',
    clarificationQuestion:
      'What is your earliest required launch date, and is there a fixed event or business deadline driving it?',
    explanation: '"ASAP" communicates urgency without specifying an actionable target date.',
  },
  {
    term: 'urgently',
    aliases: ['urgent', 'rush', 'right away', 'immediately'],
    category: 'Timeline / Urgency',
    impactArea: 'Timeline',
    clarificationQuestion:
      'What exact delivery date does "urgently" mean, and would phased delivery (MVP first) work if needed?',
    explanation: 'Urgency labels do not define a launch date or whether expedited scope trade-offs apply.',
  },
  {
    term: 'user-friendly',
    aliases: ['user friendly', 'easy to use', 'intuitive'],
    category: 'Quality / UX',
    impactArea: 'Completion Criteria',
    clarificationQuestion:
      'Who are the primary users, and are there specific usability flows or accessibility standards required?',
    explanation: '"User-friendly" does not specify target personas, accessibility levels, or UX acceptance criteria.',
  },
  {
    term: 'seamless',
    aliases: ['smooth'],
    category: 'Quality / UX',
    impactArea: 'Completion Criteria',
    clarificationQuestion:
      'Which specific user flows or integrations need special handling to be considered finished?',
    explanation: '"Seamless" is subjective and gives no testable acceptance criteria.',
  },
  {
    term: 'scalable',
    aliases: ['robust', 'future-proof'],
    category: 'Scope / Complexity',
    impactArea: 'Cost Estimation',
    clarificationQuestion:
      'What expected traffic volume, user count, or future modules should the architecture support?',
    explanation: 'Without target scale numbers, architecture complexity and cost cannot be estimated accurately.',
  },
  {
    term: 'affordable',
    aliases: ['cheap', 'budget-friendly', 'low cost', 'reasonable price'],
    category: 'Budget / Effort',
    impactArea: 'Cost Estimation',
    clarificationQuestion:
      'What budget range have you allocated for this project so we can align scope accordingly?',
    explanation: 'Subjective budget terms do not state an actual numeric budget range.',
  },
  {
    term: 'etc.',
    aliases: ['and more', 'and so on', 'similar features', 'things like that'],
    category: 'Scope / Complexity',
    impactArea: 'Scope',
    clarificationQuestion:
      'You mentioned open-ended phrasing ("etc." / "and more")—could you list every exact feature you expect in Phase 1?',
    explanation: 'Open-ended phrases leave scope boundaries undefined and often cause scope creep.',
  },
] as const;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchPattern(phrase: string): RegExp {
  const escaped = escapeRegExp(phrase).replace(/\s+/g, '\\s+');
  const endsWithPunctuation = /[^a-zA-Z0-9]$/.test(phrase);
  const boundaryEnd = endsWithPunctuation ? '(?=\\s|$|[,;!?)\\]"\'])' : '\\b';
  return new RegExp(`\\b${escaped}${boundaryEnd}`, 'gi');
}

function extractContextSentence(text: string, start: number, end: number): string {
  // Expand to the surrounding sentence or line for helpful context, capped reasonably
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const nextNewline = text.indexOf('\n', end);
  const lineEnd = nextNewline === -1 ? text.length : nextNewline;

  const line = text.slice(lineStart, lineEnd).trim();
  if (line.length <= 140) {
    return text.slice(start, end);
  }
  return text.slice(start, end);
}

export function scanVagueTerms(
  originalMessage: string,
  extraDefinitions: readonly VagueTermDefinition[] = []
): VagueTermMatch[] {
  const dictionary = [...VAGUE_TERM_DICTIONARY, ...extraDefinitions];
  const rawMatches: VagueTermMatch[] = [];
  const occupiedRanges: Array<{ start: number; end: number }> = [];

  for (const def of dictionary) {
    const candidates = [def.term, ...(def.aliases ?? [])].sort((a, b) => b.length - a.length);

    for (const phrase of candidates) {
      const regex = buildSearchPattern(phrase);
      let match: RegExpExecArray | null;

      while ((match = regex.exec(originalMessage)) !== null) {
        const startIndex = match.index;
        const matchedText = match[0];
        const endIndex = startIndex + matchedText.length;

        const overlaps = occupiedRanges.some(
          (range) => startIndex < range.end && endIndex > range.start
        );

        if (!overlaps) {
          occupiedRanges.push({ start: startIndex, end: endIndex });
          rawMatches.push({
            id: `vague-${def.term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${startIndex}`,
            term: def.term,
            matchedText,
            category: def.category,
            startIndex,
            endIndex,
            sourceQuote: extractContextSentence(originalMessage, startIndex, endIndex),
            impactArea: def.impactArea,
            clarificationQuestion: def.clarificationQuestion,
            explanation: def.explanation,
          });
        }
      }
    }
  }

  return rawMatches.sort((a, b) => a.startIndex - b.startIndex);
}

export function findVagueTermsInText(text: string): VagueTermMatch[] {
  return scanVagueTerms(text);
}
