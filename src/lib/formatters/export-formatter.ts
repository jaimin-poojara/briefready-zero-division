import type {
  AuditResult,
  ChecklistItem,
  ClientQuestion,
  ProjectBriefData,
} from '@/types/audit';

export const BRIEF_FIELD_META: Array<{
  key: keyof ProjectBriefData;
  label: string;
  helper: string;
}> = [
  {
    key: 'clientContext',
    label: 'Client Context',
    helper: 'Business, industry, or background explicitly stated by the client.',
  },
  {
    key: 'projectObjective',
    label: 'Project Objective',
    helper: 'Primary build goal supported by confirmed deliverables.',
  },
  {
    key: 'confirmedDeliverables',
    label: 'Confirmed Deliverables',
    helper: 'Core outputs and technologies explicitly requested.',
  },
  {
    key: 'confirmedFeatures',
    label: 'Confirmed Features',
    helper: 'Specific functionality verified from the original message.',
  },
  {
    key: 'visualDirection',
    label: 'Visual Direction',
    helper: 'Concrete style specs only; subjective words remain "To be confirmed".',
  },
  {
    key: 'projectScope',
    label: 'Project Scope & Pages',
    helper: 'Confirmed page counts, screens, or module boundaries.',
  },
  {
    key: 'timeline',
    label: 'Timeline & Launch Date',
    helper: 'Exact dates or numeric durations; "quickly"/"ASAP" stay unconfirmed.',
  },
  {
    key: 'contentAndAssets',
    label: 'Content & Assets',
    helper: 'Ownership of copywriting, photos, logo, and brand assets.',
  },
  {
    key: 'domainAndHosting',
    label: 'Domain & Hosting',
    helper: 'Responsibility for domain registration, hosting, and deployment.',
  },
  {
    key: 'acceptanceCriteria',
    label: 'Acceptance Criteria',
    helper: 'Definition of done, testing, browser targets, or handoff expectations.',
  },
];

export function formatProjectBriefText(brief: ProjectBriefData): string {
  const lines = ['PROJECT BRIEF (BriefReady — Verified Draft)', '=========================================='];
  for (const field of BRIEF_FIELD_META) {
    lines.push(`${field.label}: ${brief[field.key] || 'To be confirmed'}`);
  }
  return lines.join('\n');
}

export function formatChecklistText(checklist: ChecklistItem[]): string {
  const confirmed = checklist.filter((item) => item.kind === 'confirmed_deliverable');
  const unresolved = checklist.filter((item) => item.kind === 'unresolved_decision');
  const custom = checklist.filter((item) => item.kind === 'custom');

  const lines: string[] = ['DELIVERABLES & DECISIONS CHECKLIST', '=================================='];

  lines.push('', 'Confirmed Deliverables:');
  if (confirmed.length === 0) {
    lines.push('- None confirmed yet (waiting on client clarification)');
  } else {
    for (const item of confirmed) {
      lines.push(`- [${item.completed ? 'x' : ' '}] ${item.text}`);
    }
  }

  if (custom.length > 0) {
    lines.push('', 'Added Checklist Items:');
    for (const item of custom) {
      lines.push(`- [${item.completed ? 'x' : ' '}] ${item.text}`);
    }
  }

  lines.push('', 'Unresolved Decisions (To Be Confirmed — NOT Agreed Deliverables):');
  if (unresolved.length === 0) {
    lines.push('- None remaining');
  } else {
    for (const item of unresolved) {
      lines.push(`- [${item.completed ? 'x' : ' '}] ${item.text}`);
    }
  }

  return lines.join('\n');
}

export function formatClientQuestionsText(questions: ClientQuestion[]): string {
  const lines: string[] = [
    'Thanks for reaching out! Before I share a quote and timeline, could you confirm a few quick details?',
    '',
  ];

  if (questions.length === 0) {
    lines.push('Everything looks clear—no open clarification questions.');
    return lines.join('\n');
  }

  for (const q of questions) {
    lines.push(`${q.priority}. [${q.impactArea}] ${q.topic}: ${q.question}`);
  }

  return lines.join('\n');
}

