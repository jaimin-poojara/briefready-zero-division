'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FastForward,
  History,
  Loader2,
  MessageSquareQuote,
  MessageSquareReply,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatClientQuestionsText } from '@/lib/formatters/export-formatter';
import type {
  ClarificationQuestionState,
  ClarificationQuestionStatus,
  ClientQuestion,
} from '@/types/audit';
import { CopyButton } from './CopyButton';
import { RevealSection } from './RevealSection';

interface ClientQuestionsPanelProps {
  questions: ClientQuestion[];
  clarificationStates?: Record<string, ClarificationQuestionState>;
  selectedQuestionIdsForReconcile?: string[];
  isReconciling?: boolean;
  reconcileError?: string | null;
  cooldownSeconds?: number;
  onEditQuestion: (id: string, value: string) => void;
  onRemoveQuestion: (id: string) => void;
  onMarkSent?: (questionId: string) => void;
  onReopenQuestion?: (questionId: string) => void;
  onSkipQuestion?: (questionId: string, reason: string) => void;
  onReplyDraftChange?: (questionId: string, draft: string) => void;
  onToggleSelectForReconcile?: (questionId: string) => void;
  onReconcileSelected?: (overrideQuestionIds?: string[]) => void;
}

const IMPACT_BADGE_COLORS: Record<ClientQuestion['impactArea'], string> = {
  Scope:
    'border-[#D6D2C7] bg-[#EFECE4] text-[#252923] dark:border-[#353732] dark:bg-[#212320] dark:text-[#E5E3DB]',
  'Cost Estimation':
    'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]',
  Timeline:
    'border-[#C7A66A]/55 bg-[#FAF5EA] text-[#7D5E29] dark:border-[#5D4926] dark:bg-[#241E14] dark:text-[#C7A66A]',
  Responsibilities:
    'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]',
  'Completion Criteria':
    'border-[#E2DFD4] bg-white text-[#676A61] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C]',
};

const STATUS_BADGE: Record<
  ClarificationQuestionStatus,
  { label: string; className: string }
> = {
  open: {
    label: 'Open',
    className:
      'border-[#E2DFD4] bg-white text-[#585850] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#C8C5BC]',
  },
  sent: {
    label: 'Sent',
    className:
      'border-[#C7A66A]/65 bg-[#FAF5EA] text-[#7D5E29] dark:border-[#5D4926] dark:bg-[#241E14] dark:text-[#E5C27D]',
  },
  answered: {
    label: 'Answered · Needs Review',
    className:
      'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]',
  },
  resolved: {
    label: 'Resolved',
    className:
      'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]',
  },
  skipped: {
    label: 'Skipped',
    className:
      'border-[#D6D2C7] bg-[#EFECE4] text-[#676A61] dark:border-[#353732] dark:bg-[#212320] dark:text-[#A2A69C]',
  },
};

type QuestionFilter = 'all' | 'active' | 'answered_resolved' | 'skipped';

