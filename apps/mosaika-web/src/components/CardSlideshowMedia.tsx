import { useEffect, useState } from 'react';
import type { SlideshowTransition } from '../cardBlocks.js';

export interface CardSlideshowMediaProps {
  images: readonly string[];
  transition?: SlideshowTransition;
  intervalSec?: number;
  hasScrim?: boolean;
  showDots?: boolean;
  mediaFit?: 'cover' | 'contain';
  focalX?: number;
  focalY?: number;
  /** Optional Beat-synced slide index when Bento Morph choreography is playing */
  forcedIndex?: number | null;
}

/**
 * Sprint 2: Seamless Multi-Image Card Slideshow renderer.
 * Supports Crossfade dissolve, Ken Burns slow zoom + dissolve, and Horizontal Slide track.
 */
export function CardSlideshowMedia({
  images,
  transition = 'crossfade',
  intervalSec = 3.2,
  hasScrim = true,
  showDots = true,
  mediaFit = 'cover',
  focalX = 50,
  focalY = 50,
  forcedIndex = null,
}: CardSlideshowMediaProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const count = images.length;
  const resolvedIdx = forcedIndex !== null && forcedIndex !== undefined ? forcedIndex : activeIdx;
  const safeIdx = count > 0 ? ((resolvedIdx % count) + count) % count : 0;

  useEffect(() => {
    if (count <= 1 || forcedIndex !== null) {
      if (count <= 1) setActiveIdx(0);
      return;
    }
    const ms = Math.max(1200, Math.round(intervalSec * 1000));
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % count);
    }, ms);
    return () => window.clearInterval(timer);
  }, [count, intervalSec, forcedIndex]);

  if (count === 0) return null;

  return (
    <div
      data-testid="card-slideshow-media"
      data-slide-count={count}
      data-transition={transition}
      className="relative w-full h-full overflow-hidden select-none"
    >
      {transition === 'slide' ? (
        <div
          className="flex w-full h-full"
          style={{
            transform: `translate3d(-${safeIdx * 100}%, 0, 0)`,
            transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {images.map((src, i) => (
            <div key={i} className="w-full h-full shrink-0 overflow-hidden">
              <img
                src={src}
                alt={`Slide ${i + 1}`}
                draggable={false}
                className="w-full h-full block"
                style={{
                  objectFit: mediaFit,
                  objectPosition: `${focalX}% ${focalY}%`,
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        images.map((src, i) => {
          const isActive = i === safeIdx;
          return (
            <img
              key={`${i}-${transition === 'kenburns' && isActive ? safeIdx : 's'}`}
              src={src}
              alt={`Slide ${i + 1}`}
              draggable={false}
              className="absolute inset-0 w-full h-full block"
              style={{
                objectFit: mediaFit,
                objectPosition: `${focalX}% ${focalY}%`,
                opacity: isActive ? 1 : 0,
                transition: 'opacity 850ms cubic-bezier(0.22, 1, 0.36, 1)',
                animation:
                  transition === 'kenburns' && isActive
                    ? `mosaika-kenburns-zoom ${Math.max(3, intervalSec + 1.2).toFixed(1)}s ease-out forwards`
                    : undefined,
              }}
            />
          );
        })
      )}

      {hasScrim && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.22) 55%, rgba(0,0,0,0.70) 100%)',
          }}
        />
      )}

      {showDots && count > 1 && (
        <div
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 px-2 py-1 rounded-full"
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.44)',
            backdropFilter: 'blur(8px)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Show slide ${i + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                setActiveIdx(i);
              }}
              className="rounded-full transition-all cursor-pointer"
              style={{
                width: i === safeIdx ? 14 : 6,
                height: 6,
                backgroundColor: i === safeIdx ? '#FFFFFF' : 'rgba(255,255,255,0.45)',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
