import { useId, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { CricketMatch, InningsNumber } from '../types/cricket';
import {
  formatInningsScore,
  formatOvers,
  formatScore,
  getAllInningsList,
  getInningsMaxWickets,
  getInningsWormData,
  isTestMatch,
  WormPoint,
  WormWicket,
} from '../utils/scoringEngine';

interface WormGraphProps {
  match: CricketMatch;
}

const SVG_W = 540;
const SVG_H = 248;
const PAD_L = 42;
const PAD_R = 16;
const PAD_T = 18;
const PAD_B = 34;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const ZOOM_LEVELS = [1, 1.5, 2, 3, 4] as const;
const ZOOM_WIDTH_CLASSES: Record<number, string> = {
  0: 'w-full',
  1: 'w-[150%] max-w-none',
  2: 'w-[200%] max-w-none',
  3: 'w-[300%] max-w-none',
  4: 'w-[400%] max-w-none',
};

const SERIES_PALETTE = [
  {
    key: 'i1',
    stopColor: '#2563EB',
    stopOpacity: '0.10',
    strokeClass: 'stroke-blue-600 dark:stroke-sky-400',
    wicketStrokeClass: 'stroke-blue-600 dark:stroke-sky-300',
    dotFillClass: 'fill-blue-600 dark:fill-sky-400',
    swatchClass: 'bg-blue-600 dark:bg-sky-400',
    textClass: 'text-blue-700 dark:text-sky-300',
  },
  {
    key: 'i2',
    stopColor: '#EA580C',
    stopOpacity: '0.09',
    strokeClass: 'stroke-orange-600 dark:stroke-orange-400',
    wicketStrokeClass: 'stroke-orange-600 dark:stroke-orange-300',
    dotFillClass: 'fill-orange-600 dark:fill-orange-400',
    swatchClass: 'bg-orange-600 dark:bg-orange-400',
    textClass: 'text-orange-700 dark:text-orange-300',
  },
  {
    key: 'i3',
    stopColor: '#059669',
    stopOpacity: '0.08',
    strokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
    wicketStrokeClass: 'stroke-emerald-600 dark:stroke-emerald-300',
    dotFillClass: 'fill-emerald-600 dark:fill-emerald-400',
    swatchClass: 'bg-emerald-600 dark:bg-emerald-400',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'i4',
    stopColor: '#7C3AED',
    stopOpacity: '0.08',
    strokeClass: 'stroke-violet-600 dark:stroke-violet-400',
    wicketStrokeClass: 'stroke-violet-600 dark:stroke-violet-300',
    dotFillClass: 'fill-violet-600 dark:fill-violet-400',
    swatchClass: 'bg-violet-600 dark:bg-violet-400',
    textClass: 'text-violet-700 dark:text-violet-300',
  },
] as const;

function computeNiceAxis(maxValue: number): { maxY: number; ticks: number[] } {
  const safeMax = Math.max(12, maxValue);
  const rawStep = safeMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceStep = magnitude;
  if (normalized <= 1) niceStep = 1 * magnitude;
  else if (normalized <= 2) niceStep = 2 * magnitude;
  else if (normalized <= 2.5) niceStep = 2.5 * magnitude;
  else if (normalized <= 5) niceStep = 5 * magnitude;
  else niceStep = 10 * magnitude;

  const step = Math.max(5, Math.ceil(niceStep / 5) * 5);
  const maxY = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= maxY; v += step) {
    ticks.push(v);
  }
  return { maxY, ticks };
}

function getOverTicks(maxOvers: number, zoomFactor = 1): number[] {
  const effectiveOvers = maxOvers / zoomFactor;
  let step = 1;
  if (effectiveOvers > 120) step = 30;
  else if (effectiveOvers > 70) step = 20;
  else if (effectiveOvers > 35) step = 10;
  else if (effectiveOvers > 20) step = 5;
  else if (effectiveOvers > 10) step = 4;
  else if (effectiveOvers > 6) step = 2;

  const ticks: number[] = [0];
  for (let o = step; o < maxOvers; o += step) {
    ticks.push(o);
  }
  if (ticks[ticks.length - 1] !== maxOvers) {
    ticks.push(maxOvers);
  }
  return ticks;
}

