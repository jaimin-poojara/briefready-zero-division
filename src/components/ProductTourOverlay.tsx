'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Info,
  X,
} from 'lucide-react';
import {
  computeTooltipPlacement,
  resolveTourStepContent,
  TOUR_STEPS,
  type TourContextSnapshot,
  type ViewportRect,
} from '@/lib/tour/tour-steps';

interface ProductTourOverlayProps {
  isOpen: boolean;
  stepIndex: number;
  context: TourContextSnapshot;
  onChangeStep: (nextIndex: number) => void;
  onClose: () => void;
}

const SPOTLIGHT_PADDING = 8;

export function ProductTourOverlay({
  isOpen,
  stepIndex,
  context,
  onChangeStep,
  onClose,
}: ProductTourOverlayProps) {
  const [targetRect, setTargetRect] = useState<ViewportRect | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 800,
  });
  const [tooltipSize, setTooltipSize] = useState<{ width: number; height: number }>({
    width: 360,
    height: 260,
  });
  const [isStepTransitioning, setIsStepTransitioning] = useState(false);

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevStepRef = useRef<number>(stepIndex);

  const stepDef = TOUR_STEPS[Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex))];

  const measureTargetAndViewport = useCallback(() => {
    if (typeof window === 'undefined') return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport((prev) => (prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh }));

    const el = document.querySelector(stepDef.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }

    // Clamp left/width cleanly within viewport bounds so glow never introduces horizontal overflow
    const rawLeft = rect.left - SPOTLIGHT_PADDING;
    const clampedLeft = Math.max(6, rawLeft);
    const maxAllowedWidth = Math.max(40, vw - 12);
    const desiredWidth = Math.min(rect.width + SPOTLIGHT_PADDING * 2, maxAllowedWidth);

    setTargetRect({
      top: rect.top - SPOTLIGHT_PADDING,
      left: Math.min(clampedLeft, vw - desiredWidth - 6),
      width: desiredWidth,
      height: rect.height + SPOTLIGHT_PADDING * 2,
    });
  }, [stepDef.targetSelector]);

  // Smoothly scroll new target into view when tour opens or active step changes
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    if (prevStepRef.current !== stepIndex) {
      prevStepRef.current = stepIndex;
      const stepFrame = requestAnimationFrame(() => {
        setIsStepTransitioning(true);
      });
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = setTimeout(() => {
        setIsStepTransitioning(false);
        transitionTimerRef.current = null;
      }, 320);

      // Scroll new step target nicely below sticky header
      const el = document.querySelector(stepDef.targetSelector) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const targetScrollTop = Math.max(0, rect.top + window.scrollY - 92);
        window.scrollTo({
          top: targetScrollTop,
          behavior: prefersReduced ? 'auto' : 'smooth',
        });
      }

      return () => cancelAnimationFrame(stepFrame);
    }

    // Initial tour open scroll + soft focus
    const el = document.querySelector(stepDef.targetSelector) as HTMLElement | null;
    if (el) {
      const rect = el.getBoundingClientRect();
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const targetScrollTop = Math.max(0, rect.top + window.scrollY - 92);
      window.scrollTo({
        top: targetScrollTop,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }

    const focusTimer = setTimeout(() => {
      tooltipRef.current?.focus({ preventScroll: true });
    }, 80);

    return () => {
      clearTimeout(focusTimer);
    };
  }, [isOpen, stepIndex, stepDef.targetSelector]);

  // Live geometry synchronization during scroll, resize, or DOM layout shifts
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    let frameId = 0;
    const scheduleMeasure = () => {
      if (frameId === 0) {
        frameId = requestAnimationFrame(() => {
          frameId = 0;
          measureTargetAndViewport();
        });
      }
    };

    scheduleMeasure();

    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    const el = document.querySelector(stepDef.targetSelector) as HTMLElement | null;
    let targetObserver: ResizeObserver | undefined;
    let tooltipObserver: ResizeObserver | undefined;

    if (typeof ResizeObserver !== 'undefined') {
      if (el) {
        targetObserver = new ResizeObserver(scheduleMeasure);
        targetObserver.observe(el);
      }
      if (tooltipRef.current) {
        tooltipObserver = new ResizeObserver(() => {
          if (!tooltipRef.current) return;
          const tRect = tooltipRef.current.getBoundingClientRect();
          setTooltipSize({
            width: Math.round(tRect.width) || 360,
            height: Math.round(tRect.height) || 260,
          });
        });
        tooltipObserver.observe(tooltipRef.current);
      }
    }

    return () => {
      if (frameId !== 0) cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      targetObserver?.disconnect();
      tooltipObserver?.disconnect();
    };
  }, [isOpen, stepIndex, stepDef.targetSelector, measureTargetAndViewport]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  // Keyboard navigation: ArrowLeft, ArrowRight, Escape (without trapping Tab focus)
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'TEXTAREA' || activeTag === 'INPUT' || activeTag === 'SELECT') {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIndex < TOUR_STEPS.length - 1) {
          onChangeStep(stepIndex + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIndex > 0) {
          onChangeStep(stepIndex - 1);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, stepIndex, onChangeStep, onClose]);

  if (!isOpen) {
    return null;
  }

  const resolvedStep = resolveTourStepContent(stepIndex, context, targetRect !== null);
  const placement = computeTooltipPlacement(
    targetRect,
    viewport.width,
    viewport.height,
    360,
    tooltipSize.height
  );

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const progressPercent = ((stepIndex + 1) / TOUR_STEPS.length) * 100;

  return (
    <div aria-live="polite" className="contents">
      {/* Spotlight Cutout / Backdrop Layer (pointer-events-none preserves smooth page scroll) */}
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
        {targetRect ? (
          <div
            className={`br-tour-spotlight fixed rounded-2xl ${
              isStepTransitioning
                ? 'transition-[top,left,width,height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
                : ''
            }`}
            style={{
              top: `${Math.round(targetRect.top)}px`,
              left: `${Math.round(targetRect.left)}px`,
              width: `${Math.round(targetRect.width)}px`,
              height: `${Math.round(targetRect.height)}px`,
            }}
          />
        ) : (
          <div className="fixed inset-0 bg-[#0F1A14]/55 transition-opacity duration-250" />
        )}
      </div>

      {/* Interactive Tour Card / Floating Tooltip */}
      <div
        ref={tooltipRef}
        role="dialog"
        aria-modal="false"
        aria-label={`Product tour ${resolvedStep.stepNumber} of ${resolvedStep.totalSteps}: ${resolvedStep.title}`}
        tabIndex={-1}
        style={
          placement.mode === 'mobile_sheet'
            ? { width: `${placement.width}px` }
            : {
                top: `${placement.top ?? 96}px`,
                left: `${placement.left ?? 16}px`,
                width: `${placement.width}px`,
              }
        }
        className={`br-tour-tooltip-enter fixed z-[60] rounded-2xl border border-[#D8E1D6] bg-white p-4 text-[#252923] shadow-[0_24px_60px_rgba(12,26,20,0.32)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7A66A] dark:border-[#3A5344] dark:bg-[#171E1A] dark:text-[#F3F2EC] ${
          placement.mode === 'mobile_sheet'
            ? 'bottom-3 left-3 right-3 mx-auto max-w-[420px]'
            : 'transition-[top,left] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
        }`}
      >
        {/* Top Meta Bar */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B6C8BA] bg-[#E6E9DD]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]">
            <Compass className="h-3 w-3 text-[#47745B] dark:text-[#C7A66A]" aria-hidden="true" />
            <span>
              Step {resolvedStep.stepNumber} of {resolvedStep.totalSteps}
            </span>
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product tour"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#676A61] transition-colors hover:bg-[#F6F5EF] hover:text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] cursor-pointer dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Heading & Body */}
        <h3 className="mt-2.5 font-display text-base font-bold tracking-tight text-[#252923] dark:text-[#F3F2EC]">
          {resolvedStep.title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-[#585850] dark:text-[#C8C5BC]">
          {resolvedStep.description}
        </p>

        {resolvedStep.contextNote && (
          <div
            className={`mt-2.5 flex items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] leading-snug ${
              resolvedStep.targetAvailable
                ? 'border-[#E2DFD4] bg-[#F6F5EF]/80 text-[#585850] dark:border-[#28332C] dark:bg-[#121814] dark:text-[#C8C5BC]'
                : 'border-[#E6CFA0] bg-[#FBF4E4]/85 text-[#784C10] dark:border-[#5D4926] dark:bg-[#262015] dark:text-[#F0D49B]'
            }`}
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
            <span>{resolvedStep.contextNote}</span>
          </div>
        )}

        {resolvedStep.completionCallout && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#B6C8BA] bg-[#E6E9DD]/75 px-3 py-2 text-xs font-semibold text-[#203A30] dark:border-[#3A5344] dark:bg-[#1F2D25] dark:text-[#DCE6DB]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#47745B] dark:text-[#9FC1AC]" aria-hidden="true" />
            <span>{resolvedStep.completionCallout}</span>
          </div>
        )}

        {/* Progress Track & Step Dots */}
        <div className="mt-3.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE0] dark:bg-[#242D28]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#203A30] via-[#47745B] to-[#C7A66A] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between gap-1">
            {TOUR_STEPS.map((s, idx) => {
              const active = idx === stepIndex;
              const visited = idx < stepIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeStep(idx)}
                  aria-label={`Go to step ${s.stepNumber}: ${s.title}`}
                  aria-current={active ? 'step' : undefined}
                  className={`h-1.5 flex-1 rounded-full transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] ${
                    active
                      ? 'bg-[#203A30] dark:bg-[#C7A66A]'
                      : visited
                        ? 'bg-[#47745B]/60 dark:bg-[#47745B]'
                        : 'bg-[#E2DFD4] hover:bg-[#C8C4B6] dark:bg-[#28332C]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DFD4] pt-3 dark:border-[#28332C]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-medium text-[#676A61] transition-colors hover:bg-[#F6F5EF] hover:text-[#252923] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] cursor-pointer dark:text-[#A2A69C] dark:hover:bg-[#202A24] dark:hover:text-[#F3F2EC]"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!isFirst) onChangeStep(stepIndex - 1);
              }}
              disabled={isFirst}
              className="br-interactive-btn inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E2DFD4] bg-white px-2.5 py-1 text-xs font-medium text-[#252923] hover:bg-[#F6F5EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer dark:border-[#28332C] dark:bg-[#141A16] dark:text-[#F3F2EC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="btn-brand-gradient br-interactive-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(32,58,48,0.22)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#E8D2A4]" aria-hidden="true" />
                <span>Finish</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onChangeStep(stepIndex + 1)}
                className="btn-brand-gradient br-interactive-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(32,58,48,0.22)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203A30] cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