export function formatCompleteAuditText(
  result: AuditResult,
  editedBrief: ProjectBriefData,
  editedChecklist: ChecklistItem[],
  editedQuestions: ClientQuestion[]
): string {
  const sections: string[] = [
    'BRIEFREADY — COMPLETE REQUIREMENT AUDIT',
    `Audited: ${result.auditedAt}`,
    `Detected Project Type: ${result.detectedProjectType.replace('_', ' ')}`,
    `Readiness: ${result.readiness.readinessScore}% (${result.readiness.readinessLabel}) — ${result.readiness.confirmedCount} Confirmed · ${result.readiness.unclearCount} Unclear · ${result.readiness.missingCount} Missing`,
    '',
    'ORIGINAL CLIENT MESSAGE (VERBATIM)',
    '----------------------------------',
    result.originalMessage,
    '',
    'CONFIRMED REQUIREMENTS',
    '----------------------',
    ...(result.confirmedItems.length > 0
      ? result.confirmedItems.map(
          (i) => `- [${i.dimension}] ${i.statement} (Quote: "${i.sourceQuote}")`
        )
      : ['- None confirmed']),
    '',
    'UNCLEAR / FLAGGED WORDING',
    '-------------------------',
    ...(result.unclearItems.length > 0
      ? result.unclearItems.map(
          (i) =>
            `- [${i.dimension}] ${i.statement}${i.sourceQuote ? ` (Quote: "${i.sourceQuote}")` : ''}${i.downgradeReason ? ` — ${i.downgradeReason}` : ''}`
        )
      : ['- None']),
    '',
    'MISSING BASELINE DECISIONS',
    '--------------------------',
    ...(result.missingItems.length > 0
      ? result.missingItems.map((m) => `- ${m.dimension} (${m.impactArea})`)
      : ['- None']),
    ...((result.contradictionGroups?.length ?? 0) > 0
      ? [
          '',
          'STRUCTURED CONTRADICTIONS & RESOLUTIONS',
          '---------------------------------------',
          ...(result.contradictionGroups ?? []).map(
            (g) =>
              `- [${g.category} · ${g.severity} · ${g.resolutionStatus}] ${g.title} — Side A: ${g.sideA.quotes.map((q) => `"${q}"`).join(', ')} | Side B: ${g.sideB.quotes.map((q) => `"${q}"`).join(', ')}${g.resolutionNote ? ` (Clarification: ${g.resolutionNote})` : ''}`
          ),
        ]
      : []),
    ...((result.dependencySuggestions?.length ?? 0) > 0
      ? [
          '',
          'ADVISORY DEPENDENCY SUGGESTIONS (NOT CONFIRMED)',
          '-----------------------------------------------',
          ...(result.dependencySuggestions ?? []).map(
            (d) =>
              `- [${d.status}] ${d.impliedCapability} (Triggered by "${d.triggerQuote}")`
          ),
        ]
      : []),
    ...((result.clarificationChanges?.length ?? 0) > 0
      ? [
          '',
          'CLIENT CLARIFICATION RECONCILIATION LOG',
          '--------------------------------------',
          ...(result.clarificationChanges ?? []).map(
            (c) =>
              `- [${c.questionTopic}] ${c.previousStatus} -> ${c.newStatus}: ${c.updatedRequirement} | Reply: "${c.clientReply}"${c.verifiedQuote ? ` | Verified Quote: "${c.verifiedQuote}"` : ''}`
          ),
        ]
      : []),
    '',
    formatProjectBriefText(editedBrief),
    '',
    formatChecklistText(editedChecklist),
    '',
    'PRIORITIZED CLIENT QUESTIONS',
    '----------------------------',
    formatClientQuestionsText(editedQuestions),
  ];

  return sections.join('\n');
}
