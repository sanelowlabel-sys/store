import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Truck } from 'lucide-react';
import { GALLERY_COPY, GALLERY_ITEMS, type GalleryItem } from '../data/gallery-data';
import { getGalleryAssetUrl } from '../data/gallery-assets';

export interface HeroBannerProps {
  onScrollToCatalog: () => void;
  onOpenTrackOrder: () => void;
  items?: GalleryItem[];
}

const AUTOPLAY_INTERVAL_MS = 9000;
const TRANSITION_DURATION_MS = 260;
const SWIPE_THRESHOLD_PX = 48;
const TOUCH_MOVE_SUPPRESS_PX = 12;

function readPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readIsDocumentHidden(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return Boolean(document.hidden || document.visibilityState === 'hidden');
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  onScrollToCatalog,
  onOpenTrackOrder,
  items = GALLERY_ITEMS,
}) => {
  const slides = items;
  const slideCount = slides.length;

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(
    readPrefersReducedMotion
  );
  const [isExplicitlyPaused, setIsExplicitlyPaused] = useState<boolean>(
    readPrefersReducedMotion
  );
  const [isFocusedWithin, setIsFocusedWithin] = useState<boolean>(false);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(readIsDocumentHidden);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null);
  const [autoplayResetCount, setAutoplayResetCount] = useState<number>(0);

  const autoplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const isPointerInputRef = useRef<boolean>(false);
  const suppressNextStageClickRef = useRef<boolean>(false);

  const safeIndex = slideCount > 0 ? ((activeIndex % slideCount) + slideCount) % slideCount : 0;
  const activeItem = slideCount > 0 ? slides[safeIndex] : null;
  const activeImageSrc = activeItem ? getGalleryAssetUrl(activeItem) : '';
  const outgoingItem =
    outgoingIndex !== null && slideCount > 0 && outgoingIndex !== safeIndex
      ? slides[((outgoingIndex % slideCount) + slideCount) % slideCount]
      : null;

  useEffect(() => {
    setActiveIndex((prev) => {
      if (slideCount <= 0) return 0;
      return ((prev % slideCount) + slideCount) % slideCount;
    });
    setOutgoingIndex(null);
  }, [slideCount]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const applyReducedMotionState = (matches: boolean, shouldPauseOnReduce: boolean) => {
      setPrefersReducedMotion(matches);
      if (matches) {
        if (transitionTimerRef.current) {
          clearTimeout(transitionTimerRef.current);
          transitionTimerRef.current = null;
        }
        setOutgoingIndex(null);
        if (shouldPauseOnReduce) {
          setIsExplicitlyPaused(true);
        }
      }
    };

    applyReducedMotionState(mediaQuery.matches, false);

    const handleChange = (event: MediaQueryListEvent) => {
      applyReducedMotionState(event.matches, event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => {
        mediaQuery.removeEventListener('change', handleChange);
      };
    }

    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange);
      return () => {
        mediaQuery.removeListener(handleChange);
      };
    }

    return undefined;
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const handleVisibilityChange = () => {
      setIsTabHidden(readIsDocumentHidden());
    };

    setIsTabHidden(readIsDocumentHidden());
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (autoplayTimerRef.current !== null) {
        clearTimeout(autoplayTimerRef.current);
        autoplayTimerRef.current = null;
      }
      if (transitionTimerRef.current !== null) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
    };
  }, []);

  const stepSlide = useCallback(
    (delta: number, isManual = true) => {
      if (slideCount <= 1) return;

      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }

      const nextIndex = (safeIndex + delta + slideCount) % slideCount;
      if (nextIndex === safeIndex) return;

      if (prefersReducedMotion) {
        setOutgoingIndex(null);
        setActiveIndex(nextIndex);
      } else {
        setOutgoingIndex(safeIndex);
        setActiveIndex(nextIndex);
        transitionTimerRef.current = setTimeout(() => {
          setOutgoingIndex(null);
          transitionTimerRef.current = null;
        }, TRANSITION_DURATION_MS);
      }

      if (isManual) {
        setAutoplayResetCount((count) => count + 1);
      }
    },
    [prefersReducedMotion, safeIndex, slideCount]
  );

  const canAutoplay =
    slideCount > 1 &&
    !isExplicitlyPaused &&
    !isFocusedWithin &&
    !isTabHidden;

  useEffect(() => {
    if (autoplayTimerRef.current !== null) {
      clearTimeout(autoplayTimerRef.current);
      autoplayTimerRef.current = null;
    }

    if (!canAutoplay) {
      return undefined;
    }

    autoplayTimerRef.current = setTimeout(() => {
      autoplayTimerRef.current = null;
      stepSlide(1, false);
    }, AUTOPLAY_INTERVAL_MS);

    return () => {
      if (autoplayTimerRef.current !== null) {
        clearTimeout(autoplayTimerRef.current);
        autoplayTimerRef.current = null;
      }
    };
  }, [canAutoplay, safeIndex, autoplayResetCount, stepSlide]);

  const handlePrev = useCallback(() => {
    if (isPointerInputRef.current) {
      setIsFocusedWithin(false);
    }
    stepSlide(-1, true);
  }, [stepSlide]);

  const handleNext = useCallback(() => {
    if (isPointerInputRef.current) {
      setIsFocusedWithin(false);
    }
    stepSlide(1, true);
  }, [stepSlide]);

  const handleStageToggleClick = useCallback(() => {
    if (suppressNextStageClickRef.current) {
      suppressNextStageClickRef.current = false;
      return;
    }
    if (isPointerInputRef.current) {
      setIsFocusedWithin(false);
    }
    setIsExplicitlyPaused((prev) => !prev);
  }, []);

  const handleSlideshowKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (
        e.defaultPrevented ||
        e.nativeEvent?.isComposing ||
        e.keyCode === 229 ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    },
    [handleNext, handlePrev]
  );

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (!e.touches || e.touches.length !== 1) {
      touchStartRef.current = null;
      suppressNextStageClickRef.current = true;
      return;
    }
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    suppressNextStageClickRef.current = false;
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    if (!start || !e.touches || e.touches.length !== 1) {
      suppressNextStageClickRef.current = true;
      return;
    }
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - start.x);
    const dy = Math.abs(touch.clientY - start.y);
    if (dx >= TOUCH_MOVE_SUPPRESS_PX || dy >= TOUCH_MOVE_SUPPRESS_PX) {
      suppressNextStageClickRef.current = true;
    }
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || !e.changedTouches || e.changedTouches.length === 0) {
        isPointerInputRef.current = false;
        return;
      }
      const end = e.changedTouches[0];
      const dx = end.clientX - start.x;
      const dy = end.clientY - start.y;
      const movedBeyondTap =
        Math.abs(dx) >= TOUCH_MOVE_SUPPRESS_PX || Math.abs(dy) >= TOUCH_MOVE_SUPPRESS_PX;
      if (movedBeyondTap) {
        suppressNextStageClickRef.current = true;
        isPointerInputRef.current = false;
      }
      if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy) * 1.25) {
        return;
      }
      if (dx < 0) {
        stepSlide(1, true);
      } else {
        stepSlide(-1, true);
      }
    },
    [stepSlide]
  );

  const handleTouchCancel = useCallback(() => {
    touchStartRef.current = null;
    isPointerInputRef.current = false;
    suppressNextStageClickRef.current = false;
  }, []);

  const handleSectionFocus = useCallback(() => {
    if (isPointerInputRef.current) {
      setIsFocusedWithin(false);
      return;
    }
    setIsFocusedWithin(true);
  }, []);

  const handleSectionBlur = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (!nextTarget || !e.currentTarget.contains(nextTarget)) {
      isPointerInputRef.current = false;
      setIsFocusedWithin(false);
    }
  }, []);

  return (
    <section
      id="hero-look-slideshow"
      role="region"
      aria-roledescription="carousel"
      aria-label="Sanelow featured styling slideshow"
      onKeyDownCapture={(e) => {
        isPointerInputRef.current = false;
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
          if (
            (activeEl && e.currentTarget.contains(activeEl)) ||
            e.currentTarget.contains(e.target as Node)
          ) {
            setIsFocusedWithin(true);
          }
        }
      }}
      onKeyDown={handleSlideshowKeyDown}
      onPointerDownCapture={(e) => {
        isPointerInputRef.current = true;
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
          suppressNextStageClickRef.current = false;
        }
      }}
      onPointerCancel={() => {
        isPointerInputRef.current = false;
      }}
      onMouseDownCapture={() => {
        isPointerInputRef.current = true;
      }}
      onTouchStartCapture={() => {
        isPointerInputRef.current = true;
      }}
      onClick={() => {
        isPointerInputRef.current = false;
      }}
      onFocus={handleSectionFocus}
      onBlur={handleSectionBlur}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className="relative isolate z-0 w-full overflow-x-clip bg-[#0f172a] touch-pan-y"
    >
      <div className="relative w-full md:h-[560px] lg:h-[620px] xl:h-[650px] flex flex-col md:block">
        {/* Seamless Full-Stage Portrait Composition (wide stage on desktop for gradual reveal before model; full-width upper stage on mobile) */}
        <div className="relative w-full h-[420px] sm:h-[480px] md:h-full md:absolute md:inset-y-0 md:right-0 md:w-[68%] lg:w-[66%] bg-[#0f172a] overflow-hidden flex items-center justify-center md:justify-end md:pr-[5%] lg:pr-[7%] xl:pr-[8%]">
          {/* Ambient studio extension matching each slide's neutral surroundings so no hard edge seams or pale strips appear */}
          {activeItem && (
            <img
              key={`${activeItem.id}-backdrop`}
              src={activeImageSrc}
              alt=""
              aria-hidden="true"
              tabIndex={-1}
              width={activeItem.width}
              height={activeItem.height}
              decoding="async"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center scale-110 blur-3xl opacity-100 select-none"
            />
          )}

          {outgoingItem && !prefersReducedMotion && (
            <div
              aria-hidden="true"
              inert
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center md:justify-end md:pr-[5%] lg:pr-[7%] xl:pr-[8%] opacity-0 transition-opacity duration-300 motion-reduce:transition-none"
            >
              <div className="relative h-full w-auto max-w-full flex items-center justify-center md:justify-end [mask-image:linear-gradient(90deg,transparent_0%,black_6%,black_94%,transparent_100%)] [-webkit-mask-image:linear-gradient(90deg,transparent_0%,black_6%,black_94%,transparent_100%)]">
                <img
                  src={getGalleryAssetUrl(outgoingItem)}
                  alt=""
                  width={outgoingItem.width}
                  height={outgoingItem.height}
                  tabIndex={-1}
                  className="h-full w-auto max-w-full object-contain block select-none"
                />
              </div>
            </div>
          )}

          {activeItem && (
            <div className="relative z-[11] h-full w-auto max-w-full flex items-center justify-center md:justify-end [mask-image:linear-gradient(90deg,transparent_0%,black_6%,black_94%,transparent_100%)] [-webkit-mask-image:linear-gradient(90deg,transparent_0%,black_6%,black_94%,transparent_100%)]">
              <img
                key={activeItem.id}
                id="hero-slide-active-image"
                src={activeImageSrc}
                alt={activeItem.altText}
                width={activeItem.width}
                height={activeItem.height}
                loading="eager"
                fetchPriority={safeIndex === 0 ? 'high' : 'auto'}
                decoding="async"
                className={
                  prefersReducedMotion
                    ? 'h-full w-auto max-w-full object-contain block select-none'
                    : 'h-full w-auto max-w-full object-contain block select-none transition-opacity duration-300 motion-reduce:transition-none'
                }
              />
            </div>
          )}

          {/* Semantic click/tap-to-toggle control covering the model image stage (no visible button chrome or icon) */}
          {slideCount > 1 && (
            <button
              id="hero-slide-stage-toggle-btn"
              type="button"
              onClick={handleStageToggleClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  suppressNextStageClickRef.current = false;
                }
              }}
              aria-label={isExplicitlyPaused ? 'Play slideshow' : 'Pause slideshow'}
              aria-pressed={isExplicitlyPaused}
              className="absolute inset-0 z-[15] w-full h-full bg-transparent border-0 p-0 appearance-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
            />
          )}

          {/* Mobile-only bottom-edge transition into lower navy copy band */}
          <div
            aria-hidden="true"
            className="pointer-events-none md:hidden absolute inset-x-0 bottom-0 h-16 z-20 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/55 to-transparent"
          />
        </div>

        {/* Desktop Multi-Stop Gradient Scrim Across Hero (starts fade ~36%, reveals studio surroundings gradually, transparent by ~75%) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:block md:absolute md:inset-0 md:z-20 md:bg-[linear-gradient(90deg,#0f172a_0%,#0f172a_36%,rgba(15,23,42,0.88)_47%,rgba(15,23,42,0.52)_58%,rgba(15,23,42,0.16)_68%,rgba(15,23,42,0)_75%)]"
        />

        {/* Overlay Copy & CTAs (inside hero: integrated below model on mobile, left gradient overlay on desktop) */}
        <div className="relative z-30 bg-[#0f172a] md:bg-transparent md:absolute md:inset-0 md:flex md:items-center md:pointer-events-none">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 pb-7 sm:py-8 md:py-10">
            <div className="md:max-w-md lg:max-w-xl md:pointer-events-auto space-y-4 sm:space-y-5">
              {/* Headline & Supporting Copy */}
              <div className="space-y-3">
                <h1 className="text-3xl sm:text-5xl lg:text-[3.25rem] font-heading font-extrabold tracking-tight text-white leading-[1.08] text-balance">
                  Music-inspired style.
                  <br />
                  <span className="text-red-400">Sanelow accessories.</span>
                </h1>
                <p className="text-sm sm:text-base text-slate-200 max-w-lg leading-relaxed">
                  Explore graphic tops, layers, and accessories from Sanelow. View each product’s available sizes, colours, and details to find your next favourite.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  id="hero-shop-catalog-btn"
                  type="button"
                  onClick={onScrollToCatalog}
                  className="min-h-[44px] px-6 py-3 rounded-xl bg-[#DC2626] hover:bg-[#b91c1c] text-white text-xs font-semibold tracking-wider uppercase transition-colors inline-flex items-center gap-2 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172a] motion-reduce:transition-none"
                >
                  <span>Explore the collection</span>
                  <ArrowRight
                    className="w-4 h-4 group-hover:translate-x-0.5 transition-transform motion-reduce:transform-none motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </button>

                <button
                  id="hero-track-order-btn"
                  type="button"
                  onClick={onOpenTrackOrder}
                  className="min-h-[44px] px-5 py-3 rounded-xl border border-slate-500/75 hover:border-white bg-[#0f172a]/80 hover:bg-slate-800 text-white text-xs font-mono font-semibold tracking-wider uppercase transition-colors inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172a] motion-reduce:transition-none"
                >
                  <Truck className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                  <span>Track An Order</span>
                </button>
              </div>

              {/* Supporting Labels */}
              <div className="pt-3 border-t border-slate-700/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-slate-300">
                <span>Browse the collection</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Delivery options at checkout</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>View product details</span>
              </div>

              {/* Understated Qualification */}
              <p className="text-[11px] sm:text-xs text-slate-400 font-sans leading-relaxed">
                {GALLERY_COPY.discreetNote}
              </p>
            </div>
          </div>
        </div>

        {/* Manual Previous / Next Controls */}
        {slideCount > 1 && (
          <div className="pointer-events-none absolute top-[205px] sm:top-[230px] -translate-y-1/2 inset-x-0 md:top-auto md:bottom-5 md:right-6 md:left-auto md:translate-y-0 z-40 flex items-center justify-between md:justify-end gap-2 px-2 sm:px-4 md:px-0">
            <button
              id="hero-slide-prev-btn"
              type="button"
              onClick={handlePrev}
              aria-label="Previous look"
              className="pointer-events-auto min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#0f172a]/75 hover:bg-[#0f172a] text-white border border-white/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172a] motion-reduce:transition-none"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              id="hero-slide-next-btn"
              type="button"
              onClick={handleNext}
              aria-label="Next look"
              className="pointer-events-auto min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#0f172a]/75 hover:bg-[#0f172a] text-white border border-white/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172a] motion-reduce:transition-none"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