export function ClientQuestionsPanel({
  questions,
  clarificationStates = {},
  selectedQuestionIdsForReconcile = [],
  isReconciling = false,
  reconcileError = null,
  cooldownSeconds = 0,
  onEditQuestion,
  onRemoveQuestion,
  onMarkSent,
  onReopenQuestion,
  onSkipQuestion,
  onReplyDraftChange,
  onToggleSelectForReconcile,
  onReconcileSelected,
}: ClientQuestionsPanelProps) {
  const [filter, setFilter] = useState<QuestionFilter>('all');
  const [openReplyEditors, setOpenReplyEditors] = useState<Record<string, boolean>>({});
  const [openHistoryIds, setOpenHistoryIds] = useState<Record<string, boolean>>({});
  const [skippingId, setSkippingId] = useState<string | null>(null);
  const [skipReasonDraft, setSkipReasonDraft] = useState('');

  const statusCounts: Record<ClarificationQuestionStatus, number> = {
    open: 0,
    sent: 0,
    answered: 0,
    resolved: 0,
    skipped: 0,
  };

  for (const q of questions) {
    const st = clarificationStates[q.id]?.status ?? 'open';
    statusCounts[st] += 1;
  }

  const filteredQuestions = questions.filter((q) => {
    const st = clarificationStates[q.id]?.status ?? 'open';
    if (filter === 'active') return st === 'open' || st === 'sent';
    if (filter === 'answered_resolved') return st === 'answered' || st === 'resolved';
    if (filter === 'skipped') return st === 'skipped';
    return true;
  });

  const readyToReconcileIds = selectedQuestionIdsForReconcile.filter((qId) => {
    const draft = (clarificationStates[qId]?.replyDraft ?? '').trim();
    return draft.length >= 2;
  });

  const activeQuestionsForCopy = questions.filter((q) => {
    const st = clarificationStates[q.id]?.status ?? 'open';
    return st !== 'skipped' && st !== 'resolved';
  });

  function toggleReplyEditor(qId: string) {
    setOpenReplyEditors((prev) => ({
      ...prev,
      [qId]: !prev[qId],
    }));
  }

  function handleConfirmSkip(qId: string) {
    if (!onSkipQuestion) return;
    onSkipQuestion(qId, skipReasonDraft.trim() || 'Marked irrelevant / out of Phase 1 scope');
    setSkippingId(null);
    setSkipReasonDraft('');
  }

  const isCoolingDown = cooldownSeconds > 0;

  return (
    <section
      id="section-questions"
      data-tour="tour-questions"
      aria-label="Prioritized client questions and clarification workflow"
      className="scroll-mt-24 lg:scroll-mt-36 rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.05)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2DFD4] pb-4 dark:border-[#28332C]">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareQuote
              className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Client Follow-Up &amp; Reply Workflow
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Prioritized Client Questions ({questions.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
            Mark questions sent, log or edit client responses, skip irrelevant items, and reconcile verified replies into your audit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onReconcileSelected && readyToReconcileIds.length > 0 && (
            <button
              type="button"
              disabled={isReconciling || isCoolingDown}
              onClick={() => onReconcileSelected(readyToReconcileIds)}
              className="br-interactive-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#203A30] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(32,58,48,0.18)] hover:bg-[#2C4F41] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/75 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer dark:bg-[#47745B] dark:hover:bg-[#578C6E]"
            >
              {isReconciling ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Reconciling…</span>
                </>
              ) : isCoolingDown ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[#E8D2A4]" aria-hidden="true" />
                  <span>Wait {cooldownSeconds}s</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[#E8D2A4]" aria-hidden="true" />
                  <span>Reconcile Replies ({readyToReconcileIds.length})</span>
                </>
              )}
            </button>
          )}

          <CopyButton
            label="Copy Client Questions"
            variant="primary"
            getText={() => formatClientQuestionsText(activeQuestionsForCopy)}
          />
        </div>
      </div>

      {/* Status summary & filter pills */}
      {questions.length > 0 && (
        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                ['open', statusCounts.open],
                ['sent', statusCounts.sent],
                ['answered', statusCounts.answered],
                ['resolved', statusCounts.resolved],
                ['skipped', statusCounts.skipped],
              ] as const
            ).map(([statusKey, count]) => (
              <span
                key={statusKey}
                className={`rounded-md border px-2 py-0.5 font-medium ${STATUS_BADGE[statusKey].className}`}
              >
                {STATUS_BADGE[statusKey].label}: <span className="font-mono">{count}</span>
              </span>
            ))}
          </div>

          <div
            className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] p-1 dark:border-[#28332C] dark:bg-[#121814]"
            role="tablist"
            aria-label="Filter clarification questions"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Open / Sent' },
                { id: 'answered_resolved', label: 'Answered / Resolved' },
                { id: 'skipped', label: 'Skipped' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-[#203A30] shadow-xs dark:bg-[#1E2B24] dark:text-[#F3F2EC]'
                    : 'text-[#676A61] hover:text-[#252923] dark:text-[#A2A69C] dark:hover:text-[#F3F2EC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {reconcileError && (
        <div
          role="alert"
          className="animate-toast-enter mt-3.5 flex flex-col gap-2.5 rounded-xl border border-[#D9A79E] bg-[#FDF1EE] p-3 text-xs text-[#8A3B31] sm:flex-row sm:items-center sm:justify-between dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">{reconcileError}</p>
              {!/preserved|remain saved/i.test(reconcileError) && (
                <p className="mt-0.5 opacity-90">
                  Your client reply drafts remain safely preserved locally and can be retried.
                </p>
              )}
            </div>
          </div>

          {onReconcileSelected && readyToReconcileIds.length > 0 && !isReconciling && (
            <button
              type="button"
              disabled={isCoolingDown}
              onClick={() => onReconcileSelected(readyToReconcileIds)}
              className="br-interactive-btn inline-flex min-h-[32px] shrink-0 items-center justify-center rounded-lg border border-[#D9A79E] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8A3B31] hover:bg-[#FDF6F4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8A3B31]/60 disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#6E3D36] dark:bg-[#1E1412] dark:text-[#F0BDB6] cursor-pointer"
            >
              {isCoolingDown ? `Retry in ${cooldownSeconds}s` : 'Retry Reconciliation'}
            </button>
          )}
        </div>
      )}

      {questions.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#E2DFD4] p-4 text-center text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
          No open clarification questions remaining. All addressed items are recorded below.
        </p>
      ) : filteredQuestions.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#E2DFD4] p-4 text-center text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
          No questions match the selected filter.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {filteredQuestions.map((q, qIdx) => {
            const qState = clarificationStates[q.id];
            const status: ClarificationQuestionStatus = qState?.status ?? 'open';
            const statusMeta = STATUS_BADGE[status];
            const replyDraft = qState?.replyDraft ?? '';
            const hasDraft = replyDraft.trim().length > 0;
            const isSelected = selectedQuestionIdsForReconcile.includes(q.id);
            const showEditor =
              openReplyEditors[q.id] ?? (hasDraft || status === 'answered');
            const showHistory = openHistoryIds[q.id] ?? false;

            const isCoolingDown = cooldownSeconds > 0;

  return (
              <RevealSection key={q.id} staggerIndex={qIdx} distance="sm">
                <div
                  className={`rounded-xl border p-3.5 transition-all duration-150 ${
                  status === 'skipped'
                    ? 'border-[#E2DFD4] bg-[#EFECE4]/65 opacity-80 dark:border-[#28332C] dark:bg-[#121714]'
                    : status === 'resolved'
                      ? 'border-[#B6C8BA] bg-[#E6E9DD]/35 dark:border-[#3A5344] dark:bg-[#17211B]'
                      : 'border-[#E2DFD4] bg-[#F6F5EF] hover:border-[#C8C4B6] dark:border-[#28332C] dark:bg-[#141A16] dark:hover:border-[#3A453E]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#203A30] font-mono text-[11px] font-semibold tabular-nums text-white dark:bg-[#47745B]">
                      {q.priority}
                    </span>
                    <span className="text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                      {q.topic}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${IMPACT_BADGE_COLORS[q.impactArea]}`}
                    >
                      {q.impactArea}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveQuestion(q.id)}
                    aria-label={`Remove question ${q.priority}`}
                    className="rounded-md p-1 text-[#676A61] opacity-75 transition-all hover:bg-[#FAF1EF] hover:text-[#8A3B31] hover:opacity-100 dark:hover:bg-[#2A1A18] dark:hover:text-[#F0BDB6] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={q.question}
                  onChange={(e) => onEditQuestion(q.id, e.target.value)}
                  aria-label={`Edit question ${q.priority}`}
                  className="mt-2.5 w-full resize-y rounded-lg border border-[#E2DFD4] bg-white px-3 py-2 text-xs leading-relaxed text-[#252923] transition-colors focus:border-[#47745B] focus:outline-none focus:ring-3 focus:ring-[#47745B]/15 dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]"
                />

                <p className="mt-1.5 text-[11px] leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
                  Reason: {q.reason}
                </p>

                {status === 'skipped' && qState?.skippedReason && (
                  <p className="mt-1.5 rounded-lg border border-[#D6D2C7] bg-white px-2.5 py-1.5 text-[11px] text-[#585850] dark:border-[#353732] dark:bg-[#171E1A] dark:text-[#C8C5BC]">
                    <span className="font-semibold">Skipped reason:</span> {qState.skippedReason}
                  </p>
                )}

                {qState && qState.affectedItemIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#203A30] dark:text-[#9FC1AC]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Updated {qState.affectedItemIds.length} requirement record(s).{' '}
                      <a
                        href="#section-clarification-diff"
                        className="font-semibold underline underline-offset-2 hover:text-[#47745B]"
                      >
                        Inspect comparison
                      </a>
                    </span>
                  </div>
                )}

                {/* Action buttons bar */}
                {(onMarkSent || onSkipQuestion || onReplyDraftChange) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#E2DFD4]/80 pt-2.5 dark:border-[#28332C]">
                    {onMarkSent && status === 'open' && (
                      <button
                        type="button"
                        onClick={() => onMarkSent(q.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-white px-2 py-1 text-[11px] font-medium text-[#252923] transition-colors hover:border-[#C7A66A] hover:bg-[#FAF5EA] cursor-pointer dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]"
                      >
                        <Send className="h-3 w-3 text-[#C7A66A]" aria-hidden="true" />
                        Mark Sent
                      </button>
                    )}

                    {onReplyDraftChange && status !== 'skipped' && (
                      <button
                        type="button"
                        onClick={() => toggleReplyEditor(q.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-white px-2 py-1 text-[11px] font-medium text-[#203A30] transition-colors hover:border-[#47745B] hover:bg-[#E6E9DD]/50 cursor-pointer dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#DCE6DB]"
                      >
                        <MessageSquareReply className="h-3 w-3" aria-hidden="true" />
                        {showEditor
                          ? 'Hide Reply Box'
                          : qState?.latestReply
                            ? 'Add / Edit Reply'
                            : 'Record Client Reply'}
                      </button>
                    )}

                    {onSkipQuestion && status !== 'skipped' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSkippingId(skippingId === q.id ? null : q.id);
                          setSkipReasonDraft('');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-white px-2 py-1 text-[11px] font-medium text-[#676A61] transition-colors hover:bg-[#EFECE4] hover:text-[#252923] cursor-pointer dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C]"
                      >
                        <FastForward className="h-3 w-3" aria-hidden="true" />
                        Skip
                      </button>
                    )}

                    {onReopenQuestion && (status === 'skipped' || status === 'sent') && (
                      <button
                        type="button"
                        onClick={() => onReopenQuestion(q.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-white px-2 py-1 text-[11px] font-medium text-[#252923] transition-colors hover:bg-[#EFECE4] cursor-pointer dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reopen
                      </button>
                    )}

                    {qState && qState.replyHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenHistoryIds((prev) => ({ ...prev, [q.id]: !showHistory }))
                        }
                        className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#676A61] transition-colors hover:text-[#252923] cursor-pointer dark:text-[#A2A69C] dark:hover:text-[#F3F2EC]"
                      >
                        <History className="h-3 w-3" aria-hidden="true" />
                        Reply history ({qState.replyHistory.length})
                      </button>
                    )}
                  </div>
                )}

                {/* Skip reason input */}
                <div
                  data-open={skippingId === q.id ? 'true' : 'false'}
                  aria-hidden={skippingId !== q.id}
                  className={`br-accordion-grid ${skippingId === q.id ? 'mt-2.5' : ''}`}
                >
                  <div className="br-accordion-inner">
                    <div className="flex flex-col gap-2 rounded-lg border border-[#E2DFD4] bg-white p-2.5 sm:flex-row dark:border-[#28332C] dark:bg-[#171E1A]">
                      <input
                        type="text"
                        value={skipReasonDraft}
                        onChange={(e) => setSkipReasonDraft(e.target.value)}
                        aria-label={`Reason for skipping question ${q.priority}`}
                        placeholder="Optional reason for skipping (e.g., already decided in call)"
                        maxLength={300}
                        className="flex-1 rounded-md border border-[#E2DFD4] bg-[#F6F5EF] px-2.5 py-1 text-xs text-[#252923] focus:border-[#203A30] focus:outline-none dark:border-[#28332C] dark:bg-[#121814] dark:text-[#F3F2EC]"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmSkip(q.id)}
                          className="rounded-md bg-[#203A30] px-2.5 py-1 text-xs font-medium text-white cursor-pointer dark:bg-[#47745B]"
                        >
                          Confirm Skip
                        </button>
                        <button
                          type="button"
                          onClick={() => setSkippingId(null)}
                          className="rounded-md border border-[#E2DFD4] px-2.5 py-1 text-xs text-[#676A61] cursor-pointer dark:border-[#28332C] dark:text-[#A2A69C]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Client reply editor */}
                {onReplyDraftChange && status !== 'skipped' && (
                  <div
                    data-open={showEditor ? 'true' : 'false'}
                    aria-hidden={!showEditor}
                    className={`br-accordion-grid ${showEditor ? 'mt-2.5' : ''}`}
                  >
                    <div className="br-accordion-inner">
                      <div className="rounded-lg border border-[#D8E1D6] bg-white p-3 dark:border-[#2E3F35] dark:bg-[#121814]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`reply-input-${q.id}`}
                            className="text-[11px] font-semibold text-[#203A30] dark:text-[#9FC1AC]"
                          >
                            Client Response for &ldquo;{q.topic}&rdquo; (treated as untrusted data)
                          </label>

                          {onToggleSelectForReconcile && hasDraft && (
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#585850] cursor-pointer dark:text-[#C8C5BC]">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => onToggleSelectForReconcile(q.id)}
                                className="h-3.5 w-3.5 accent-[#203A30] dark:accent-[#47745B]"
                              />
                              <span>Include in batch</span>
                            </label>
                          )}
                        </div>

                        <textarea
                          id={`reply-input-${q.id}`}
                          rows={2}
                          value={replyDraft}
                          onChange={(e) => onReplyDraftChange(q.id, e.target.value)}
                          placeholder="Paste or edit the client's exact reply to this question before reconciling..."
                          maxLength={4000}
                          className="mt-1.5 w-full resize-y rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-3 py-2 text-xs text-[#252923] focus:border-[#47745B] focus:outline-none dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]"
                        />

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10.5px] text-[#676A61] dark:text-[#A2A69C]">
                            Vague answers remain Unclear; new conflicts are flagged automatically.
                          </span>

                          {onReconcileSelected && (
                            <button
                              type="button"
                              disabled={isReconciling || isCoolingDown || replyDraft.trim().length < 2}
                              onClick={() => onReconcileSelected([q.id])}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#203A30] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#2C4F41] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer dark:bg-[#47745B] dark:hover:bg-[#578C6E]"
                            >
                              {isReconciling ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Sparkles className="h-3 w-3 text-[#E8D2A4]" aria-hidden="true" />
                              )}
                              <span>{isCoolingDown ? `Wait ${cooldownSeconds}s` : 'Reconcile Reply'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Reply History */}
                {qState && qState.replyHistory.length > 0 && (
                  <div
                    data-open={showHistory ? 'true' : 'false'}
                    aria-hidden={!showHistory}
                    className={`br-accordion-grid ${showHistory ? 'mt-2.5' : ''}`}
                  >
                    <div className="br-accordion-inner">
                      <div className="flex flex-col gap-1.5 rounded-lg border border-[#E2DFD4] bg-white p-2.5 text-[11px] dark:border-[#28332C] dark:bg-[#121814]">
                        <span className="font-semibold text-[#585850] dark:text-[#C8C5BC]">
                          Recorded Client Replies
                        </span>
                        {qState.replyHistory.map((entry, idx) => (
                          <div
                            key={entry.id}
                            className="rounded border border-[#E2DFD4]/80 bg-[#F6F5EF] px-2.5 py-1.5 dark:border-[#28332C] dark:bg-[#171E1A]"
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#676A61] dark:text-[#A2A69C]">
                              <span>Reply #{idx + 1}</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                {new Date(entry.recordedAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1 break-words font-mono text-[11px] text-[#252923] dark:text-[#E5E3DB]">
                              &ldquo;{entry.replyText}&rdquo;
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                </div>
              </RevealSection>
            );
          })}
        </div>
      )}
    </section>
  );
}
