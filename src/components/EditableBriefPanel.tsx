'use client';

import { FileEdit, RotateCcw } from 'lucide-react';
import { BRIEF_FIELD_META, formatProjectBriefText } from '@/lib/formatters/export-formatter';
import type { ProjectBriefData } from '@/types/audit';
import { CopyButton } from './CopyButton';
import { RevealSection } from './RevealSection';

interface EditableBriefPanelProps {
  brief: ProjectBriefData;
  onChangeField: (key: keyof ProjectBriefData, value: string) => void;
  onReset: () => void;
}

export function EditableBriefPanel({
  brief,
  onChangeField,
  onReset,
}: EditableBriefPanelProps) {
  return (
    <section
      id="section-brief"
      data-tour="tour-brief"
      aria-label="Editable project brief"
      className="scroll-mt-24 lg:scroll-mt-36 rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.05)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2DFD4] pb-4 dark:border-[#28332C]">
        <div>
          <div className="flex items-center gap-2">
            <FileEdit className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Editable Brief
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Verified Project Brief
          </h2>
          <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
            Prefilled from confirmed evidence only; unresolved fields remain &ldquo;To be
            confirmed&rdquo;.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            title="Reset fields back to verified audit output"
            className="br-interactive-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#676A61] shadow-[0_1px_1px_rgba(37,41,35,0.02)] hover:border-[#C8C4B6] hover:bg-[#F6F5EF] hover:text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C] dark:hover:bg-[#202A24] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <CopyButton label="Copy Project Brief" getText={() => formatProjectBriefText(brief)} />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {BRIEF_FIELD_META.map((field, idx) => {
          const val = brief[field.key];
          const isUnconfirmed = val.trim().toLowerCase().startsWith('to be confirmed');

          return (
            <RevealSection key={field.key} staggerIndex={idx} distance="sm">
              <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`brief-${field.key}`}
                  className="text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]"
                >
                  {field.label}
                </label>
                <span
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors duration-200 ${
                    isUnconfirmed
                      ? 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                      : 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
                  }`}
                >
                  {isUnconfirmed ? 'To be confirmed' : 'Confirmed'}
                </span>
              </div>

              <textarea
                id={`brief-${field.key}`}
                rows={2}
                value={val}
                onChange={(e) => onChangeField(field.key, e.target.value)}
                className={`w-full resize-y rounded-lg border px-3 py-2 text-xs leading-relaxed transition-all duration-150 focus:outline-none focus:ring-3 ${
                  isUnconfirmed
                    ? 'border-[#E6CFA0]/85 bg-[#FBF4E4]/45 text-[#252923] focus:border-[#47745B] focus:bg-white focus:ring-[#47745B]/15 dark:border-[#5D4926] dark:bg-[#262015]/40 dark:text-[#F3F2EC] dark:focus:bg-[#141A16]'
                    : 'border-[#E2DFD4] bg-[#F6F5EF] text-[#252923] focus:border-[#47745B] focus:bg-white focus:ring-[#47745B]/15 dark:border-[#28332C] dark:bg-[#121814] dark:text-[#F3F2EC] dark:focus:bg-[#141A16]'
                }`}
              />
              <span className="text-[11px] leading-snug text-[#676A61] dark:text-[#8E9289]">
                {field.helper}
              </span>
              </div>
            </RevealSection>
          );
        })}
      </div>
    </section>
  );
}
