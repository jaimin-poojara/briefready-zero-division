'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  HelpCircle,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

type PreviewStage = 'audit' | 'conflict' | 'brief';

const STAGES: Array<{ id: PreviewStage; label: string }> = [
  { id: 'audit', label: '1. Audit' },
  { id: 'conflict', label: '2. Conflict' },
  { id: 'brief', label: '3. Safe Brief' },
];

const DETERMINISTIC_SAMPLE_SCORE = 21;

/**
 * Deterministic, static product preview displayed in the hero section.
 * Clearly labelled as an illustrative sample and never performs or mimics a live AI call.
 */
export function HeroSamplePreview() {
  const [activeStage, setActiveStage] = useState<PreviewStage>('audit');
  const [isPaused, setIsPaused] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [displayedScore, setDisplayedScore] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      return;
    }

    if (prefersReduced) {
      const id = requestAnimationFrame(() => setDisplayedScore(DETERMINISTIC_SAMPLE_SCORE));
      return () => cancelAnimationFrame(id);
    }

    const startTime = performance.now();
    const durationMs = 520;
    let frameId = 0;

    const animate = (now: number) => {
      const t = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayedScore(Math.round(DETERMINISTIC_SAMPLE_SCORE * eased));
      if (t < 1) {
        frameId = requestAnimationFrame(animate);
      }
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    if (isPaused || isInteracting) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const interval = setInterval(() => {
      setActiveStage((prev) => {
        if (prev === 'audit') return 'conflict';
        if (prev === 'conflict') return 'brief';
        return 'audit';
      });
    }, 4500);

    return () => clearInterval(interval);
  }, [isPaused, isInteracting]);

  const handleSelectStage = (stage: PreviewStage) => {
    setActiveStage(stage);
  };

  return (
    <div
      onMouseEnter={() => setIsInteracting(true)}
      onMouseLeave={() => setIsInteracting(false)}
      onFocusCapture={() => setIsInteracting(true)}
      onBlurCapture={() => setIsInteracting(false)}
      aria-label="Deterministic sample audit preview"
      className="animate-editorial-enter rounded-2xl border border-[#D8E1D6]/80 bg-white text-[#252923] shadow-[0_22px_50px_rgba(12,26,20,0.28)] dark:border-[#2E3F35] dark:bg-[#161D19] dark:text-[#F3F2EC]"
    >
      {/* Top Preview Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD4] bg-[#F6F5EF]/90 px-4 py-2.5 rounded-t-2xl dark:border-[#28332C] dark:bg-[#121814]">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6CFA0] bg-[#FBF4E4] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#8A5A16] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#E5C27D]">
            <ShieldCheck className="h-3 w-3 text-[#8A5A16] dark:text-[#E5C27D]" aria-hidden="true" />
            Sample Preview · Static Example
          </span>
        </div>

        <div className="flex items-center gap-1">
          <div
            role="tablist"
            aria-label="Sample preview stages"
            className="inline-flex rounded-lg border border-[#E2DFD4] bg-white p-0.5 dark:border-[#28332C] dark:bg-[#171E1A]"
          >
            {STAGES.map((stage) => {
              const selected = activeStage === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectStage(stage.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${
                    selected
                      ? 'bg-[#203A30] text-white shadow-xs dark:bg-[#47745B]'
                      : 'text-[#676A61] hover:text-[#203A30] dark:text-[#A2A69C] dark:hover:text-[#F3F2EC]'
                  }`}
                >
                  {stage.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            aria-label={isPaused ? 'Resume preview cycle' : 'Pause preview cycle'}
            title={isPaused ? 'Resume preview cycle' : 'Pause preview cycle'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E2DFD4] bg-white text-[#676A61] transition-colors hover:bg-[#F6F5EF] hover:text-[#203A30] cursor-pointer dark:border-[#28332C] dark:bg-[#171E1A] dark:text-[#A2A69C]"
          >
            {isPaused ? (
              <Play className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Pause className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Deterministic Sample Client Message */}
      <div className="p-4 sm:p-5">
        <div className="rounded-xl border border-[#E2DFD4] bg-[#F6F5EF]/75 p-3 dark:border-[#28332C] dark:bg-[#121814]">
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#676A61] dark:text-[#A2A69C]">
            <span>Sample Client Request (Verbatim Highlights)</span>
            <span className="font-mono text-[10px] font-normal normal-case">Illustrative input</span>
          </div>
          <p className="mt-1.5 font-mono text-[12px] leading-relaxed text-[#252923] dark:text-[#E5E3DB]">
            &ldquo;Build a{' '}
            <mark
              className={`rounded px-1 py-0.5 transition-all duration-200 ${
                activeStage === 'conflict'
                  ? 'bg-[#FDF1EE] text-[#8A3B31] ring-1 ring-[#D9A79E] dark:bg-[#2A1714] dark:text-[#F0BDB6]'
                  : 'bg-[#E6E9DD] text-[#203A30] dark:bg-[#1F2D25] dark:text-[#DCE6DB]'
              }`}
            >
              static Next.js site with no backend
            </mark>
            ,{' '}
            <mark className="rounded bg-[#FBF4E4] px-1 py-0.5 text-[#8A5A16] dark:bg-[#262015] dark:text-[#E5C27D]">
              modern design quickly
            </mark>
            , plus{' '}
            <mark className="rounded bg-[#FDF1EE] px-1 py-0.5 text-[#8A3B31] ring-1 ring-[#D9A79E]/70 dark:bg-[#2A1714] dark:text-[#F0BDB6]">
              user login
            </mark>
            .&rdquo;
          </p>
        </div>

        {/* Animated Deterministic Readiness Strip */}
        <div className="mt-3.5 rounded-xl border border-[#E2DFD4] bg-white p-3 dark:border-[#28332C] dark:bg-[#131915]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#47745B] dark:text-[#9FC1AC]">
                Sample Readiness
              </span>
              <span className="font-display text-xl font-extrabold tabular-nums text-[#252923] dark:text-[#F3F2EC]">
                {displayedScore}%
              </span>
              <span className="rounded-full border border-[#D6D2C7] bg-[#EFECE4] px-2 py-0.5 text-[10px] font-semibold text-[#585850] dark:border-[#353732] dark:bg-[#212320] dark:text-[#C8C5BC]">
                Not Ready to Quote
              </span>
            </div>

            <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A79E] bg-[#FDF1EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#8A3B31] dark:border-[#5A2D26] dark:bg-[#2A1714] dark:text-[#F0BDB6]">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              1 Contradiction (-12% penalty)
            </span>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE0] dark:bg-[#242D28]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#A68142] to-[#C7A66A] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${Math.max(displayedScore, 4)}%` }}
            />
          </div>
        </div>

        {/* Fixed-Height Preview Stage Container (Zero Layout Shift Across States) */}
        <div className="mt-3.5 min-h-[212px] sm:min-h-[192px]">
          {activeStage === 'audit' && (
            <div
              key="stage-audit"
              className="animate-editorial-enter grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              <div className="rounded-xl border border-[#B6C8BA] bg-[#E6E9DD]/45 p-2.5 transition-colors hover:bg-[#E6E9DD]/70 dark:border-[#3A5344] dark:bg-[#1A261F]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#203A30] dark:text-[#9FC1AC]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#47745B]" aria-hidden="true" />
                  Confirmed Requirement
                </div>
                <p className="mt-1 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  Use Next.js for website build
                </p>
                <p className="mt-0.5 font-mono text-[10.5px] text-[#585850] dark:text-[#A2A69C]">
                  Quote: &ldquo;Next.js site&rdquo;
                </p>
              </div>

              <div className="rounded-xl border border-[#E6CFA0] bg-[#FBF4E4]/65 p-2.5 transition-colors hover:bg-[#FBF4E4] dark:border-[#5D4926] dark:bg-[#231D12]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#8A5A16] dark:text-[#E5C27D]">
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Unclear Wording
                </div>
                <p className="mt-1 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  Subjective style &amp; speed
                </p>
                <p className="mt-0.5 font-mono text-[10.5px] text-[#784C10] dark:text-[#E5C27D]">
                  Quote: &ldquo;modern design quickly&rdquo;
                </p>
              </div>

              <div className="rounded-xl border border-[#D6D2C7] bg-[#EFECE4]/70 p-2.5 transition-colors hover:bg-[#EFECE4] dark:border-[#353732] dark:bg-[#1E201D]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#585850] dark:text-[#C8C5BC]">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Missing Decisions
                </div>
                <p className="mt-1 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  Page count, launch date, hosting
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#676A61] dark:text-[#A2A69C]">
                  Marked strictly To be confirmed
                </p>
              </div>

              <div className="rounded-xl border border-[#D9A79E] bg-[#FDF1EE]/80 p-2.5 transition-colors hover:bg-[#FDF1EE] dark:border-[#5A2D26] dark:bg-[#271613]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#8A3B31] dark:text-[#F0BDB6]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Detected Contradiction
                </div>
                <p className="mt-1 text-xs font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  &ldquo;no backend&rdquo; vs &ldquo;user login&rdquo;
                </p>
                <p className="mt-0.5 text-[10.5px] text-[#8A3B31] dark:text-[#F0BDB6]">
                  Both held Unclear until resolved
                </p>
              </div>
            </div>
          )}

          {activeStage === 'conflict' && (
            <div
              key="stage-conflict"
              className="animate-editorial-enter flex flex-col gap-2.5 rounded-xl border border-[#D9A79E] bg-[#FDF1EE]/65 p-3.5 dark:border-[#5A2D26] dark:bg-[#241512]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8A3B31] dark:text-[#F0BDB6]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Technical Architecture Conflict
                </span>
                <span className="rounded border border-[#D9A79E] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#8A3B31] dark:border-[#5A2D26] dark:bg-[#171E1A] dark:text-[#F0BDB6]">
                  Human Resolution Required
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E2DFD4] bg-white p-2.5 text-[11px] dark:border-[#28332C] dark:bg-[#171E1A]">
                  <span className="font-semibold text-[#203A30] dark:text-[#9FC1AC]">Side A Quote:</span>
                  <p className="mt-0.5 font-mono text-[#252923] dark:text-[#E5E3DB]">
                    &ldquo;static Next.js site with no backend&rdquo;
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2DFD4] bg-white p-2.5 text-[11px] dark:border-[#28332C] dark:bg-[#171E1A]">
                  <span className="font-semibold text-[#8A3B31] dark:text-[#F0BDB6]">Side B Quote:</span>
                  <p className="mt-0.5 font-mono text-[#252923] dark:text-[#E5E3DB]">
                    &ldquo;user login&rdquo;
                  </p>
                </div>
              </div>
              <p className="text-[11px] leading-snug text-[#585850] dark:text-[#C8C5BC]">
                <strong className="font-semibold text-[#252923] dark:text-[#F3F2EC]">
                  Drafted Question:
                </strong>{' '}
                Should this remain static with no backend, or do we need authenticated accounts and session storage?
              </p>
            </div>
          )}

          {activeStage === 'brief' && (
            <div
              key="stage-brief"
              className="animate-editorial-enter flex flex-col gap-2 rounded-xl border border-[#E2DFD4] bg-[#F6F5EF]/80 p-3.5 dark:border-[#28332C] dark:bg-[#121814]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#203A30] dark:text-[#9FC1AC]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Evidence-Backed Project Brief Draft
                </span>
                <span className="text-[10.5px] font-medium text-[#676A61] dark:text-[#A2A69C]">
                  Absent fields remain unconfirmed
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-[#B6C8BA] bg-white p-2 text-[11px] dark:border-[#3A5344] dark:bg-[#171E1A]">
                  <span className="font-semibold text-[#203A30] dark:text-[#9FC1AC]">
                    Technical Stack · Confirmed
                  </span>
                  <p className="mt-0.5 text-[#252923] dark:text-[#E5E3DB]">Next.js website</p>
                </div>
                <div className="rounded-lg border border-[#E6CFA0] bg-[#FBF4E4]/50 p-2 text-[11px] dark:border-[#5D4926] dark:bg-[#231D12]">
                  <span className="font-semibold text-[#8A5A16] dark:text-[#E5C27D]">
                    Visual Direction · TBC
                  </span>
                  <p className="mt-0.5 text-[#585850] dark:text-[#C8C5BC]">
                    To be confirmed (&ldquo;modern design&rdquo;)
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6CFA0] bg-[#FBF4E4]/50 p-2 text-[11px] dark:border-[#5D4926] dark:bg-[#231D12]">
                  <span className="font-semibold text-[#8A5A16] dark:text-[#E5C27D]">
                    Architecture · Conflict Held
                  </span>
                  <p className="mt-0.5 text-[#585850] dark:text-[#C8C5BC]">
                    To be confirmed (static vs user login)
                  </p>
                </div>
                <div className="rounded-lg border border-[#E6CFA0] bg-[#FBF4E4]/50 p-2 text-[11px] dark:border-[#5D4926] dark:bg-[#231D12]">
                  <span className="font-semibold text-[#8A5A16] dark:text-[#E5C27D]">
                    Timeline &amp; Hosting · TBC
                  </span>
                  <p className="mt-0.5 text-[#585850] dark:text-[#C8C5BC]">
                    To be confirmed (no date or host stated)
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="mt-2.5 flex items-center justify-between border-t border-[#E2DFD4]/80 pt-2.5 text-[10.5px] text-[#676A61] dark:border-[#28332C] dark:text-[#8E9289]">
          <span>Deterministic UI sample — zero AI call triggered.</span>
          <span>Paste your own message below to run a live audit.</span>
        </p>
      </div>
    </div>
  );
}
