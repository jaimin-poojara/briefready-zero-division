'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  GitCompareArrows,
  HelpCircle,
  MessageSquareText,
  ShieldAlert,
} from 'lucide-react';
import type { RequirementChangeDiff } from '@/types/audit';
import { RevealSection } from './RevealSection';

interface ClarificationComparisonPanelProps {
  changes: RequirementChangeDiff[];
}

type ComparisonFilter = 'all' | 'confirmed' | 'review' | 'contradiction';

const STATUS_BADGE: Record<'Confirmed' | 'Unclear' | 'Missing' | 'New', string> = {
  Confirmed:
    'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]',
  Unclear:
    'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]',
  Missing:
    'border-[#D6D2C7] bg-[#EFECE4] text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]',
  New:
    'border-[#E2DFD4] bg-white text-[#676A61] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C]',
};

const SOURCE_LABELS: Record<RequirementChangeDiff['evidenceSource'], string> = {
  client_reply: 'Verified from Client Reply',
  original_message: 'Original Client Message',
  unverified: 'Rejected · Unverified Quote',
};

export function ClarificationComparisonPanel({
  changes,
}: ClarificationComparisonPanelProps) {
  const [filter, setFilter] = useState<ComparisonFilter>('all');

  if (changes.length === 0) {
    return null;
  }

  const ordered = [...changes].reverse();
  const filtered = ordered.filter((c) => {
    if (filter === 'confirmed') return c.newStatus === 'Confirmed';
    if (filter === 'review') return c.requiresHumanReview || c.newStatus !== 'Confirmed';
    if (filter === 'contradiction') return c.changeType === 'new_contradiction';
    return true;
  });

  return (
    <section
      id="section-clarification-diff"
      aria-label="Before and after requirement comparison"
      className="animate-editorial-enter scroll-mt-24 lg:scroll-mt-36 rounded-2xl border border-[#B6C8BA] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.06)] sm:p-6 dark:border-[#3A5344] dark:bg-[#171E1A]"
    >
      <div className="flex flex-col gap-3 border-b border-[#E2DFD4] pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-[#28332C]">
        <div>
          <div className="flex items-center gap-2">
            <GitCompareArrows
              className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Reconciliation Audit Trail
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Before &amp; After Requirement Comparison ({changes.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
            Every clarification transition preserves the exact previous state, client reply, and verified source quote.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] p-1 dark:border-[#28332C] dark:bg-[#121814]"
          role="tablist"
          aria-label="Filter requirement changes"
        >
          {(
            [
              { id: 'all', label: `All (${changes.length})` },
              {
                id: 'confirmed',
                label: `Confirmed (${changes.filter((c) => c.newStatus === 'Confirmed').length})`,
              },
              {
                id: 'review',
                label: `Review (${changes.filter((c) => c.requiresHumanReview).length})`,
              },
              {
                id: 'contradiction',
                label: `Conflicts (${changes.filter((c) => c.changeType === 'new_contradiction').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#203A30] shadow-[0_1px_2px_rgba(32,58,48,0.08)] dark:bg-[#1E2B24] dark:text-[#F3F2EC]'
                  : 'text-[#676A61] hover:text-[#252923] dark:text-[#A2A69C] dark:hover:text-[#F3F2EC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#E2DFD4] p-4 text-center text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
          No reconciliation updates match this filter.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3.5">
          {filtered.map((diff, idx) => (
            <RevealSection key={diff.id} staggerIndex={idx} distance="sm">
              <article className="rounded-xl border border-[#E2DFD4] bg-[#F6F5EF]/80 p-4 transition-all duration-150 dark:border-[#28332C] dark:bg-[#141A16]">
              {/* Meta & status transition row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-[#E2DFD4] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#203A30] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#DCE6DB]">
                    {diff.questionTopic}
                  </span>

                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[diff.previousStatus]}`}
                  >
                    {diff.previousStatus}
                  </span>

                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#676A61] dark:text-[#A2A69C]"
                    aria-hidden="true"
                  />

                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[diff.newStatus]}`}
                  >
                    {diff.newStatus === 'Confirmed' ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : diff.changeType === 'new_contradiction' ? (
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <HelpCircle className="h-3 w-3" aria-hidden="true" />
                    )}
                    {diff.newStatus}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                      diff.evidenceSource === 'unverified'
                        ? 'border-[#D9A79E] bg-[#FDF1EE] text-[#8A3B31] dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]'
                        : 'border-[#E2DFD4] bg-white text-[#585850] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#C8C5BC]'
                    }`}
                  >
                    {SOURCE_LABELS[diff.evidenceSource]}
                  </span>

                  {diff.requiresHumanReview && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#E6CFA0] bg-[#FBF4E4] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]">
                      <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                      Human Review Required
                    </span>
                  )}
                </div>
              </div>

              {/* Before / After Grid */}
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#E2DFD4] bg-white p-3 dark:border-[#28332C] dark:bg-[#171E1A]">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#676A61] dark:text-[#A2A69C]">
                    Previous Requirement
                  </span>
                  <p className="mt-1 text-xs font-medium text-[#252923] dark:text-[#E5E3DB]">
                    {diff.previousRequirement ?? 'Not previously confirmed in initial request'}
                  </p>
                </div>

                <div className="rounded-lg border border-[#D8E1D6] bg-white p-3 dark:border-[#2E3F35] dark:bg-[#171E1A]">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#47745B] dark:text-[#9FC1AC]">
                    Updated Requirement
                  </span>
                  <p className="mt-1 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                    {diff.updatedRequirement}
                  </p>
                </div>
              </div>

              {/* Exact Client Reply + Verified Quote */}
              <div className="mt-3 flex flex-col gap-2 rounded-lg border border-[#E2DFD4] bg-white/90 p-3 text-xs dark:border-[#28332C] dark:bg-[#121814]">
                <div className="flex items-start gap-1.5 text-[#585850] dark:text-[#C8C5BC]">
                  <MessageSquareText
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47745B] dark:text-[#C7A66A]"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">
                    <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
                      Exact Client Reply:{' '}
                    </span>
                    <span className="font-mono text-[11.5px]">&ldquo;{diff.clientReply}&rdquo;</span>
                  </span>
                </div>

                {diff.verifiedQuote ? (
                  <div className="flex items-start gap-1.5 text-[#585850] dark:text-[#C8C5BC]">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47745B]"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
                        Verified Source Quote:{' '}
                      </span>
                      <span className="font-mono text-[11.5px]">&ldquo;{diff.verifiedQuote}&rdquo;</span>
                    </span>
                  </div>
                ) : (
                  <div className="flex items-start gap-1.5 text-[#8A3B31] dark:text-[#F0BDB6]">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>No verbatim quote verified — change blocked from Confirmed status.</span>
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
                  {diff.explanation}
                </p>
              </div>
              </article>
            </RevealSection>
          ))}
        </div>
      )}
    </section>
  );
}
