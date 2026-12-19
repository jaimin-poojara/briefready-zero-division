'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  HelpCircle,
  Link2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AuditRequirementItem, MissingRequirementItem } from '@/types/audit';
import { RevealSection } from './RevealSection';

interface AuditReviewPanelProps {
  confirmedItems: AuditRequirementItem[];
  unclearItems: AuditRequirementItem[];
  missingItems: MissingRequirementItem[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
}

type FilterTab = 'all' | 'confirmed' | 'unclear' | 'missing';

export function AuditReviewPanel({
  confirmedItems,
  unclearItems,
  missingItems,
  selectedItemId,
  onSelectItem,
}: AuditReviewPanelProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const selectedCardRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!selectedItemId) return;
    const isConfirmed = confirmedItems.some((i) => i.id === selectedItemId);
    const isUnclear = unclearItems.some((i) => i.id === selectedItemId);
    const isMissing = missingItems.some((i) => i.id === selectedItemId);

    if (
      (activeTab === 'confirmed' && !isConfirmed) ||
      (activeTab === 'unclear' && !isUnclear) ||
      (activeTab === 'missing' && !isMissing)
    ) {
      setActiveTab('all');
    }
  }, [selectedItemId, activeTab, confirmedItems, unclearItems, missingItems]);

  useEffect(() => {
    if (selectedItemId && selectedCardRef.current) {
      selectedCardRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [selectedItemId, activeTab]);

  const showConfirmed = activeTab === 'all' || activeTab === 'confirmed';
  const showUnclear = activeTab === 'all' || activeTab === 'unclear';
  const showMissing = activeTab === 'all' || activeTab === 'missing';

  return (
    <section
      id="section-audit"
      data-tour="tour-audit"
      aria-label="Requirement verification breakdown"
      className="scroll-mt-24 lg:scroll-mt-36 rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.05)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]"
    >
      <div className="flex flex-col gap-3 border-b border-[#E2DFD4] pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-[#28332C]">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
            Verification Breakdown
          </span>
          <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
            Confirmed, Unclear &amp; Missing Evidence
          </h2>
          <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
            Select any card to trace its source quote or absent decision on the left.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] p-1 dark:border-[#28332C] dark:bg-[#121814]"
          role="tablist"
          aria-label="Filter requirement categories"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'confirmed', label: `Confirmed (${confirmedItems.length})` },
              { id: 'unclear', label: `Unclear (${unclearItems.length})` },
              { id: 'missing', label: `Missing (${missingItems.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-[#203A30] shadow-[0_1px_2px_rgba(32,58,48,0.08)] dark:bg-[#1E2B24] dark:text-[#F3F2EC]'
                  : 'text-[#676A61] hover:text-[#252923] dark:text-[#A2A69C] dark:hover:text-[#F3F2EC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-6">
        {/* Confirmed — Emerald Sage */}
        {showConfirmed && (
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#203A30] dark:text-[#9FC1AC]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#47745B]" aria-hidden="true" />
              <span>Confirmed ({confirmedItems.length})</span>
            </h3>
            {confirmedItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E2DFD4] p-3.5 text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
                No requirements met strict verbatim and semantic confirmation.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {confirmedItems.map((item, idx) => {
                  const isSelected = selectedItemId === item.id;
                  return (
                    <RevealSection key={item.id} staggerIndex={idx} distance="sm">
                      <button
                        ref={isSelected ? selectedCardRef : undefined}
                      type="button"
                      onClick={() => onSelectItem(item.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${
                        isSelected
                          ? 'border-[#203A30] bg-[#E6E9DD]/80 ring-2 ring-[#47745B]/20 dark:border-[#8FB09C] dark:bg-[#1F2D25]'
                          : 'border-[#E2DFD4] bg-[#F6F5EF]/60 hover:border-[#B6C8BA] hover:bg-[#E6E9DD]/45 dark:border-[#28332C] dark:bg-[#141A16] dark:hover:border-[#3A5344]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[#B6C8BA] bg-[#E6E9DD] px-2 py-0.5 text-[11px] font-medium text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]">
                            {item.dimension}
                          </span>
                          {item.evidenceSource === 'client_reply' && (
                            <span className="rounded-md border border-[#C7A66A]/60 bg-[#FBF4E4] px-1.5 py-0.5 text-[10px] font-semibold text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]">
                              From Client Reply
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#47745B] dark:text-[#9FC1AC]">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {item.evidenceSource === 'client_reply'
                            ? 'Verified in reply'
                            : 'Verified verbatim'}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-[#252923] dark:text-[#F3F2EC]">
                        {item.statement}
                      </p>
                      <div className="mt-2 flex items-start gap-1.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
                        <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#47745B] dark:text-[#8FB09C]" />
                        <span>
                          Quote:{' '}
                          <span className="break-words font-mono text-[11.5px] text-[#252923] dark:text-[#E5E3DB]">
                            &ldquo;{item.sourceQuote}&rdquo;
                          </span>
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
                        {item.evidenceExplanation}
                      </p>
                      </button>
                    </RevealSection>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Unclear — Champagne Amber */}
        {showUnclear && (
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8A5A16] dark:text-[#E5C27D]">
              <HelpCircle className="h-3.5 w-3.5 text-[#C7A66A]" aria-hidden="true" />
              <span>Unclear / Subjective ({unclearItems.length})</span>
            </h3>
            {unclearItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E2DFD4] p-3.5 text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
                No ambiguous or subjective terms flagged.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {unclearItems.map((item, idx) => {
                  const isSelected = selectedItemId === item.id;
                  return (
                    <RevealSection key={item.id} staggerIndex={idx} distance="sm">
                      <button
                        ref={isSelected ? selectedCardRef : undefined}
                      type="button"
                      onClick={() => {
                        if (item.quoteMatch.verified) onSelectItem(item.id);
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7A66A] ${
                        item.quoteMatch.verified ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        isSelected
                          ? 'border-[#C7A66A] bg-[#FBF4E4] ring-2 ring-[#C7A66A]/25 dark:border-[#C7A66A] dark:bg-[#262015]'
                          : 'border-[#E2DFD4] bg-[#F6F5EF]/60 hover:border-[#E6CFA0] hover:bg-[#FBF4E4]/65 dark:border-[#28332C] dark:bg-[#141A16] dark:hover:border-[#5D4926]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-[#E6CFA0] bg-[#FBF4E4] px-2 py-0.5 text-[11px] font-medium text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]">
                            {item.dimension}
                          </span>
                          {item.evidenceSource === 'client_reply' && (
                            <span className="rounded-md border border-[#D6D2C7] bg-[#EFECE4] px-1.5 py-0.5 text-[10px] font-medium text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]">
                              Client Reply
                            </span>
                          )}
                          {item.requiresHumanReview && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#676A61] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C]">
                              <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                              Review
                            </span>
                          )}
                        </div>
                        {item.quoteMatch.verified ? (
                          <span className="text-[11px] font-medium text-[#8A5A16] dark:text-[#E5C27D]">
                            {item.evidenceSource === 'client_reply'
                              ? 'Reply quote verified'
                              : 'Trace quote'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8A3B31] dark:text-[#F0BDB6]">
                            <AlertCircle className="h-3 w-3" aria-hidden="true" />
                            Unmatched quote (blocked)
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-sm font-semibold text-[#252923] dark:text-[#F3F2EC]">
                        {item.statement}
                      </p>

                      {item.sourceQuote && (
                        <div className="mt-1.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
                          Quote:{' '}
                          <span className="break-words font-mono text-[11.5px] text-[#252923] dark:text-[#E5E3DB]">
                            &ldquo;{item.sourceQuote}&rdquo;
                          </span>
                        </div>
                      )}

                      {item.downgradeReason && (
                        <p className="mt-2 rounded-lg border border-[#E6CFA0] bg-[#FBF4E4] px-2.5 py-1.5 font-mono text-[11px] text-[#784C10] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#F0D49B]">
                          Verifier rule: {item.downgradeReason}
                        </p>
                      )}

                      {!item.downgradeReason && (
                        <p className="mt-1 text-xs leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
                          {item.evidenceExplanation}
                        </p>
                      )}
                      </button>
                    </RevealSection>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Missing — Warm Neutral Stone */}
        {showMissing && (
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#585850] dark:text-[#C8C5BC]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Missing Baseline Decisions ({missingItems.length})</span>
            </h3>
            {missingItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E2DFD4] p-3.5 text-xs text-[#676A61] dark:border-[#28332C] dark:text-[#A2A69C]">
                All baseline decisions were confirmed in the message.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {missingItems.map((missing, idx) => {
                  const isSelected = selectedItemId === missing.id;
                  return (
                    <RevealSection key={missing.id} staggerIndex={idx} distance="sm" className="h-full">
                      <button
                        ref={isSelected ? selectedCardRef : undefined}
                        type="button"
                        onClick={() => onSelectItem(missing.id)}
                        className={`h-full w-full rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${
                        isSelected
                          ? 'border-[#203A30] bg-[#EFECE4] ring-2 ring-[#203A30]/15 dark:border-[#C7A66A] dark:bg-[#212320]'
                          : 'border-[#E2DFD4] bg-[#F6F5EF]/80 hover:border-[#C8C4B6] hover:bg-[#EFECE4] dark:border-[#28332C] dark:bg-[#141A16] dark:hover:border-[#3A3D36]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                          {missing.dimension}
                        </span>
                        <span className="rounded border border-[#D6D2C7] bg-[#EFECE4] px-1.5 py-0.5 text-[10px] font-medium text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]">
                          {missing.impactArea}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
                        {missing.reason}
                      </p>
                      {missing.isProjectSpecific && (
                        <span className="mt-2 inline-block rounded border border-[#C7A66A]/55 bg-[#FBF4E4]/75 px-1.5 py-0.5 text-[10px] font-medium text-[#8A5A16] dark:border-[#C7A66A]/40 dark:bg-[#262015] dark:text-[#C7A66A]">
                          Project-type check
                        </span>
                      )}
                      </button>
                    </RevealSection>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
