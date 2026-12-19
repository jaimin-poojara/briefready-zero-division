'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  HelpCircle,
  Info,
  MessageSquareReply,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { buildAuditCompletionOverview } from '@/lib/formatters/completion-overview';
import type {
  AuditResult,
  ChecklistItem,
  ClarificationQuestionState,
  ClientQuestion,
  ProjectBriefData,
  RequirementChangeDiff,
} from '@/types/audit';
import { CopyButton } from './CopyButton';

interface ReadinessBarProps {
  auditResult: AuditResult;
  editedBrief: ProjectBriefData;
  editedChecklist: ChecklistItem[];
  editedQuestions: ClientQuestion[];
  clarificationStates: Record<string, ClarificationQuestionState>;
  clarificationChanges: RequirementChangeDiff[];
  hasFreshCompletion: boolean;
  hasActiveError: boolean;
  sectionRef?: React.RefObject<HTMLElement | null>;
  getCompleteAuditText: () => string;
  onDownloadMarkdown: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export function ReadinessBar({
  auditResult,
  editedBrief,
  editedChecklist,
  editedQuestions,
  clarificationStates,
  clarificationChanges,
  hasFreshCompletion,
  hasActiveError,
  sectionRef,
  getCompleteAuditText,
  onDownloadMarkdown,
  onNavigateSection,
}: ReadinessBarProps) {
  const { readiness, detectedProjectType } = auditResult;
  const [displayedScore, setDisplayedScore] = useState(readiness.readinessScore);
  const [isScoreChanging, setIsScoreChanging] = useState(false);
  const prevScoreRef = useRef(readiness.readinessScore);

  useEffect(() => {
    const target = readiness.readinessScore;
    const start = prevScoreRef.current;
    if (start === target) return;

    prevScoreRef.current = target;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      return;
    }

    if (prefersReduced) {
      const reducedFrame = requestAnimationFrame(() => {
        setDisplayedScore(target);
        setIsScoreChanging(false);
      });
      return () => cancelAnimationFrame(reducedFrame);
    }

    const durationMs = 280;
    const startTime = performance.now();
    let frameId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(start + (target - start) * eased);
      setIsScoreChanging(t < 1);
      setDisplayedScore(nextVal);
      if (t < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        setDisplayedScore(target);
        setIsScoreChanging(false);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [readiness.readinessScore]);

  const overview = useMemo(
    () =>
      buildAuditCompletionOverview({
        auditResult,
        editedBrief,
        editedChecklist,
        editedQuestions,
        clarificationStates,
        clarificationChanges,
        hasFreshCompletion,
        hasActiveError,
      }),
    [
      auditResult,
      editedBrief,
      editedChecklist,
      editedQuestions,
      clarificationStates,
      clarificationChanges,
      hasFreshCompletion,
      hasActiveError,
    ]
  );

  const badgeStyle =
    readiness.readinessLabel === 'Mostly Clear'
      ? 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
      : readiness.readinessLabel === 'Needs Clarification'
        ? 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
        : 'border-[#D6D2C7] bg-[#EFECE4] text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]';

  const barColor =
    readiness.readinessLabel === 'Mostly Clear'
      ? 'bg-gradient-to-r from-[#203A30] to-[#47745B]'
      : readiness.readinessLabel === 'Needs Clarification'
        ? 'bg-gradient-to-r from-[#A68142] to-[#C7A66A]'
        : 'bg-[#7A786F]';

  const headerPillStyle =
    overview.statusTone === 'error_preserved'
      ? 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
      : overview.statusTone === 'fresh_success'
        ? 'border-[#47745B]/55 bg-[#E6E9DD] text-[#203A30] dark:border-[#47745B] dark:bg-[#1D2D24] dark:text-[#DCE6DB]'
        : 'border-[#B6C8BA] bg-[#E6E9DD]/75 text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]';

  const auditedTimeLabel = (() => {
    const parsed = new Date(overview.auditedAt);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  })();

  return (
    <section
      id="section-completion"
      ref={sectionRef}
      aria-label="Audit completion and project readiness summary"
      className={`animate-editorial-enter scroll-mt-24 rounded-2xl border bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.06)] transition-[border-color,box-shadow] duration-300 sm:p-6 dark:bg-[#171E1A] ${
        overview.statusTone === 'fresh_success'
          ? 'border-[#47745B]/60 ring-2 ring-[#47745B]/10 dark:border-[#47745B]/65 dark:ring-[#47745B]/15'
          : 'border-[#E2DFD4] dark:border-[#28332C]'
      }`}
    >
      {/* 1. Completion Header Strip */}
      <div className="flex flex-col gap-3 border-b border-[#E2DFD4] pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-[#28332C]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${headerPillStyle}`}
            >
              {overview.statusTone === 'error_preserved' ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#47745B] dark:text-[#9FC1AC]" aria-hidden="true" />
              )}
              <span>{overview.badgeText}</span>
            </span>

            <span className="rounded-md border border-[#E2DFD4] bg-[#F6F5EF] px-2 py-0.5 text-[11px] font-medium capitalize text-[#585850] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#C8C5BC]">
              {detectedProjectType.replace('_', ' ')}
            </span>

            {auditedTimeLabel && (
              <span className="text-[11px] text-[#676A61] dark:text-[#8E9289]">
                Verified {auditedTimeLabel}
              </span>
            )}
          </div>

          <h2 className="mt-2 font-display text-lg font-bold tracking-tight text-[#252923] sm:text-xl dark:text-[#F3F2EC]">
            {overview.headline}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
            {overview.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadMarkdown}
            className="br-interactive-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-3 py-1.5 text-xs font-medium text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.03)] hover:border-[#C8C4B6] hover:bg-[#F6F5EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC] dark:hover:bg-[#202A24] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            <span>Export .txt</span>
          </button>

          <CopyButton
            label="Copy Complete Audit"
            getText={getCompleteAuditText}
            variant="primary"
          />
        </div>
      </div>

      {/* 2. Prominent Readiness Score + Requirement Counts */}
      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Clarity Readiness
            </span>
            <div className="mt-0.5 flex items-baseline gap-2.5">
              <span
                className={`font-display text-3xl font-extrabold tracking-tight tabular-nums text-[#252923] transition-transform duration-200 dark:text-[#F3F2EC] ${
                  isScoreChanging ? 'scale-[1.03]' : 'scale-100'
                }`}
              >
                {displayedScore}%
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-250 ${badgeStyle}`}
              >
                {readiness.readinessLabel}
              </span>
            </div>
          </div>

          <div className="hidden h-10 w-px bg-[#E2DFD4] sm:block dark:bg-[#28332C]" />

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#section-audit"
              onClick={() => onNavigateSection('section-audit')}
              className="br-interactive-btn inline-flex items-center gap-1.5 rounded-lg border border-[#B6C8BA] bg-[#E6E9DD]/75 px-2.5 py-1 text-xs font-medium text-[#203A30] hover:bg-[#E6E9DD] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{overview.requirements.confirmedCount}</span>
              <span>Confirmed</span>
            </a>

            <a
              href="#section-audit"
              onClick={() => onNavigateSection('section-audit')}
              className="br-interactive-btn inline-flex items-center gap-1.5 rounded-lg border border-[#E6CFA0] bg-[#FBF4E4] px-2.5 py-1 text-xs font-medium text-[#8A5A16] hover:bg-[#F7EBCF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7A66A] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{overview.requirements.unclearCount}</span>
              <span>Unclear</span>
            </a>

            <a
              href="#section-audit"
              onClick={() => onNavigateSection('section-audit')}
              className="br-interactive-btn inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C7] bg-[#EFECE4] px-2.5 py-1 text-xs font-medium text-[#585850] hover:bg-[#E7E3D9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{overview.requirements.missingCount}</span>
              <span>Missing</span>
            </a>

            {overview.conflicts.unresolvedCount > 0 ? (
              <a
                href="#section-conflicts"
                onClick={() => onNavigateSection('section-conflicts')}
                className="br-interactive-btn inline-flex items-center gap-1.5 rounded-lg border border-[#D9A79E] bg-[#FDF1EE] px-2.5 py-1 text-xs font-medium text-[#8A3B31] hover:bg-[#FAE4DF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8A3B31]/60 dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-mono tabular-nums">
                  {overview.conflicts.unresolvedCount}
                </span>
                <span>Conflict(s)</span>
              </a>
            ) : overview.conflicts.resolvedCount > 0 ? (
              <a
                href="#section-conflicts"
                onClick={() => onNavigateSection('section-conflicts')}
                className="br-interactive-btn inline-flex items-center gap-1.5 rounded-lg border border-[#B6C8BA] bg-[#E6E9DD]/75 px-2.5 py-1 text-xs font-medium text-[#203A30] hover:bg-[#E6E9DD] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Conflicts Resolved</span>
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-2.5 py-1 text-xs font-medium text-[#676A61] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#A2A69C]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#47745B]" aria-hidden="true" />
                <span>0 Contradictions</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Progress bar & transparent formula */}
      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEAE0] dark:bg-[#242D28]">
          <div
            className={`h-full rounded-full transition-[width,background-color] duration-[380ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${barColor}`}
            style={{ width: `${Math.max(readiness.readinessScore, 3)}%` }}
          />
        </div>

        <div className="mt-3 flex flex-col gap-1 text-xs text-[#676A61] sm:flex-row sm:items-center sm:justify-between dark:text-[#A2A69C]">
          <span className="flex items-start gap-1.5">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47745B] dark:text-[#C7A66A]" aria-hidden="true" />
            <span>{readiness.formulaExplanation}</span>
          </span>
          <span className="text-[11px] text-[#676A61]/90 dark:text-[#8E9289]">
            {readiness.disclaimer}
          </span>
        </div>

        {readiness.blockingReasons && readiness.blockingReasons.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#585850] dark:text-[#C8C5BC]">
            <span className="font-semibold text-[#8A5A16] dark:text-[#E5C27D]">
              Readiness factors:
            </span>
            {readiness.blockingReasons.map((reason) => (
              <span
                key={reason}
                className="rounded-md border border-[#E2DFD4] bg-[#F6F5EF] px-2 py-0.5 dark:border-[#28332C] dark:bg-[#121814]"
              >
                {reason}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4. Unresolved Contradiction Alert (strictly when real conflicts are open) */}
      {overview.conflicts.unresolvedCount > 0 && (
        <div
          role="status"
          className="mt-4 flex flex-col gap-2.5 rounded-xl border border-[#D9A79E] bg-[#FDF1EE] px-3.5 py-3 text-xs text-[#8A3B31] sm:flex-row sm:items-center sm:justify-between dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong className="font-semibold">
                {overview.conflicts.unresolvedCount} unresolved contradiction
                {overview.conflicts.unresolvedCount === 1 ? '' : 's'} detected:
              </strong>{' '}
              Conflicting statements are held as Unclear and excluded from confirmed deliverables until resolved.
            </p>
          </div>
          <a
            href="#section-conflicts"
            onClick={() => onNavigateSection('section-conflicts')}
            className="br-interactive-btn inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#D9A79E] bg-white px-3 py-1.5 text-xs font-semibold text-[#8A3B31] hover:bg-[#FAF1EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8A3B31]/60 dark:border-[#5A2D26] dark:bg-[#1A1210] dark:text-[#F0BDB6]"
          >
            <span>Inspect Conflicts</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      )}

      {/* 5. Deliverables, Brief & Clarification Summary Grid */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-[#E2DFD4] bg-[#F6F5EF]/75 p-3.5 dark:border-[#28332C] dark:bg-[#121814]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
              <ClipboardCheck
                className="h-3.5 w-3.5 text-[#47745B] dark:text-[#9FC1AC]"
                aria-hidden="true"
              />
              Deliverables &amp; Brief Scope
            </span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#47745B] dark:text-[#9FC1AC]">
              {overview.briefCoverage.confirmedFieldsCount}/{overview.briefCoverage.totalFieldsCount} brief fields
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#585850] dark:text-[#C8C5BC]">
            <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
              {overview.deliverables.confirmedCount}
            </span>{' '}
            confirmed deliverable{overview.deliverables.confirmedCount === 1 ? '' : 's'},{' '}
            <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
              {overview.deliverables.unresolvedCount}
            </span>{' '}
            unresolved checklist decision{overview.deliverables.unresolvedCount === 1 ? '' : 's'} (
            {overview.deliverables.completedCount}/{overview.deliverables.totalCount} checked), and{' '}
            <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
              {overview.briefCoverage.tbcFieldsCount}
            </span>{' '}
            brief section{overview.briefCoverage.tbcFieldsCount === 1 ? '' : 's'} marked &ldquo;To be confirmed&rdquo;.
          </p>
        </div>

        <div className="rounded-xl border border-[#E2DFD4] bg-[#F6F5EF]/75 p-3.5 dark:border-[#28332C] dark:bg-[#121814]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
              <MessageSquareReply
                className="h-3.5 w-3.5 text-[#47745B] dark:text-[#C7A66A]"
                aria-hidden="true"
              />
              Clarification Questions
            </span>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[#8A5A16] dark:text-[#E5C27D]">
              {overview.clarification.openOrSentCount + overview.clarification.answeredCount} pending /{' '}
              {overview.clarification.totalQuestions}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#585850] dark:text-[#C8C5BC]">
            {overview.clarification.totalQuestions === 0 ? (
              'No clarification questions required—all baseline items are accounted for.'
            ) : (
              <>
                <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  {overview.clarification.openOrSentCount}
                </span>{' '}
                open/sent,{' '}
                <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  {overview.clarification.answeredCount}
                </span>{' '}
                awaiting reconciliation,{' '}
                <span className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  {overview.clarification.resolvedCount}
                </span>{' '}
                resolved.
                {overview.clarification.topQuestionTopic && (
                  <span className="block mt-1 text-[11px] text-[#676A61] dark:text-[#A2A69C]">
                    Top priority: <span className="font-medium text-[#252923] dark:text-[#E5E3DB]">{overview.clarification.topQuestionTopic}</span>
                  </span>
                )}
              </>
            )}
          </p>
        </div>
      </div>

      {/* 6. Recommended Next Step + Contextual Section Shortcuts */}
      <div className="mt-4 rounded-xl border border-[#D8E1D6] bg-[#E6E9DD]/45 p-3.5 sm:p-4 dark:border-[#2E3F35] dark:bg-[#141D18]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 min-w-0">
            <Compass
              className="mt-0.5 h-4 w-4 shrink-0 text-[#203A30] dark:text-[#9FC1AC]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#47745B] dark:text-[#C7A66A]">
                What To Do Next
              </div>
              <p className="mt-0.5 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                {overview.guidance.title}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#585850] dark:text-[#C8C5BC]">
                {overview.guidance.detail}
              </p>
            </div>
          </div>

          <a
            href={overview.guidance.priorityHref}
            onClick={() => onNavigateSection(overview.guidance.prioritySectionId)}
            className="br-interactive-btn inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#203A30] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(32,58,48,0.18)] hover:bg-[#2C4F41] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:bg-[#47745B] dark:hover:bg-[#578C6E]"
          >
            <span>{overview.guidance.priorityActionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#D8E1D6]/80 pt-3 dark:border-[#28332C]">
          <span className="mr-1 text-[11px] font-medium text-[#676A61] dark:text-[#A2A69C]">
            Jump to:
          </span>
          {overview.shortcuts.map((shortcut) => (
            <a
              key={shortcut.id}
              href={shortcut.href}
              onClick={() => onNavigateSection(shortcut.sectionId)}
              className={`br-interactive-btn inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 ${
                shortcut.emphasis === 'warning'
                  ? 'border-[#D9A79E] bg-[#FDF1EE] text-[#8A3B31] hover:bg-[#FAE4DF] dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]'
                  : shortcut.emphasis === 'primary'
                    ? 'border-[#47745B]/55 bg-white text-[#203A30] hover:bg-[#E6E9DD] dark:border-[#47745B] dark:bg-[#171E1A] dark:text-[#DCE6DB]'
                    : 'border-[#E2DFD4] bg-white text-[#252923] hover:border-[#B6C8BA] hover:bg-[#F6F5EF] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#E5E3DB] dark:hover:bg-[#1E2722]'
              }`}
            >
              <span>{shortcut.label}</span>
              <span className="font-mono text-[10px] opacity-75">{shortcut.meta}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
