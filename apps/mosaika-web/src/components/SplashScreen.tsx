import { useEffect, useState } from 'react';

const SPLASH_KEY = 'mosaika_splash_seen_v1';

export interface SplashScreenProps {
  isDarkTheme: boolean;
}

/**
 * Spatial Canvas Phase A: Crisp ~1.15s Swiss Bento morph intro animation.
 * Plays once per browser session, respects reduced-motion, and dismisses instantly on click/key.
 */
export function SplashScreen({ isDarkTheme }: SplashScreenProps) {
  const [phase, setPhase] = useState<'enter' | 'exit' | 'done'>(() => {
    try {
      if (typeof window === 'undefined') return 'done';
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'done';
      if (window.sessionStorage.getItem(SPLASH_KEY) === '1') return 'done';
      return 'enter';
    } catch {
      return 'done';
    }
  });

  useEffect(() => {
    if (phase === 'done') return;

    const markSeen = () => {
      try {
        window.sessionStorage.setItem(SPLASH_KEY, '1');
      } catch {
        // Ignore sessionStorage restrictions
      }
    };

    const dismiss = () => {
      markSeen();
      setPhase('done');
    };

    const exitTimer = window.setTimeout(() => {
      markSeen();
      setPhase('exit');
    }, 980);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, 1360);

    window.addEventListener('keydown', dismiss, { once: true });
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', dismiss);
    };
  }, [phase]);

  if (phase === 'done') return null;

  const bg = isDarkTheme ? '#090A0D' : '#F6F7FA';
  const ink = isDarkTheme ? '#F4F4F5' : '#18181B';
  const muted = isDarkTheme ? '#9CA3AF' : '#64748B';

  return (
    <div
      data-testid="mosaika-splash-screen"
      onClick={() => {
        try {
          window.sessionStorage.setItem(SPLASH_KEY, '1');
        } catch {
          // ignore
        }
        setPhase('done');
      }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center select-none cursor-pointer transition-all duration-300"
      style={{
        backgroundColor: bg,
        color: ink,
        opacity: phase === 'exit' ? 0 : 1,
        transform: phase === 'exit' ? 'scale(1.03)' : 'scale(1)',
        pointerEvents: phase === 'exit' ? 'none' : 'auto',
      }}
    >
      <style>{`
        @keyframes splash-tile-tl {
          0% { opacity: 0; transform: translate(-26px, -22px) scale(0.84); }
          55% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 1; transform: translate(0, 0) scale(1); }
        }
        @keyframes splash-tile-tr {
          0% { opacity: 0; transform: translate(26px, -22px) scale(0.84); }
          62% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 1; transform: translate(0, 0) scale(1); }
        }
        @keyframes splash-tile-bl {
          0% { opacity: 0; transform: translate(-22px, 26px) scale(0.84); }
          68% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 1; transform: translate(0, 0) scale(1); }
        }
        @keyframes splash-tile-br {
          0% { opacity: 0; transform: translate(24px, 24px) scale(0.84); }
          74% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 1; transform: translate(0, 0) scale(1); }
        }
        @keyframes splash-wordmark {
          0% { opacity: 0; transform: translateY(10px); }
          40% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* 4 Swiss Bento Tiles Snapping Together */}
      <div className="w-[76px] h-[76px] grid grid-cols-12 grid-rows-12 gap-1.5 mb-5">
        <div
          className="col-span-7 row-span-7 rounded-[10px]"
          style={{
            backgroundColor: ink,
            animation: 'splash-tile-tl 0.65s cubic-bezier(0.22, 1, 0.36, 1) both',
          }}
        />
        <div
          className="col-span-5 row-span-7 rounded-[10px]"
          style={{
            backgroundColor: '#2563EB',
            animation: 'splash-tile-tr 0.68s cubic-bezier(0.22, 1, 0.36, 1) 0.04s both',
          }}
        />
        <div
          className="col-span-4 row-span-5 rounded-[10px]"
          style={{
            backgroundColor: isDarkTheme ? 'rgba(255,255,255,0.22)' : 'rgba(24,24,27,0.16)',
            animation: 'splash-tile-bl 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both',
          }}
        />
        <div
          className="col-span-8 row-span-5 rounded-[10px]"
          style={{
            backgroundColor: ink,
            opacity: 0.86,
            animation: 'splash-tile-br 0.72s cubic-bezier(0.22, 1, 0.36, 1) 0.12s both',
          }}
        />
      </div>

      <div
        className="text-center"
        style={{ animation: 'splash-wordmark 0.72s cubic-bezier(0.22, 1, 0.36, 1) both' }}
      >
        <div className="text-[22px] font-semibold tracking-tight">Mosaika</div>
        <div className="text-[12px] mt-1 tracking-wide" style={{ color: muted }}>
          Spatial Bento Studio
        </div>
      </div>
    </div>
  );
}
