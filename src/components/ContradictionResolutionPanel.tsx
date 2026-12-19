'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  GitBranch,
  Link2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type {
  ContradictionCategory,
  ContradictionGroup,
  ContradictionResolutionStatus,
  DependencySuggestion,
} from '@/types/audit';
import { RevealSection } from './RevealSection';

interface ContradictionResolutionPanelProps {
  contradictionGroups: ContradictionGroup[];
  dependencySuggestions: DependencySuggestion[];
  onResolve: (
    groupId: string,
    status: ContradictionResolutionStatus,
    customNote?: string
  ) => void;
  onSelectItem: (itemId: string) => void;
}

const CATEGORY_LABELS: Record<ContradictionCategory, string> = {
  technical_architecture: 'Technical Architecture',
  scope_pages: 'Scope & Pages',
  timeline_feasibility: 'Timeline Feasibility',
  budget_scope: 'Budget vs Scope',
  feature_policy: 'Feature & Access Policy',
  cms_platform: 'CMS & Platform',
};

const RESOLUTION_BADGE: Record<
  ContradictionResolutionStatus,
  { label: string; className: string }
> = {
  unresolved: {
    label: 'Unresolved Conflict',
    className:
      'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]',
  },
  accepted_side_a: {
    label: 'Resolved · Kept Side A',
    className:
      'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]',
  },
  accepted_side_b: {
    label: 'Resolved · Kept Side B',
    className:
      'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]',
  },
  custom_clarified: {
    label: 'Clarification Recorded (Unconfirmed)',
    className:
      'border-[#D6D2C7] bg-[#EFECE4] text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]',
  },
};