function getPointAtOver(points: WormPoint[], targetOverFloat: number): WormPoint | null {
  if (points.length === 0) return null;
  const lastPoint = points[points.length - 1];
  if (targetOverFloat > lastPoint.overFloat + 0.0001) {
    return null;
  }
  let chosen = points[0];
  for (const pt of points) {
    if (pt.overFloat <= targetOverFloat + 0.0001) {
      chosen = pt;
    } else {
      break;
    }
  }
  return chosen;
}

function formatCompactDismissalText(raw: string): string {
  const trimmed = raw.trim().replace(/^bowled\s+(?=b\s+)/i, '');
  const runOutWithFielder = trimmed.match(/^run\s*out\s*\(([^)]+)\)$/i);
  if (runOutWithFielder) {
    return `runout ${runOutWithFielder[1].trim()}`;
  }
  if (/^run\s*out$/i.test(trimmed)) {
    return 'runout';
  }
  return trimmed;
}

interface HoveredWicketInfo {
  inningsNumber: InningsNumber;
  teamName: string;
  shortLabel: string;
  maxWickets: number;
  textClass: string;
  wicket: WormWicket;
}

export function WormGraph({ match }: WormGraphProps) {
  const chartId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [hoverOverFloat, setHoverOverFloat] = useState<number | null>(null);
  const [activeWickets, setActiveWickets] = useState<HoveredWicketInfo[]>([]);
  const [isPinned, setIsPinned] = useState(false);

  const zoomFactor = ZOOM_LEVELS[zoomIndex] ?? 1;
  const viewW = Math.round(SVG_W * zoomFactor);
  const plotW = viewW - PAD_L - PAD_R;

  const isTest = isTestMatch(match);
  const inningsList = getAllInningsList(match);

  const seriesList = useMemo(() => {
    return inningsList.map((entry, idx) => {
      const inn = entry.innings;
      const worm = getInningsWormData(inn);
      const maxWickets = getInningsMaxWickets(match, inn);
      const shortName =
        inn.battingTeam === match.teamAName
          ? match.teamAShort || inn.battingTeam
          : inn.battingTeam === match.teamBName
            ? match.teamBShort || inn.battingTeam
            : inn.battingTeam;
      const shortLabel =
        isTest || inningsList.length > 2 ? `${shortName} (${entry.number})` : shortName;
      return {
        number: entry.number,
        innings: inn,
        worm,
        maxWickets,
        shortLabel,
        palette: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      };
    });
  }, [match, isTest, inningsList.length]);

  const allWickets = useMemo<HoveredWicketInfo[]>(() => {
    const items: HoveredWicketInfo[] = [];
    for (const s of seriesList) {
      for (const w of s.worm.wickets) {
        items.push({
          inningsNumber: s.number,
          teamName: s.worm.teamName,
          shortLabel: s.shortLabel,
          maxWickets: s.maxWickets,
          textClass: s.palette.textClass,
          wicket: w,
        });
      }
    }
    return items;
  }, [seriesList]);

  const maxOvers = useMemo(() => {
    const largest = Math.max(0, ...seriesList.map((s) => Math.ceil(s.worm.totalLegalBalls / 6)));
    return isTest ? Math.max(10, largest) : Math.max(1, match.oversLimit, largest);
  }, [isTest, match.oversLimit, seriesList]);

  const peakRuns = Math.max(10, ...seriesList.map((s) => s.worm.totalRuns));
  const { maxY, ticks: yTicks } = useMemo(() => computeNiceAxis(peakRuns), [peakRuns]);
  const xTicks = useMemo(() => getOverTicks(maxOvers, zoomFactor), [maxOvers, zoomFactor]);

  const toX = (overFloat: number) => PAD_L + (overFloat / maxOvers) * plotW;
  const toY = (runs: number) => PAD_T + PLOT_H - (runs / maxY) * PLOT_H;

  const buildPolyline = (points: WormPoint[]) =>
    points.map((p) => `${toX(p.overFloat).toFixed(2)},${toY(p.runs).toFixed(2)}`).join(' ');

  const buildAreaPath = (points: WormPoint[]) => {
    if (points.length <= 1) return '';
    const linePart = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.overFloat).toFixed(2)} ${toY(p.runs).toFixed(2)}`)
      .join(' ');
    const firstX = toX(points[0].overFloat).toFixed(2);
    const lastX = toX(points[points.length - 1].overFloat).toFixed(2);
    const baseY = (PAD_T + PLOT_H).toFixed(2);
    return `${linePart} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const plottedSeries = useMemo(
    () =>
      seriesList.map((s) => ({
        ...s,
        line: buildPolyline(s.worm.points),
        area: buildAreaPath(s.worm.points),
      })),
    [seriesList, maxOvers, maxY, plotW]
  );

  const hasAnyBalls = seriesList.some((s) => s.innings.balls.length > 0);

  const selectWicket = (info: HoveredWicketInfo, pin = true) => {
    const matchesAtOver = allWickets.filter(
      (item) => Math.abs(item.wicket.overFloat - info.wicket.overFloat) < 0.001
    );
    setActiveWickets(matchesAtOver.length > 0 ? matchesAtOver : [info]);
    setHoverOverFloat(info.wicket.overFloat);
    if (pin) setIsPinned(true);
  };

  const handlePointerInteract = (
    clientX: number,
    options?: { pin?: boolean; forceUpdate?: boolean }
  ) => {
    if (!svgRef.current || !hasAnyBalls) return;
    if (isPinned && !options?.forceUpdate && !options?.pin) return;

    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((clientX - rect.left) / rect.width) * viewW;
    const clampedX = Math.max(PAD_L, Math.min(PAD_L + plotW, svgX));
    const overFloat = ((clampedX - PAD_L) / plotW) * maxOvers;
    const snappedOver = Math.round(overFloat * 6) / 6;

    // Trigger wicket pop-up whenever the vertical crosshair line touches a wicket's X position
    let closestOverMatch: number | null = null;
    let closestXDist = 6.5;

    for (const item of allWickets) {
      const xDist = Math.abs(toX(item.wicket.overFloat) - clampedX);
      const isExactBall = Math.abs(item.wicket.overFloat - snappedOver) < 0.001;
      if (isExactBall) {
        closestOverMatch = item.wicket.overFloat;
        closestXDist = 0;
        break;
      }
      if (xDist <= closestXDist) {
        closestXDist = xDist;
        closestOverMatch = item.wicket.overFloat;
      }
    }

    if (closestOverMatch !== null) {
      const touched = allWickets.filter(
        (item) => Math.abs(item.wicket.overFloat - closestOverMatch) < 0.001
      );
      setActiveWickets(touched);
      setHoverOverFloat(closestOverMatch);
      if (options?.pin) setIsPinned(true);
    } else {
      setActiveWickets([]);
      setHoverOverFloat(snappedOver);
      if (options?.pin) setIsPinned(false);
    }
  };

  const clearHover = () => {
    if (isPinned) return;
    setHoverOverFloat(null);
    setActiveWickets([]);
  };

  const dismissPopup = () => {
    setHoverOverFloat(null);
    setActiveWickets([]);
    setIsPinned(false);
  };

  const handleZoomOut = () => {
    setZoomIndex((prev) => Math.max(0, prev - 1));
  };

  const handleZoomIn = () => {
    setZoomIndex((prev) => Math.min(ZOOM_LEVELS.length - 1, prev + 1));
  };

  const inspectedPoints =
    hoverOverFloat !== null
      ? plottedSeries.map((s) => ({
          series: s,
          point: getPointAtOver(s.worm.points, hoverOverFloat),
        }))
      : [];

  const inspectedOverDisplay =
    hoverOverFloat !== null
      ? formatOvers(Math.min(maxOvers * 6, Math.round(hoverOverFloat * 6)))
      : null;

  // Compute floating wicket popup coordinates inside the zoomed chart wrapper
  const popupAnchor = useMemo(() => {
    if (activeWickets.length === 0) return null;
    const target = activeWickets[0];
    const svgX = toX(target.wicket.overFloat);
    const minY = Math.min(...activeWickets.map((item) => toY(item.wicket.runs)));
    const leftPct = (svgX / viewW) * 100;
    const topPct = (minY / SVG_H) * 100;

    // Flip horizontally near the left/right edges so popup never clips
    const alignClass =
      leftPct > 72
        ? '-translate-x-full'
        : leftPct < 24
          ? 'translate-x-0'
          : '-translate-x-1/2';
    const placeBelow = topPct < 30;

    return {
      leftPct,
      topPct,
      alignClass,
      placeBelow,
    };
  }, [activeWickets, viewW, plotW, maxOvers, maxY]);

  return (
    <section
      aria-label="Run Worm Comparison Chart"
      className="w-full bg-white dark:bg-[#0D2144] border-t md:border-t-0 border-b border-x-0 border-blue-200/80 dark:border-slate-800 rounded-none overflow-hidden shadow-sm md:shadow-none"
    >
      {/* Section Header */}
      <div className="px-4 sm:px-5 py-3 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2.5">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Worm Graph
          </h3>
          <span className="hidden sm:inline text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
            {isTest
              ? `Test · ${inningsList.length} Innings`
              : `${match.oversLimit} Ov · ${inningsList.length > 1 ? '2 Innings' : '1st Innings'}`}
          </span>
        </div>

        {/* Zoom Controls */}
        <div className="inline-flex items-center gap-1 shrink-0" role="group" aria-label="Zoom worm graph">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoomIndex === 0}
            aria-label="Zoom out"
            title="Zoom out"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-sky-400/70 dark:border-slate-700 bg-white/80 dark:bg-[#0D2144] text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoomIndex === ZOOM_LEVELS.length - 1}
            aria-label="Zoom in"
            title="Zoom in"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-sky-400/70 dark:border-slate-700 bg-white/80 dark:bg-[#0D2144] text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Team Legend & Interactive Scrub Readout */}
      <div className="px-4 sm:px-6 py-3 bg-slate-100 dark:bg-[#0A1735] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {seriesList.map((s) => (
            <div key={`legend-${s.number}`} className="inline-flex items-center gap-2">
              <span className={`inline-block w-4 h-[2px] rounded-full shrink-0 ${s.palette.swatchClass}`} />
              <span className="font-semibold text-slate-900 dark:text-white">
                {s.innings.battingTeam}
                {(isTest || inningsList.length > 2) && (
                  <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    ({s.number})
                  </span>
                )}
              </span>
              <span className={`font-mono font-semibold tabular-nums ${s.palette.textClass}`}>
                {formatInningsScore(match, s.innings)} ({formatOvers(s.innings.legalBalls)})
              </span>
            </div>
          ))}
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center justify-center w-3 h-3 rounded-full bg-red-600 ring-2 ring-white dark:ring-[#070E20] shrink-0" />
          <span>Wicket</span>
        </div>
      </div>

      {/* Live Inspection Readout Bar (fixed height to prevent layout shift) */}
      <div className="px-4 sm:px-6 pt-3 pb-1 min-h-[34px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        {inspectedOverDisplay !== null ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[11px] sm:text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              Over {inspectedOverDisplay}
            </span>
            {inspectedPoints.map(({ series, point }) =>
              point ? (
                <span key={`readout-${series.number}`} className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className={`font-semibold ${series.palette.textClass}`}>
                    {series.shortLabel} {formatScore(point.runs, point.wickets, '/', series.maxWickets)}
                  </span>
                </span>
              ) : null
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {hasAnyBalls
              ? 'Hover, drag, or tap any wicket to inspect details by over.'
              : 'Cumulative runs and wickets will plot here as deliveries are bowled.'}
          </p>
        )}
      </div>

      {/* Scrollable SVG Worm Chart */}
      <div className="px-2 sm:px-5 pb-4 pt-1">
        <div className="w-full overflow-x-auto overflow-y-visible">
          <div className={`relative ${ZOOM_WIDTH_CLASSES[zoomIndex] ?? 'w-full'}`}>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${viewW} ${SVG_H}`}
              className="w-full h-auto select-none touch-pan-x touch-pan-y cursor-crosshair overflow-visible"
              role="img"
              aria-label="Worm graph comparing cumulative runs against overs with wickets marked"
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse') {
                  handlePointerInteract(e.clientX, { forceUpdate: !isPinned });
                }
              }}
              onPointerDown={(e) => {
                handlePointerInteract(e.clientX, {
                  pin: e.pointerType !== 'mouse',
                  forceUpdate: true,
                });
              }}
              onClick={(e) => {
                handlePointerInteract(e.clientX, { pin: true, forceUpdate: true });
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') {
                  clearHover();
                }
              }}
            >
              <defs>
                {SERIES_PALETTE.map((p) => (
                  <linearGradient key={p.key} id={`${chartId}-${p.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={p.stopColor} stopOpacity={p.stopOpacity} />
                    <stop offset="100%" stopColor={p.stopColor} stopOpacity="0.0" />
                  </linearGradient>
                ))}
              </defs>

              {/* Horizontal Y-axis Gridlines & Labels */}
              {yTicks.map((tickVal) => {
                const y = toY(tickVal);
                const isBaseline = tickVal === 0;
                return (
                  <g key={`y-${tickVal}`}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={PAD_L + plotW}
                      y2={y}
                      className={
                        isBaseline
                          ? 'stroke-slate-300 dark:stroke-slate-700'
                          : 'stroke-slate-200/80 dark:stroke-slate-800'
                      }
                      strokeWidth={isBaseline ? 1.2 : 1}
                      strokeDasharray={isBaseline ? undefined : '3 3'}
                    />
                    <text
                      x={PAD_L - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px] tabular-nums"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {/* Vertical X-axis Gridlines & Over Labels */}
              {xTicks.map((overTick) => {
                const x = toX(overTick);
                return (
                  <g key={`x-${overTick}`}>
                    <line
                      x1={x}
                      y1={PAD_T}
                      x2={x}
                      y2={PAD_T + PLOT_H}
                      className="stroke-slate-200/70 dark:stroke-slate-800/80"
                      strokeWidth={1}
                    />
                    <text
                      x={x}
                      y={PAD_T + PLOT_H + 17}
                      textAnchor={overTick === 0 ? 'start' : overTick === maxOvers ? 'end' : 'middle'}
                      className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px] tabular-nums"
                    >
                      {overTick}
                    </text>
                  </g>
                );
              })}

              {/* X-axis Caption */}
              <text
                x={PAD_L + plotW / 2}
                y={SVG_H - 3}
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 font-sans text-[10px] font-medium"
              >
                Overs
              </text>

              {/* Area + Thin Worm Line per Innings */}
              {plottedSeries.map((s) =>
                s.worm.points.length > 1 ? (
                  <g key={`series-${s.number}`}>
                    <path d={s.area} fill={`url(#${chartId}-${s.palette.key})`} />
                    <polyline
                      fill="none"
                      points={s.line}
                      className={s.palette.strokeClass}
                      strokeWidth={1.35}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                ) : null
              )}

              {/* Interactive Crosshair & Active Scrub Dots */}
              {hoverOverFloat !== null && (
                <g pointerEvents="none">
                  <line
                    x1={toX(hoverOverFloat)}
                    y1={PAD_T}
                    x2={toX(hoverOverFloat)}
                    y2={PAD_T + PLOT_H}
                    className={
                      activeWickets.length > 0
                        ? 'stroke-red-500/80 dark:stroke-red-400/80'
                        : 'stroke-slate-400 dark:stroke-slate-500'
                    }
                    strokeWidth={activeWickets.length > 0 ? 1.2 : 1}
                    strokeDasharray="3 3"
                  />
                  {inspectedPoints.map(({ series, point }) =>
                    point ? (
                      <circle
                        key={`dot-${series.number}`}
                        cx={toX(point.overFloat)}
                        cy={toY(point.runs)}
                        r={3.4}
                        className={`${series.palette.dotFillClass} stroke-white dark:stroke-[#0B152C]`}
                        strokeWidth={1.5}
                      />
                    ) : null
                  )}
                </g>
              )}

              {/* Wicket Markers per Innings (with generous touch target for mobile taps) */}
              {plottedSeries.map((s) =>
                s.worm.wickets.map((w) => {
                  const isHighlighted = activeWickets.some(
                    (item) =>
                      item.inningsNumber === s.number &&
                      item.wicket.wicketNumber === w.wicketNumber
                  );
                  const wicketInfo: HoveredWicketInfo = {
                    inningsNumber: s.number,
                    teamName: s.worm.teamName,
                    shortLabel: s.shortLabel,
                    maxWickets: s.maxWickets,
                    textClass: s.palette.textClass,
                    wicket: w,
                  };
                  return (
                    <g
                      key={`w-${s.number}-${w.wicketNumber}`}
                      transform={`translate(${toX(w.overFloat).toFixed(2)}, ${toY(w.runs).toFixed(2)})`}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`${w.overDisplay} | ${formatScore(w.runs, w.wicketNumber, '/', s.maxWickets)} ${w.batterName} ${w.batterRuns}(${w.batterBalls}) ${formatCompactDismissalText(w.dismissalText)}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectWicket(wicketInfo, true);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        selectWicket(wicketInfo, true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectWicket(wicketInfo, true);
                        }
                      }}
                    >
                      <circle r={13} fill="transparent" />
                      <circle
                        r={isHighlighted ? 5.2 : 3.5}
                        className={`fill-red-600 ${s.palette.wicketStrokeClass}`}
                        strokeWidth={1.4}
                      />
                      <circle
                        r={isHighlighted ? 1.9 : 1.2}
                        className="fill-white"
                      />
                    </g>
                  );
                })
              )}

              {/* Empty State Overlay Inside Chart Plot */}
              {!hasAnyBalls && (
                <text
                  x={PAD_L + plotW / 2}
                  y={PAD_T + PLOT_H / 2}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 font-sans text-xs"
                >
                  No deliveries bowled yet
                </text>
              )}
            </svg>

            {/* Floating Wicket Pop-Up Division */}
            {popupAnchor && (
              <div
                role="status"
                aria-live="polite"
                onClick={isPinned ? dismissPopup : undefined}
                style={{
                  left: `${popupAnchor.leftPct}%`,
                  top: `${popupAnchor.topPct}%`,
                }}
                className={`absolute z-20 w-max px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 shadow-lg text-left transition-opacity ${
                  popupAnchor.alignClass
                } ${
                  popupAnchor.placeBelow
                    ? 'translate-y-3'
                    : '-translate-y-[calc(100%+12px)]'
                } ${isPinned ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
              >
                <div className="space-y-1.5 divide-y divide-slate-200 dark:divide-slate-800">
                  {activeWickets.map((info) => (
                    <div
                      key={`popup-${info.inningsNumber}-${info.wicket.wicketNumber}`}
                      className="pt-1.5 first:pt-0"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums whitespace-nowrap">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {info.wicket.overDisplay}
                        </span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">|</span>
                        <span className={`font-semibold ${info.textClass}`}>
                          {formatScore(info.wicket.runs, info.wicket.wicketNumber, '/', info.maxWickets)}
                        </span>
                      </div>
                      <p className="mt-0.5 flex items-baseline gap-2.5 text-[10px] leading-tight whitespace-nowrap text-slate-700 dark:text-slate-200">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {info.wicket.batterName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {info.wicket.batterRuns}({info.wicket.batterBalls})
                        </span>
                      </p>
                      <p className="mt-0.5 text-[8.5px] leading-tight whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatCompactDismissalText(info.wicket.dismissalText)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
