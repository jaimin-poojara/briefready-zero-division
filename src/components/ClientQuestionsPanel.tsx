'use client';

import { MessageSquareQuote, Trash2 } from 'lucide-react';
import { formatClientQuestionsText } from '@/lib/formatters/export-formatter';
import type { ClientQuestion } from '@/types/audit';
import { CopyButton } from './CopyButton';

interface ClientQuestionsPanelProps {
  questions: ClientQuestion[];
  onEditQuestion: (id: string, value: string) => void;
  onRemoveQuestion: (id: string) => void;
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

export function ClientQuestionsPanel({
  questions,
  onEditQuestion,
  onRemoveQuestion,
}: ClientQuestionsPanelProps) {
  return (
    <section
      id="section-questions"
      aria-label="Prioritized client questions"
      className="rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.05)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2DFD4] pb-4 dark:border-[#28332C]">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareQuote
              className="h-4 w-4 text-[#203A30] dark:text-[#8FB09C]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
              Client Follow-Up
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Prioritized Client Questions
          </h2>
          <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
            Ranked by impact on scope, cost, timeline, responsibilities, and done criteria.
          </p>
        </div>

        <CopyButton
          label="Copy Client Questions"
          variant="primary"
          getText={() => formatClientQuestionsText(questions)}
        />
      </div>

      {questions.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#E2DFD4] p-4 text-center text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
          No open clarification questions needed.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {questions.map((q) => (
            <div
              key={q.id}
              className="rounded-xl border border-[#E2DFD4] bg-[#F6F5EF] p-3.5 transition-colors hover:border-[#C8C4B6] dark:border-[#28332C] dark:bg-[#141A16] dark:hover:border-[#3A453E]"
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
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