export function ContradictionResolutionPanel({
  contradictionGroups,
  dependencySuggestions,
  onResolve,
  onSelectItem,
}: ContradictionResolutionPanelProps) {
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({});
  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>({});
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [showDependencies, setShowDependencies] = useState(true);

  if (contradictionGroups.length === 0 && dependencySuggestions.length === 0) {
    return null;
  }

  function isEvidenceOpen(group: ContradictionGroup): boolean {
    if (group.id in expandedEvidenceIds) {
      return expandedEvidenceIds[group.id];
    }
    return group.resolutionStatus === 'unresolved';
  }

  function toggleEvidence(groupId: string, currentValue: boolean) {
    setExpandedEvidenceIds((prev) => ({
      ...prev,
      [groupId]: !currentValue,
    }));
  }

  function handleSaveCustom(group: ContradictionGroup) {
    const draft = (customDrafts[group.id] ?? group.resolutionNote ?? '').trim();
    if (!draft) return;
    onResolve(group.id, 'custom_clarified', draft);
    setEditingCustomId(null);
  }

  const unresolvedCount = contradictionGroups.filter(
    (g) => g.resolutionStatus === 'unresolved'
  ).length;

  return (
    <section
      id="section-conflicts"
      aria-label="Contradiction reasoning and advisory dependencies"
      className="scroll-mt-24 lg:scroll-mt-36 flex flex-col gap-5"
    >
      {contradictionGroups.length > 0 && (
        <div
          data-tour="tour-conflicts"
          className="rounded-2xl border border-[#E6CFA0] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.06)] sm:p-6 dark:border-[#5D4926] dark:bg-[#171E1A]"
        >
          <div className="flex flex-col gap-2 border-b border-[#E2DFD4] pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-[#28332C]">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#B87D22] dark:text-[#E5C27D]" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A5A16] dark:text-[#E5C27D]">
                  Conflict &amp; Feasibility Reasoning
                </span>
              </div>
              <h2 className="mt-0.5 font-display text-lg font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
                Structured Contradiction Resolution ({contradictionGroups.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
                Original client wording and verified quotes remain permanently preserved even after you resolve a conflict.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span
                className={`rounded-full border px-2.5 py-0.5 font-semibold transition-colors duration-200 ${
                  unresolvedCount > 0
                    ? 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                    : 'border-[#B6C8BA] bg-[#E6E9DD] text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
                }`}
              >
                {unresolvedCount > 0
                  ? `${unresolvedCount} unresolved`
                  : 'All conflicts addressed'}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-4">
            {contradictionGroups.map((group, groupIdx) => {
              const badge = RESOLUTION_BADGE[group.resolutionStatus];
              const evidenceOpen = isEvidenceOpen(group);
              const isCustomEditing = editingCustomId === group.id;
              const sideBHasQuotes = group.sideB.quotes.length > 0;

              return (
                <RevealSection key={group.id} staggerIndex={groupIdx} distance="sm">
                  <article
                    className={`rounded-xl border p-4 transition-all duration-200 ${
                    group.resolutionStatus === 'unresolved'
                      ? 'border-[#E6CFA0] bg-[#FBF4E4]/55 dark:border-[#5D4926] dark:bg-[#1F1B13]'
                      : 'border-[#D8E1D6] bg-[#F6F5EF]/75 dark:border-[#2E3F35] dark:bg-[#141C17]'
                  }`}
                >
                  {/* Group header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-[#E2DFD4] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#203A30] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#DCE6DB]">
                        {CATEGORY_LABELS[group.category]}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          group.severity === 'blocking'
                            ? 'border-[#D9A79E] bg-[#FDF1EE] text-[#8A3B31] dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]'
                            : 'border-[#E6CFA0] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                        }`}
                      >
                        {group.isFeasibilityWarning
                          ? group.severity === 'blocking'
                            ? 'Blocking Feasibility Conflict'
                            : 'Feasibility Warning'
                          : 'Direct Contradiction'}
                      </span>
                      {group.requiresHumanReview && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#E2DFD4] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#676A61] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C]">
                          <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                          Human Review
                        </span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-200 ${badge.className}`}
                    >
                      {group.resolutionStatus === 'accepted_side_a' ||
                      group.resolutionStatus === 'accepted_side_b' ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      {badge.label}
                    </span>
                  </div>

                  <h3 className="mt-2.5 font-display text-sm font-bold text-[#252923] dark:text-[#F3F2EC]">
                    {group.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#585850] dark:text-[#C8C5BC]">
                    {group.explanation}
                  </p>

                  {group.resolutionStatus === 'custom_clarified' && group.resolutionNote && (
                    <div className="mt-2.5 rounded-lg border border-[#D6D2C7] bg-white px-3 py-2 text-xs text-[#252923] dark:border-[#353732] dark:bg-[#171E1A] dark:text-[#E5E3DB]">
                      <span className="font-semibold">Recorded clarification (unconfirmed): </span>
                      <span>{group.resolutionNote}</span>
                    </div>
                  )}

                  {/* Toggle evidence */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleEvidence(group.id, evidenceOpen)}
                      aria-expanded={evidenceOpen}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#203A30] transition-colors hover:text-[#47745B] cursor-pointer dark:text-[#9FC1AC] dark:hover:text-[#DCE6DB]"
                    >
                      {evidenceOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {evidenceOpen
                          ? 'Hide preserved source evidence'
                          : 'Inspect preserved source evidence'}
                      </span>
                    </button>

                    {group.allVerifiedQuotes.length > 0 && (
                      <span className="text-[11px] text-[#676A61] dark:text-[#A2A69C]">
                        {group.allVerifiedQuotes.length} verified quote(s) retained
                      </span>
                    )}
                  </div>

                  {/* Collapsible Evidence Comparison */}
                  <div
                    data-open={evidenceOpen ? 'true' : 'false'}
                    aria-hidden={!evidenceOpen}
                    className={`br-accordion-grid ${evidenceOpen ? 'mt-3' : ''}`}
                  >
                    <div className="br-accordion-inner">
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {/* Side A */}
                        <div
                          className={`rounded-lg border p-3 transition-colors duration-200 ${
                            group.resolutionStatus === 'accepted_side_a'
                              ? 'border-[#47745B] bg-[#E6E9DD]/65 dark:border-[#8FB09C] dark:bg-[#1F2D25]'
                              : group.resolutionStatus === 'accepted_side_b'
                                ? 'border-[#E2DFD4] bg-white/70 opacity-75 dark:border-[#28332C] dark:bg-[#121814]'
                                : 'border-[#E2DFD4] bg-white dark:border-[#28332C] dark:bg-[#121814]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#47745B] dark:text-[#9FC1AC]">
                              Side A · {group.sideA.label}
                            </span>
                            {group.resolutionStatus === 'accepted_side_a' && (
                              <span className="text-[10px] font-semibold text-[#203A30] dark:text-[#DCE6DB]">
                                Selected
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {group.sideA.quotes.map((q) => {
                              const linkedId = group.sideA.relatedItemIds[0];
                              return (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => {
                                    if (linkedId) onSelectItem(linkedId);
                                  }}
                                  className={`br-interactive-btn inline-flex max-w-full items-center gap-1 rounded border border-[#E2DFD4] bg-[#F6F5EF] px-2 py-1 text-left font-mono text-[11px] break-words text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#E5E3DB] ${
                                    linkedId
                                      ? 'cursor-pointer hover:border-[#47745B]'
                                      : 'cursor-default'
                                  }`}
                                >
                                  <Link2 className="h-3 w-3 shrink-0 text-[#47745B]" aria-hidden="true" />
                                  <span>&ldquo;{q}&rdquo;</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Side B */}
                        <div
                          className={`rounded-lg border p-3 transition-colors duration-200 ${
                            group.resolutionStatus === 'accepted_side_b'
                              ? 'border-[#47745B] bg-[#E6E9DD]/65 dark:border-[#8FB09C] dark:bg-[#1F2D25]'
                              : group.resolutionStatus === 'accepted_side_a'
                                ? 'border-[#E2DFD4] bg-white/70 opacity-75 dark:border-[#28332C] dark:bg-[#121814]'
                                : 'border-[#E2DFD4] bg-white dark:border-[#28332C] dark:bg-[#121814]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#8A5A16] dark:text-[#E5C27D]">
                              Side B · {group.sideB.label}
                            </span>
                            {group.resolutionStatus === 'accepted_side_b' && (
                              <span className="text-[10px] font-semibold text-[#203A30] dark:text-[#DCE6DB]">
                                Selected
                              </span>
                            )}
                          </div>
                          {sideBHasQuotes ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {group.sideB.quotes.map((q) => {
                                const linkedId = group.sideB.relatedItemIds[0];
                                return (
                                  <button
                                    key={q}
                                    type="button"
                                    onClick={() => {
                                      if (linkedId) onSelectItem(linkedId);
                                    }}
                                    className={`br-interactive-btn inline-flex max-w-full items-center gap-1 rounded border border-[#E2DFD4] bg-[#F6F5EF] px-2 py-1 text-left font-mono text-[11px] break-words text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#E5E3DB] ${
                                      linkedId
                                        ? 'cursor-pointer hover:border-[#47745B]'
                                        : 'cursor-default'
                                    }`}
                                  >
                                    <Link2 className="h-3 w-3 shrink-0 text-[#C7A66A]" aria-hidden="true" />
                                    <span>&ldquo;{q}&rdquo;</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="mt-2 text-[11px] italic text-[#676A61] dark:text-[#A2A69C]">
                              Counter-constraint was flagged for review without a second distinct quote. Use custom clarification if resolved with client.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Resolution controls */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#E2DFD4]/80 pt-3 dark:border-[#28332C]">
                    <button
                      type="button"
                      onClick={() => onResolve(group.id, 'accepted_side_a')}
                      className={`br-interactive-btn min-h-[34px] rounded-lg border px-2.5 py-1.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 cursor-pointer ${
                        group.resolutionStatus === 'accepted_side_a'
                          ? 'border-[#203A30] bg-[#203A30] text-white dark:border-[#47745B] dark:bg-[#47745B]'
                          : 'border-[#E2DFD4] bg-white text-[#252923] hover:border-[#47745B] hover:bg-[#E6E9DD]/50 dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC] dark:hover:bg-[#1F2D25]'
                      }`}
                    >
                      Keep Side A
                    </button>

                    {sideBHasQuotes && (
                      <button
                        type="button"
                        onClick={() => onResolve(group.id, 'accepted_side_b')}
                        className={`br-interactive-btn min-h-[34px] rounded-lg border px-2.5 py-1.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30]/70 cursor-pointer ${
                          group.resolutionStatus === 'accepted_side_b'
                            ? 'border-[#203A30] bg-[#203A30] text-white dark:border-[#47745B] dark:bg-[#47745B]'
                            : 'border-[#E2DFD4] bg-white text-[#252923] hover:border-[#47745B] hover:bg-[#E6E9DD]/50 dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC] dark:hover:bg-[#1F2D25]'
                        }`}
                      >
                        Keep Side B
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setEditingCustomId(isCustomEditing ? null : group.id)
                      }
                      className={`br-interactive-btn min-h-[34px] rounded-lg border px-2.5 py-1.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7A66A] cursor-pointer ${
                        group.resolutionStatus === 'custom_clarified' || isCustomEditing
                          ? 'border-[#C7A66A] bg-[#FBF4E4] text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]'
                          : 'border-[#E2DFD4] bg-white text-[#252923] hover:border-[#C7A66A] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]'
                      }`}
                    >
                      Custom Clarification
                    </button>

                    {group.resolutionStatus !== 'unresolved' && (
                      <button
                        type="button"
                        onClick={() => onResolve(group.id, 'unresolved')}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-[#676A61] transition-colors hover:bg-[#EFECE4] hover:text-[#252923] cursor-pointer dark:text-[#A2A69C] dark:hover:bg-[#212320] dark:hover:text-[#F3F2EC]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reset
                      </button>
                    )}
                  </div>

                  <div
                    data-open={isCustomEditing ? 'true' : 'false'}
                    aria-hidden={!isCustomEditing}
                    className={`br-accordion-grid ${isCustomEditing ? 'mt-3' : ''}`}
                  >
                    <div className="br-accordion-inner">
                      <div className="rounded-lg border border-[#E2DFD4] bg-white p-3 dark:border-[#28332C] dark:bg-[#121814]">
                        <label
                          htmlFor={`custom-note-${group.id}`}
                          className="block text-[11px] font-semibold text-[#252923] dark:text-[#F3F2EC]"
                        >
                          Record clarification note (remains Unconfirmed until client confirms in text)
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            id={`custom-note-${group.id}`}
                            type="text"
                            value={customDrafts[group.id] ?? group.resolutionNote ?? ''}
                            onChange={(e) =>
                              setCustomDrafts((prev) => ({
                                ...prev,
                                [group.id]: e.target.value,
                              }))
                            }
                            placeholder="e.g., Phase 1 static landing page; login deferred to Phase 2"
                            maxLength={500}
                            className="flex-1 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-3 py-1.5 text-xs text-[#252923] focus:border-[#203A30] focus:outline-none dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#F3F2EC]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveCustom(group)}
                            className="rounded-lg bg-[#203A30] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2C4F41] cursor-pointer dark:bg-[#47745B] dark:hover:bg-[#578C6E]"
                          >
                            Save Clarification
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  </article>
                </RevealSection>
              );
            })}
          </div>
        </div>
      )}

      {/* Advisory Dependency Suggestions */}
      {dependencySuggestions.length > 0 && (
        <div className="rounded-2xl border border-[#E2DFD4] bg-white p-5 shadow-[0_8px_24px_rgba(32,58,48,0.04)] sm:p-6 dark:border-[#28332C] dark:bg-[#171E1A]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD4] pb-3.5 dark:border-[#28332C]">
            <div>
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#47745B] dark:text-[#C7A66A]" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#47745B] dark:text-[#C7A66A]">
                  Dependency Reasoning · Advisory Only
                </span>
              </div>
              <h3 className="mt-0.5 font-display text-base font-bold text-[#252923] dark:text-[#F3F2EC]">
                Possible Implied Capabilities ({dependencySuggestions.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#676A61] dark:text-[#A2A69C]">
                Advisory suggestions only—never treated as Confirmed requirements until stated explicitly by the client.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowDependencies((prev) => !prev)}
              aria-expanded={showDependencies}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2DFD4] bg-[#F6F5EF] px-2.5 py-1 text-xs font-medium text-[#252923] transition-colors hover:bg-[#EFECE4] cursor-pointer dark:border-[#28332C] dark:bg-[#121814] dark:text-[#F3F2EC]"
            >
              {showDependencies ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Show
                </>
              )}
            </button>
          </div>

          <div
            data-open={showDependencies ? 'true' : 'false'}
            aria-hidden={!showDependencies}
            className={`br-accordion-grid ${showDependencies ? 'mt-4' : ''}`}
          >
            <div className="br-accordion-inner">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {dependencySuggestions.map((dep) => (
                  <div
                    key={dep.id}
                    className="rounded-xl border border-[#E2DFD4] bg-[#F6F5EF]/75 p-3.5 dark:border-[#28332C] dark:bg-[#141A16]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-[#47745B] dark:text-[#9FC1AC]">
                        {dep.category}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#E6CFA0] bg-[#FBF4E4] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]">
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        {dep.status} · Not Confirmed
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm font-semibold text-[#252923] dark:text-[#F3F2EC]">
                      {dep.impliedCapability}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#676A61] dark:text-[#A2A69C]">
                      {dep.rationale}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#585850] dark:text-[#C8C5BC]">
                      <span>Triggered by:</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (dep.triggerItemId) onSelectItem(dep.triggerItemId);
                        }}
                        className={`rounded border border-[#D6D2C7] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#252923] dark:border-[#353732] dark:bg-[#171E1A] dark:text-[#E5E3DB] ${
                          dep.triggerItemId ? 'cursor-pointer hover:border-[#47745B]' : 'cursor-default'
                        }`}
                      >
                        &ldquo;{dep.triggerQuote}&rdquo;
                      </button>
                    </div>

                    <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#E2DFD4] bg-white px-2.5 py-1.5 text-[11px] text-[#585850] dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#C8C5BC]">
                      <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0 text-[#C7A66A]" aria-hidden="true" />
                      <span>Ask client: {dep.clarificationQuestion}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
