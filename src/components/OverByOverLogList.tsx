import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { formatScore, OverSummary } from '../utils/scoringEngine';

interface OverByOverLogListProps {
  overSummaries: OverSummary[];
  visibleOversLimit: number;
  initialVisibleOvers?: number;
  oversPageStep?: number;
  onChangeVisibleLimit: (nextLimit: number) => void;
  maxWickets?: number;
}

function formatBattersList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function OverByOverLogList({
  overSummaries,
  visibleOversLimit,
  initialVisibleOvers = 12,
  oversPageStep = 20,
  onChangeVisibleLimit,
  maxWickets = 10,
}: OverByOverLogListProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const isLoadingRef = useRef(false);
  const loadTimerRef = useRef<number | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [scrollShadows, setScrollShadows] = useState<{ top: boolean; bottom: boolean }>({
    top: false,
    bottom: false,
  });

  const updateScrollShadows = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const canScroll = el.scrollHeight > el.clientHeight + 4;
    const nextTop = canScroll && el.scrollTop > 6;
    const nextBottom = canScroll && el.scrollHeight - el.scrollTop - el.clientHeight > 6;
    setScrollShadows((prev) =>
      prev.top === nextTop && prev.bottom === nextBottom
        ? prev
        : { top: nextTop, bottom: nextBottom }
    );
  }, []);

  const visibleOvers = overSummaries.slice(0, visibleOversLimit);
  const hasMoreOvers = overSummaries.length > visibleOversLimit;
  const nextLimit =
    visibleOversLimit < oversPageStep
      ? Math.max(initialVisibleOvers + oversPageStep, oversPageStep)
      : visibleOversLimit + oversPageStep;

  const triggerLoadMore = useCallback(() => {
    if (!hasMoreOvers || isLoadingRef.current) return;
    isLoadingRef.current = true;
    setIsLoadingMore(true);

    if (loadTimerRef.current !== null) {
      window.clearTimeout(loadTimerRef.current);
    }

    loadTimerRef.current = window.setTimeout(() => {
      loadTimerRef.current = null;
      isLoadingRef.current = false;
      setIsLoadingMore(false);
      onChangeVisibleLimit(nextLimit);
    }, 280);
  }, [hasMoreOvers, nextLimit, onChangeVisibleLimit]);

  useEffect(() => {
    return () => {
      if (loadTimerRef.current !== null) {
        window.clearTimeout(loadTimerRef.current);
        loadTimerRef.current = null;
      }
      isLoadingRef.current = false;
    };
  }, []);

  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = loadMoreSentinelRef.current;
    if (!root || !sentinel || !hasMoreOvers) return;

    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        if (root.scrollHeight <= root.clientHeight + 4) return;
        triggerLoadMore();
      },
      {
        root,
        rootMargin: '48px 0px',
        threshold: 0.05,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreOvers, visibleOvers.length, triggerLoadMore]);

  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;
    updateScrollShadows(root);

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updateScrollShadows(root));
    ro.observe(root);
    return () => ro.disconnect();
  }, [visibleOvers.length, isLoadingMore, updateScrollShadows]);

  const handleScroll = useCallback(() => {
    const root = scrollContainerRef.current;
    if (!root) return;
    updateScrollShadows(root);
    if (!hasMoreOvers || isLoadingRef.current) return;
    if (root.scrollHeight <= root.clientHeight + 4) return;
    const distanceFromBottom = root.scrollHeight - root.scrollTop - root.clientHeight;
    if (distanceFromBottom <= 56) {
      triggerLoadMore();
    }
  }, [hasMoreOvers, triggerLoadMore, updateScrollShadows]);

  if (overSummaries.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Deliveries will appear here as each over is bowled.
      </p>
    );
  }

  return (
    <div className="relative -mx-4 sm:-mx-5 overflow-hidden">
      {scrollShadows.top && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 -top-2 h-2 z-10 shadow-[0_10px_28px_4px_rgba(10,29,61,0.34),0_3px_12px_2px_rgba(10,29,61,0.22)] dark:shadow-[0_14px_32px_5px_rgba(0,0,0,0.88),0_4px_14px_2px_rgba(0,0,0,0.75)]"
        />
      )}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="px-4 sm:px-5 max-h-[420px] sm:max-h-[460px] overflow-y-auto thin-scrollbar divide-y divide-slate-100 dark:divide-slate-700/60 py-1.5"
      >
      {visibleOvers.map((ov) => (
        <div
          key={ov.overNumber}
          className="py-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 sm:gap-x-4 gap-y-2 items-center"
        >
          {/* Row 1, Col 1: Over Heading */}
          <div className="font-display text-xs sm:text-sm font-bold text-[#0A1D3D] dark:text-white leading-tight whitespace-nowrap">
            Over {ov.overNumber + 1}
          </div>

          {/* Row 1, Col 2: Bowler to Batsman 1 (and Batsman 2) */}
          <p className="min-w-0 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-snug break-words">
            <span className="font-semibold text-slate-900 dark:text-white">
              {ov.bowlerNames.join(' and ')}
            </span>
            {ov.batterNames.length > 0 && (
              <>
                <span className="text-slate-500 dark:text-slate-400"> to </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatBattersList(ov.batterNames)}
                </span>
              </>
            )}
          </p>

          {/* Row 2, Col 1: Team Score below Over n */}
          <div className="font-mono text-xs sm:text-[13px] font-bold text-blue-700 dark:text-sky-300 tabular-nums whitespace-nowrap">
            {formatScore(ov.teamRuns, ov.teamWickets, '/', maxWickets)}
          </div>

          {/* Row 2, Col 2: Ball-by-Ball Chips + Over Runs on Right */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {ov.balls.map((ball) => (
                <span
                  key={ball.id}
                  className={`inline-flex items-center justify-center min-w-[26px] sm:min-w-[28px] h-6 sm:h-7 px-1.5 rounded-md font-mono text-[11px] sm:text-xs font-medium tabular-nums ${
                    ball.isWicket && ball.dismissalType === 'retired_hurt'
                      ? 'bg-amber-600 text-white'
                      : ball.isWicket
                        ? 'bg-red-700 text-white'
                        : ball.batsmanRuns === 4 || ball.batsmanRuns === 6
                          ? 'bg-blue-600 dark:bg-blue-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {ball.label}
                </span>
              ))}
            </div>

            <span className="shrink-0 font-mono text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
              {ov.runs} {ov.runs === 1 ? 'run' : 'runs'}
              {ov.wickets > 0 ? ` | ${ov.wickets} wkt` : ''}
            </span>
          </div>
        </div>
      ))}

      {(hasMoreOvers || isLoadingMore) && (
        <div
          ref={loadMoreSentinelRef}
          aria-live="polite"
          className="py-4 flex items-center justify-center"
        >
          <Loader2
            aria-label="Loading older overs"
            className={`w-5 h-5 animate-spin ${
              isLoadingMore
                ? 'text-blue-600 dark:text-sky-400'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          />
        </div>
      )}
      </div>
      {scrollShadows.bottom && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 -bottom-2 h-2 z-10 shadow-[0_-12px_32px_4px_rgba(10,29,61,0.42),0_-4px_14px_2px_rgba(10,29,61,0.28)] dark:shadow-[0_-16px_38px_6px_rgba(0,0,0,0.92),0_-4px_16px_2px_rgba(0,0,0,0.82)]"
        />
      )}
    </div>
  );
}
