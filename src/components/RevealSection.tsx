'use client';

import { useEffect, useRef, useState } from 'react';

interface RevealSectionProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  staggerIndex?: number;
  distance?: 'sm' | 'md';
}

/**
 * Lightweight fail-safe IntersectionObserver reveal wrapper.
 * - Starts visible on SSR / without IntersectionObserver / when reduced-motion is enabled.
 * - Animates opacity/transform once upon entering viewport without retaining CSS transforms afterward
 *   so nested sticky elements and accessibility never degrade.
 */
export function RevealSection({
  children,
  className = '',
  delayMs = 0,
  staggerIndex,
  distance = 'md',
}: RevealSectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [revealState, setRevealState] = useState<'ready' | 'hidden' | 'shown'>('ready');
  const [settled, setSettled] = useState(false);

  const effectiveDelay =
    delayMs > 0
      ? delayMs
      : staggerIndex !== undefined
        ? Math.min(Math.max(staggerIndex, 0), 4) * 45
        : 0;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setRevealState('shown');
      setSettled(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      setRevealState('shown');
      setSettled(true);
      return;
    }

    setRevealState('hidden');

    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const markShown = () => {
      setRevealState('shown');
      settleTimer = setTimeout(() => setSettled(true), effectiveDelay + 360);
    };

    const failSafeTimer = setTimeout(() => {
      markShown();
    }, 900);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            markShown();
            clearTimeout(failSafeTimer);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.04, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);

    return () => {
      clearTimeout(failSafeTimer);
      if (settleTimer) clearTimeout(settleTimer);
      observer.disconnect();
    };
  }, [effectiveDelay]);

  const offsetClass = distance === 'sm' ? 'translate-y-2.5' : 'translate-y-3.5';

  const transitionClass =
    revealState === 'hidden'
      ? `opacity-0 ${offsetClass}`
      : revealState === 'shown' && !settled
        ? 'opacity-100 translate-y-0 transition-[opacity,transform] duration-[320ms] ease-[cubic-bezier(0.16,1,0.3,1)]'
        : 'opacity-100';

  return (
    <div
      ref={containerRef}
      style={
        revealState === 'shown' && !settled && effectiveDelay > 0
          ? { transitionDelay: `${effectiveDelay}ms` }
          : undefined
      }
      className={`${transitionClass} ${className}`}
    >
      {children}
    </div>
  );
}
