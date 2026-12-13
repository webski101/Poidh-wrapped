'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Instagram-style story: tap right/left (or swipe, or ←/→) to move between slides. */
export function Story({ slides, labels }: { slides: React.ReactNode[]; labels: string[] }) {
  const [i, setI] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides.length;
  const go = useCallback((d: number) => setI((x) => Math.min(n - 1, Math.max(0, x + d))), [n]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        go(1);
      }
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const isInteractive = (t: EventTarget | null) => t instanceof Element && !!t.closest('a,button,input,[data-no-advance]');

  return (
    <div className="mx-auto flex h-dvh max-h-[900px] w-full max-w-[480px] flex-col px-3 pb-3 pt-3 sm:pt-6">
      <div className="mb-3 flex gap-1" role="tablist" aria-label="slides">
        {slides.map((_, k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === i}
            aria-label={`slide ${k + 1}: ${labels[k]}`}
            onClick={() => setI(k)}
            className="h-1.5 flex-1 rounded-full bg-white/35"
          >
            <span className={`block h-full rounded-full bg-white transition-all duration-300 ${k <= i ? 'w-full' : 'w-0'}`} />
          </button>
        ))}
      </div>
      <section
        aria-live="polite"
        aria-roledescription="slide"
        aria-label={`${i + 1} of ${n}: ${labels[i]}`}
        className="card relative flex-1 overflow-y-auto overflow-x-hidden p-0"
        onClick={(e) => {
          if (isInteractive(e.target)) return;
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
        }}
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          const t = touch.current;
          touch.current = null;
          if (!t) return;
          const dx = e.changedTouches[0].clientX - t.x;
          const dy = e.changedTouches[0].clientY - t.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            e.preventDefault();
            go(dx < 0 ? 1 : -1);
          }
        }}
      >
        <div key={i} className="slide-in flex min-h-full flex-col p-5 sm:p-6">
          {slides[i]}
        </div>
      </section>
      <div className="mt-3 flex items-center justify-between text-xs text-white/90">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} className="rounded-full px-3 py-2 disabled:opacity-30" aria-label="previous slide">
          ← back
        </button>
        <span>
          {i + 1} / {n}
        </span>
        <button type="button" onClick={() => go(1)} disabled={i === n - 1} className="rounded-full px-3 py-2 disabled:opacity-30" aria-label="next slide">
          next →
        </button>
      </div>
    </div>
  );
}
