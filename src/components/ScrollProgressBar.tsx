'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Understated scroll-progress hairline anchored along the sticky header edge.
 * Uses passive scroll + ResizeObserver updates via requestAnimationFrame and GPU transform
 * so scrolling never triggers layout thrashing or React re-renders per frame.
 */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [isScrollable, setIsScrollable] = useState(false);

  useEffect(() => {
    let frameId = 0;

    const updateProgress = () => {
      frameId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
      const canScroll = maxScroll > 40;

      setIsScrollable((prev) => (prev === canScroll ? prev : canScroll));

      if (barRef.current) {
        const ratio = canScroll ? Math.min(Math.max(window.scrollY / maxScroll, 0), 1) : 0;
        barRef.current.style.transform = `scaleX(${ratio})`;
      }
    };

    const scheduleUpdate = () => {
      if (frameId === 0) {
        frameId = requestAnimationFrame(updateProgress);
      }
    };

    scheduleUpdate();

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(document.documentElement);
    }

    return () => {
      if (frameId !== 0) cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden transition-opacity duration-200 ${
        isScrollable ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#203A30] via-[#47745B] to-[#C7A66A] dark:from-[#47745B] dark:via-[#8FB09C] dark:to-[#C7A66A]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}
