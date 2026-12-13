'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { releaseAudio, unlockAudio } from '@/lib/audio-unlock';
import type { Sfx, WrapSound } from '@/lib/sound';

const PREF = 'poidh-wrapped:sound';

/** Optional soundtrack: off by default, remembered per browser, toggled with the button or the M key. */
function useSound() {
  const [on, setOn] = useState(false);
  const onRef = useRef(false);
  const engine = useRef<Promise<WrapSound> | null>(null);

  // The synth's code loads on first use only, but the AudioContext is created/resumed synchronously inside the tap
  // (unlockAudio): phones refuse sound that starts after an await.
  const getEngine = useCallback((ctx: AudioContext) => (engine.current ??= import('@/lib/sound').then(({ WrapSound }) => new WrapSound(ctx))), []);
  const start = useCallback(() => {
    const ctx = unlockAudio();
    if (!ctx) return;
    getEngine(ctx).then((e) => onRef.current && e.start());
  }, [getEngine]);
  const stop = useCallback(() => {
    engine.current?.then((e) => e.stop());
    releaseAudio();
  }, []);

  const toggle = useCallback(() => {
    const next = !onRef.current;
    onRef.current = next;
    setOn(next);
    try {
      localStorage.setItem(PREF, next ? 'on' : 'off');
    } catch {}
    if (next) start();
    else stop();
  }, [start, stop]);

  // Browsers only allow audio after a tap or key press, so a saved "on" starts with the first interaction.
  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(PREF) === 'on';
    } catch {}
    if (!saved) return;
    onRef.current = true;
    // localStorage is only readable after hydration, so the saved preference has to be applied here
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(true);
    // touchend/click/keydown count as a user gesture on every browser (pointerdown does not on iOS)
    const events = ['touchend', 'click', 'keydown'] as const;
    const first = () => {
      if (onRef.current) start();
      events.forEach((ev) => window.removeEventListener(ev, first, true));
    };
    events.forEach((ev) => window.addEventListener(ev, first, true));
    return () => events.forEach((ev) => window.removeEventListener(ev, first, true));
  }, [start]);

  useEffect(() => {
    const onVis = () => engine.current?.then((e) => e.setHidden(document.hidden));
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      engine.current?.then((e) => e.stop());
      releaseAudio();
    };
  }, []);

  const sfx = useCallback((kind: Sfx) => engine.current?.then((e) => e.sfx(kind)), []);
  return useMemo(() => ({ on, toggle, sfx }), [on, toggle, sfx]);
}

/** Instagram-style story: tap right/left (or swipe, or ←/→) to move between slides. */
export function Story({ slides, labels }: { slides: React.ReactNode[]; labels: string[] }) {
  const [i, setI] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides.length;
  const go = useCallback((d: number) => setI((x) => Math.min(n - 1, Math.max(0, x + d))), [n]);
  const sound = useSound();
  const prev = useRef(0);

  useEffect(() => {
    if (i === prev.current) return;
    const label = labels[i];
    sound.sfx(label === 'archetype' && i > prev.current ? 'reveal' : label === 'share' ? 'share' : i > prev.current ? 'next' : 'back');
    prev.current = i;
  }, [i, labels, sound]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        go(1);
      }
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'm' || e.key === 'M') sound.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, sound]);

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
        <button type="button" onClick={() => go(-1)} disabled={i === 0} className="rounded-full px-3 py-2 disabled:opacity-30">
          ← back
        </button>
        <span className="flex items-center gap-2">
          <span>
            {i + 1} / {n}
          </span>
          <button
            type="button"
            onClick={sound.toggle}
            aria-pressed={sound.on}
            title="soundtrack on/off (m)"
            className={`rounded-full border-2 border-white px-3 py-1.5 font-bold ${sound.on ? 'bg-white text-poidh-blue-deep' : 'bg-white/10'}`}
          >
            {sound.on ? '♪ sound on' : '♪ sound off'}
          </button>
        </span>
        <button type="button" onClick={() => go(1)} disabled={i === n - 1} className="rounded-full px-3 py-2 disabled:opacity-30">
          next →
        </button>
      </div>
    </div>
  );
}
