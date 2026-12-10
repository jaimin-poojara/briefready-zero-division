'use client';

import { CheckCircle2, Download, HelpCircle, Info, ShieldAlert } from 'lucide-react';
import type { ReadinessSummary } from '@/types/audit';
import { CopyButton } from './CopyButton';

interface ReadinessBarProps {
  readiness: ReadinessSummary;
  detectedProjectType: string;
  getCompleteAuditText: () => string;
  onDownloadMarkdown: () => void;
}

export function ReadinessBar({
  readiness,
  detectedProjectType,
  getCompleteAuditText,
  onDownloadMarkdown,
}: ReadinessBarProps) {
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

  return (
    <section
      aria-label="Project readiness summary"
      className="rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.06)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Clarity Readiness
            </span>
            <div className="mt-0.5 flex items-baseline gap-2.5">
              <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums text-[#252923] dark:text-[#F3F2EC]">
                {readiness.readinessScore}%
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
              >
                {readiness.readinessLabel}
              </span>
            </div>
          </div>

          <div className="hidden h-10 w-px bg-[#E2DFD4] sm:block dark:bg-[#28332C]" />

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#B6C8BA] bg-[#E6E9DD]/75 px-2.5 py-1 text-xs font-medium text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{readiness.confirmedCount}</span>
              <span>Confirmed</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6CFA0] bg-[#FBF4E4] px-2.5 py-1 text-xs font-medium text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{readiness.unclearCount}</span>
              <span>Unclear</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C7] bg-[#EFECE4] px-2.5 py-1 text-xs font-medium text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{readiness.missingCount}</span>
              <span>Missing</span>
            </div>

            <span className="rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-2.5 py-1 text-xs font-medium capitalize text-[#676A61] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#A2A69C]">
              {detectedProjectType.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-3 py-1.5 text-xs font-medium text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.03)] transition-colors hover:border-[#C8C4B6] hover:bg-[#F6F5EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/60 dark:border-[#28332C] dark:bg-[#18201B] dark:text-[#F3F2EC] dark:hover:bg-[#202A24] cursor-pointer"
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

      {/* Progress bar & transparent explanation */}
      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEAE0] dark:bg-[#242D28]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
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
      </div>
    </section>
  );
}
