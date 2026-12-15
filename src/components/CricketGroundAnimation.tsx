import { ReactNode, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DismissalType } from '../types/cricket';

export type ShotOutcome = '0' | '1' | '2' | '3' | '4' | '5' | '6' | 'W';

type SegmentEase = 'linear' | 'easeOutQuad' | 'easeOutCubic';

interface FlightArcSegment {
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  height: number; // peak vertical aerial lift in SVG units
  duration: number; // seconds
  ease: SegmentEase;
}

export interface DeliveryAnimationSpec {
  bowlSegments: FlightArcSegment[];
  shotSegments: FlightArcSegment[];
  contactDelay: number;
  hasBatContact?: boolean;
  totalDuration: number;
  visualCompleteDuration?: number;
  batRotate: number[];
  batTimes: number[];
  trailColor: string;
  shotTrail?: boolean;
  stopPoint?: { x: number; y: number };
  bouncePoint?: { x: number; y: number; delay: number };
  boundaryHit?: { x: number; y: number; delay: number };
  stumpImpactDelay?: number;
  catchPoint?: { x: number; y: number; delay: number };
  lbwImpact?: { x: number; y: number; delay: number };
  fielderPickup?: { x: number; y: number; delay: number };
  keeperCatch?: { x: number; y: number; delay: number };
}

const BOWL_TO_BAT: FlightArcSegment[] = [
  { p0: { x: 154, y: 120 }, p1: { x: 182, y: 121 }, height: 3.5, duration: 0.25, ease: 'linear' },
  { p0: { x: 182, y: 121 }, p1: { x: 198, y: 120 }, height: 2, duration: 0.17, ease: 'linear' },
];

// True circular ground centered at (180, 120):
// Boundary rope r = 102 | 30-yard powerplay circle r = 54 | Compact pitch x = 149..211, y = 113..127
// Left stumps x = 154 | Bat contact x = 198 | Right stumps x = 206.5
export const DELIVERY_SPECS: Record<ShotOutcome, DeliveryAnimationSpec> = {
  '0': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 185, y: 121 }, height: 1.5, duration: 0.48, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 0.9,
    batRotate: [0, -10, 18, 6, 0],
    batTimes: [0, 0.3, 0.47, 0.72, 0.96],
    trailColor: 'stroke-slate-300/85 dark:stroke-slate-300/75',
    shotTrail: true,
    stopPoint: { x: 185, y: 121 },
  },
  '1': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 148, y: 69 }, height: 5, duration: 0.8, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.22,
    batRotate: [0, -16, 40, 16, 0],
    batTimes: [0, 0.23, 0.35, 0.62, 0.9],
    trailColor: 'stroke-sky-300/90',
    shotTrail: true,
    stopPoint: { x: 148, y: 69 }, // d = 60.2 (just outside r=54 30-yard circle)
  },
  '2': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 112, y: 187 }, height: 8, duration: 0.98, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.4,
    batRotate: [0, -22, 52, 20, 0],
    batTimes: [0, 0.2, 0.3, 0.56, 0.88],
    trailColor: 'stroke-emerald-200/95',
    shotTrail: true,
    stopPoint: { x: 112, y: 187 }, // d = 95.5 (just in front of r=102 boundary)
  },
  '3': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 96, y: 70 }, height: 9, duration: 1.05, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.47,
    batRotate: [0, -24, 56, 22, 0],
    batTimes: [0, 0.19, 0.29, 0.54, 0.86],
    trailColor: 'stroke-teal-200/95',
    shotTrail: true,
    stopPoint: { x: 96, y: 70 }, // d = 97.8 (inches in front of r=102 boundary)
  },
  '4': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 132, y: 68 }, height: 22, duration: 0.56, ease: 'linear' },
      { p0: { x: 132, y: 68 }, p1: { x: 106, y: 49 }, height: 7, duration: 0.28, ease: 'easeOutQuad' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.26,
    batRotate: [0, -28, 66, 26, 0],
    batTimes: [0, 0.21, 0.34, 0.56, 0.86],
    trailColor: 'stroke-amber-300',
    shotTrail: true,
    bouncePoint: { x: 132, y: 68, delay: 0.98 }, // exact one bounce in outfield
    boundaryHit: { x: 106, y: 49, delay: 1.24 }, // d = 102.5 (circular boundary rope)
  },
  '5': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 256, y: 58 }, height: 11, duration: 1.05, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.47,
    batRotate: [0, -26, 60, 24, 0],
    batTimes: [0, 0.19, 0.29, 0.54, 0.86],
    trailColor: 'stroke-emerald-300/95',
    shotTrail: true,
    stopPoint: { x: 256, y: 58 }, // d = 98.1 (deep outfield, all-run 5 / overthrow)
  },
  '6': {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 72, y: 168 }, height: 44, duration: 0.96, ease: 'easeOutQuad' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.38,
    batRotate: [0, -34, 78, 32, 0],
    batTimes: [0, 0.2, 0.31, 0.56, 0.88],
    trailColor: 'stroke-amber-400',
    shotTrail: true,
    boundaryHit: { x: 89, y: 160, delay: 1.08 }, // clears boundary rope high in the air
  },
  'W': {
    bowlSegments: [
      { p0: { x: 154, y: 120 }, p1: { x: 182, y: 121 }, height: 3.5, duration: 0.25, ease: 'linear' },
      { p0: { x: 182, y: 121 }, p1: { x: 206, y: 120 }, height: 2, duration: 0.21, ease: 'linear' },
    ],
    shotSegments: [
      { p0: { x: 206, y: 120 }, p1: { x: 221, y: 113 }, height: 5, duration: 0.42, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: false,
    stumpImpactDelay: 0.46,
    totalDuration: 0.88,
    visualCompleteDuration: 1.01,
    batRotate: [0, -20, 32, 10, 0],
    batTimes: [0, 0.3, 0.52, 0.74, 0.96],
    trailColor: 'stroke-red-400/95',
    shotTrail: false,
  },
};

const WICKET_SPECS: Record<DismissalType, DeliveryAnimationSpec> = {
  bowled: DELIVERY_SPECS.W,
  caught: {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 126, y: 68 }, height: 36, duration: 0.78, ease: 'easeOutQuad' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    totalDuration: 1.2,
    visualCompleteDuration: 1.28,
    batRotate: [0, -28, 62, 24, 0],
    batTimes: [0, 0.2, 0.33, 0.58, 0.88],
    trailColor: 'stroke-red-300/90',
    shotTrail: true,
    catchPoint: { x: 126, y: 68, delay: 1.2 },
  },
  lbw: {
    bowlSegments: [
      { p0: { x: 154, y: 120 }, p1: { x: 182, y: 121 }, height: 3.5, duration: 0.25, ease: 'linear' },
      { p0: { x: 182, y: 121 }, p1: { x: 199.5, y: 120 }, height: 1.8, duration: 0.18, ease: 'linear' },
    ],
    shotSegments: [
      { p0: { x: 199.5, y: 120 }, p1: { x: 198, y: 124 }, height: 2, duration: 0.34, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.43,
    hasBatContact: false,
    totalDuration: 0.77,
    visualCompleteDuration: 1.05,
    batRotate: [0, -18, 42, 14, 0],
    batTimes: [0, 0.25, 0.45, 0.7, 0.95],
    trailColor: 'stroke-red-400/95',
    shotTrail: false,
    lbwImpact: { x: 199.5, y: 120, delay: 0.43 },
  },
  run_out: {
    bowlSegments: BOWL_TO_BAT,
    shotSegments: [
      { p0: { x: 198, y: 120 }, p1: { x: 148, y: 148 }, height: 4, duration: 0.38, ease: 'easeOutQuad' },
      { p0: { x: 148, y: 148 }, p1: { x: 206.5, y: 120 }, height: 8, duration: 0.4, ease: 'linear' },
      { p0: { x: 206.5, y: 120 }, p1: { x: 217, y: 114 }, height: 3.5, duration: 0.22, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: true,
    stumpImpactDelay: 1.2,
    totalDuration: 1.42,
    visualCompleteDuration: 1.58,
    batRotate: [0, -18, 40, 14, 0],
    batTimes: [0, 0.2, 0.31, 0.55, 0.85],
    trailColor: 'stroke-red-400/95',
    shotTrail: true,
    fielderPickup: { x: 148, y: 148, delay: 0.8 },
  },
  stumped: {
    bowlSegments: [
      { p0: { x: 154, y: 120 }, p1: { x: 182, y: 121 }, height: 3.5, duration: 0.25, ease: 'linear' },
      { p0: { x: 182, y: 121 }, p1: { x: 218, y: 120 }, height: 2.5, duration: 0.24, ease: 'linear' },
    ],
    shotSegments: [
      { p0: { x: 218, y: 120 }, p1: { x: 206.5, y: 120 }, height: 3.5, duration: 0.28, ease: 'easeOutQuad' },
      { p0: { x: 206.5, y: 120 }, p1: { x: 203, y: 122 }, height: 2, duration: 0.2, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: false,
    stumpImpactDelay: 0.77,
    totalDuration: 0.97,
    visualCompleteDuration: 1.18,
    batRotate: [0, -24, 54, 22, 0],
    batTimes: [0, 0.22, 0.42, 0.68, 0.92],
    trailColor: 'stroke-red-400/95',
    shotTrail: true,
    keeperCatch: { x: 218, y: 120, delay: 0.49 },
  },
  hit_wicket: {
    bowlSegments: [
      { p0: { x: 154, y: 120 }, p1: { x: 182, y: 121 }, height: 3.5, duration: 0.25, ease: 'linear' },
      { p0: { x: 182, y: 121 }, p1: { x: 202, y: 113 }, height: 2, duration: 0.2, ease: 'linear' },
    ],
    shotSegments: [
      { p0: { x: 202, y: 113 }, p1: { x: 218, y: 110 }, height: 2, duration: 0.42, ease: 'easeOutCubic' },
    ],
    contactDelay: 0.42,
    hasBatContact: false,
    stumpImpactDelay: 0.44,
    totalDuration: 0.87,
    visualCompleteDuration: 1.02,
    batRotate: [0, -36, -54, -22, 0],
    batTimes: [0, 0.28, 0.48, 0.75, 0.96],
    trailColor: 'stroke-red-400/95',
    shotTrail: false,
  },
  retired_hurt: {
    bowlSegments: [],
    shotSegments: [],
    contactDelay: 0,
    hasBatContact: false,
    totalDuration: 0.38,
    batRotate: [0, 0],
    batTimes: [0, 1],
    trailColor: 'stroke-amber-300/90',
    shotTrail: false,
  },
  retired_out: {
    bowlSegments: [],
    shotSegments: [],
    contactDelay: 0,
    hasBatContact: false,
    totalDuration: 0.38,
    batRotate: [0, 0],
    batTimes: [0, 1],
    trailColor: 'stroke-red-400/95',
    shotTrail: false,
  },
};

export function getDeliveryAnimationSpec(
  outcome: ShotOutcome,
  dismissalType?: DismissalType
): DeliveryAnimationSpec {
  if (outcome === 'W') {
    return WICKET_SPECS[dismissalType || 'bowled'];
  }
  return DELIVERY_SPECS[outcome];
}

export function getDeliveryAnimationDurationSec(
  outcome: ShotOutcome,
  dismissalType?: DismissalType
): number {
  const spec = getDeliveryAnimationSpec(outcome, dismissalType);
  return spec.visualCompleteDuration ?? spec.totalDuration;
}

function applySegmentEase(t: number, ease: SegmentEase): number {
  const c = Math.max(0, Math.min(1, t));
  if (ease === 'easeOutQuad') return 1 - (1 - c) * (1 - c);
  if (ease === 'easeOutCubic') return 1 - (1 - c) * (1 - c) * (1 - c);
  return c;
}

function getArcControlPoint(seg: FlightArcSegment) {
  return {
    x: (seg.p0.x + seg.p1.x) / 2,
    y: (seg.p0.y + seg.p1.y) / 2 - 2 * seg.height,
  };
}

// Evaluates a sequence of parabolic arcs at elapsed time t (seconds),
// returning exact ground shadow coords, exact airborne ball coords, and exact De Casteljau SVG path up to the ball.
function evaluateArcSequence(segments: FlightArcSegment[], elapsedSec: number) {
  if (segments.length === 0) {
    return { gx: 154, gy: 120, bx: 154, by: 120, altitude: 0, pathD: '' };
  }

  let acc = 0;
  const parts: string[] = [];

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const pc = getArcControlPoint(seg);

    if (elapsedSec <= acc) {
      if (i === 0) {
        return {
          gx: seg.p0.x,
          gy: seg.p0.y,
          bx: seg.p0.x,
          by: seg.p0.y,
          altitude: 0,
          pathD: '',
        };
      }
      break;
    }

    if (i === 0) {
      parts.push(`M ${seg.p0.x.toFixed(2)} ${seg.p0.y.toFixed(2)}`);
    }

    if (elapsedSec >= acc + seg.duration || seg.duration <= 0) {
      parts.push(
        `Q ${pc.x.toFixed(2)} ${pc.y.toFixed(2)} ${seg.p1.x.toFixed(2)} ${seg.p1.y.toFixed(2)}`
      );
      acc += seg.duration;
      if (i === segments.length - 1) {
        return {
          gx: seg.p1.x,
          gy: seg.p1.y,
          bx: seg.p1.x,
          by: seg.p1.y,
          altitude: 0,
          pathD: parts.join(' '),
        };
      }
    } else {
      const rawT = (elapsedSec - acc) / seg.duration;
      const u = applySegmentEase(rawT, seg.ease);

      const gx = seg.p0.x + (seg.p1.x - seg.p0.x) * u;
      const gy = seg.p0.y + (seg.p1.y - seg.p0.y) * u;
      const altitude = 4 * seg.height * u * (1 - u);
      const bx = gx;
      const by = gy - altitude;

      // Exact De Casteljau prefix control point so the SVG curve terminates dead-center on the airborne ball
      const q1x = seg.p0.x + (pc.x - seg.p0.x) * u;
      const q1y = seg.p0.y + (pc.y - seg.p0.y) * u;
      parts.push(`Q ${q1x.toFixed(2)} ${q1y.toFixed(2)} ${bx.toFixed(2)} ${by.toFixed(2)}`);

      return { gx, gy, bx, by, altitude, pathD: parts.join(' ') };
    }
  }

  const last = segments[segments.length - 1];
  return {
    gx: last.p1.x,
    gy: last.p1.y,
    bx: last.p1.x,
    by: last.p1.y,
    altitude: 0,
    pathD: parts.join(' '),
  };
}

interface CricketGroundAnimationProps {
  outcome: ShotOutcome;
  dismissalType?: DismissalType;
  sequenceId: number;
  staticGround?: boolean;
  containerClassName?: string;
  svgClassName?: string;
  showOutcomeBanner?: boolean;
  children?: ReactNode;
}

export function CricketGroundAnimation({
  outcome,
  dismissalType,
  sequenceId,
  staticGround = false,
  containerClassName = 'relative bg-gradient-to-b from-emerald-900 via-emerald-800 to-emerald-950 dark:from-[#061A17] dark:via-[#082620] dark:to-[#051412] px-3 sm:px-5 pt-3 pb-3 border-b border-slate-200 dark:border-blue-900/50',
  svgClassName = 'w-full h-52 sm:h-60 select-none overflow-visible',
  showOutcomeBanner = false,
  children,
}: CricketGroundAnimationProps) {
  const prefersReducedMotion = useReducedMotion();

  const ballGroupRef = useRef<SVGGElement | null>(null);
  const shadowGroupRef = useRef<SVGGElement | null>(null);
  const shotTrailRef = useRef<SVGPathElement | null>(null);

  const spec = getDeliveryAnimationSpec(outcome, dismissalType);
  const contactDelay = spec.contactDelay;
  const stumpsShatter = !staticGround && outcome === 'W' && typeof spec.stumpImpactDelay === 'number';
  const stumpImpactDelay = spec.stumpImpactDelay ?? 0.46;

  // Unified 60/120fps requestAnimationFrame loop syncing ball, shadow, and exact airborne tracking trail
  useEffect(() => {
    if (staticGround) return;
    const activeSpec = getDeliveryAnimationSpec(outcome, dismissalType);
    const bowlDuration = activeSpec.bowlSegments.reduce((sum, s) => sum + s.duration, 0);
    const totalDuration = activeSpec.totalDuration;
    const showTrail = activeSpec.shotTrail ?? outcome !== 'W';

    const renderFrame = (elapsedSec: number) => {
      const inBowlPhase = elapsedSec <= bowlDuration;
      const bowlEval = evaluateArcSequence(
        activeSpec.bowlSegments,
        Math.min(elapsedSec, bowlDuration)
      );
      const shotEval = inBowlPhase
        ? null
        : evaluateArcSequence(activeSpec.shotSegments, elapsedSec - bowlDuration);

      const current = shotEval ?? bowlEval;
      const ballScale = 0.94 + Math.min(0.68, current.altitude * 0.015);
      const shadowScale = Math.max(0.52, 1 - current.altitude * 0.01);
      const shadowOpacity = Math.max(0.14, 0.34 - current.altitude * 0.004);

      if (ballGroupRef.current) {
        ballGroupRef.current.setAttribute(
          'transform',
          `translate(${current.bx.toFixed(2)}, ${current.by.toFixed(2)}) scale(${ballScale.toFixed(3)})`
        );
      }

      if (shadowGroupRef.current) {
        shadowGroupRef.current.setAttribute(
          'transform',
          `translate(${current.gx.toFixed(2)}, ${(current.gy + 3.2).toFixed(2)}) scale(${shadowScale.toFixed(3)})`
        );
        shadowGroupRef.current.setAttribute('opacity', shadowOpacity.toFixed(3));
      }

      if (shotTrailRef.current) {
        shotTrailRef.current.setAttribute('d', !showTrail || !shotEval ? '' : shotEval.pathD);
      }
    };

    if (prefersReducedMotion) {
      renderFrame(totalDuration);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    renderFrame(0);

    const tick = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      if (elapsedSec >= totalDuration) {
        renderFrame(totalDuration);
        return;
      }
      renderFrame(elapsedSec);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [sequenceId, outcome, dismissalType, staticGround, prefersReducedMotion]);

  const outcomeBanner =
    outcome === '6'
      ? 'MAXIMUM · CLEARS THE BOUNDARY ROPE (+6)'
      : outcome === '5'
        ? 'FIVE RUNS · DEEP OUTFIELD (+5)'
        : outcome === '4'
          ? 'BOUNDARY · ONE BOUNCE TO THE ROPE (+4)'
          : outcome === '3'
            ? 'THREE · STOPS INCHES INSIDE THE BOUNDARY (+3)'
            : outcome === '2'
              ? 'TWO · STOPS JUST IN FRONT OF BOUNDARY (+2)'
              : outcome === '1'
                ? 'SINGLE · STOPS JUST OUTSIDE 30-YARD CIRCLE (+1)'
                : outcome === 'W'
                  ? dismissalType === 'caught'
                    ? 'CAUGHT · HELD CLEANLY IN THE FIELD (W)'
                    : dismissalType === 'lbw'
                      ? 'LBW · TRAPPED IN FRONT OF STUMPS (W)'
                      : dismissalType === 'run_out'
                        ? 'RUN OUT · DIRECT THROW SHATTERS STUMPS (W)'
                        : dismissalType === 'stumped'
                          ? 'STUMPED · KEEPER FLICKS OFF THE BAILS (W)'
                          : dismissalType === 'hit_wicket'
                            ? 'HIT WICKET · BAT CLIPS THE STUMPS (W)'
                            : dismissalType === 'retired_hurt'
                              ? 'RETIRED HURT · BATTER LEAVES CREASE'
                              : dismissalType === 'retired_out'
                                ? 'RETIRED OUT · BATTER DISMISSED (W)'
                                : 'BOWLED · RIGHT STUMPS SHATTERED (W)'
                  : 'DOT BALL · STOPS ON THE PITCH (0)';

  return (
    <div className={containerClassName}>
      <svg
        viewBox="0 0 360 240"
        className={svgClassName}
        role="img"
        aria-label="Circular cricket ground with 30-yard powerplay circle, center pitch, bat on the right stump, and animated ball delivery"
      >
        {/* Stadium Outer Turf Apron */}
        <circle
          cx="180"
          cy="120"
          r="114"
          className="fill-emerald-950/55 stroke-emerald-700/40"
          strokeWidth="1.2"
        />

        {/* Concentric Mowed Circular Outfield Grass Rings */}
        <circle cx="180" cy="120" r="102" className="fill-emerald-600 dark:fill-emerald-800" />
        <circle cx="180" cy="120" r="84" className="fill-emerald-500/45 dark:fill-emerald-700/45" />
        <circle cx="180" cy="120" r="68" className="fill-emerald-600/75 dark:fill-emerald-800/75" />
        <circle cx="180" cy="120" r="54" className="fill-emerald-500/45 dark:fill-emerald-700/45" />

        {/* Circular Boundary Rope */}
        <circle
          cx="180"
          cy="120"
          r="102"
          fill="none"
          className="stroke-white/95 dark:stroke-emerald-100/90"
          strokeWidth="2.4"
        />

        {/* 30-Yard Powerplay Circle */}
        <circle
          cx="180"
          cy="120"
          r="54"
          fill="none"
          className="stroke-white/80 dark:stroke-emerald-200/75"
          strokeWidth="1.4"
          strokeDasharray="4 4"
        />

        {/* Compact Center 22-Yard Pitch */}
        <rect
          x="149"
          y="113"
          width="62"
          height="14"
          rx="2.5"
          className="fill-amber-200 dark:fill-amber-800/90 stroke-amber-300/90 dark:stroke-amber-600/70"
          strokeWidth="1"
        />

        {/* Popping & Bowling Crease Lines */}
        <line x1="158" y1="113" x2="158" y2="127" className="stroke-white/95" strokeWidth="1.1" />
        <line x1="202" y1="113" x2="202" y2="127" className="stroke-white/95" strokeWidth="1.1" />

        {/* Left Stumps (Bowler's End) */}
        <g className="stroke-amber-900 dark:stroke-amber-300" strokeWidth="1.25" strokeLinecap="round">
          <line x1="152" y1="116.5" x2="152" y2="123.5" />
          <line x1="154" y1="116.5" x2="154" y2="123.5" />
          <line x1="156" y1="116.5" x2="156" y2="123.5" />
        </g>

        {/* Right Stumps (Striker's End - Shatter on Bowled, Run Out, Stumped, or Hit Wicket) */}
        <g transform="translate(206.5, 124)">
          <motion.g
            key={`stumps-${sequenceId}`}
            animate={
              stumpsShatter
                ? { rotate: [0, 0, -24, 16, 20], x: [0, 0, 2, 3, 3] }
                : { rotate: 0, x: 0 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.45,
              delay: prefersReducedMotion ? 0 : stumpImpactDelay,
              times: [0, 0.1, 0.4, 0.75, 1],
            }}
            style={{ transformOrigin: '0px 0px' }}
            className={
              outcome === 'W' &&
              dismissalType !== 'retired_hurt' &&
              dismissalType !== 'retired_out'
                ? 'stroke-red-500 dark:stroke-red-400'
                : 'stroke-amber-900 dark:stroke-amber-300'
            }
            strokeWidth="1.35"
            strokeLinecap="round"
          >
            <line x1="-2" y1="-8.5" x2="-2" y2="0" />
            <line x1="0" y1="-8.5" x2="0" y2="0" />
            <line x1="2" y1="-8.5" x2="2" y2="0" />
            {/* Bails flying off when stumps are broken */}
            <motion.line
              x1="-2.5"
              y1="-9"
              x2="2.5"
              y2="-9"
              animate={
                stumpsShatter
                  ? { y: [0, -11, -7], x: [0, 7, 13], rotate: [0, 45, 95], opacity: [1, 1, 0] }
                  : { y: 0, x: 0, rotate: 0, opacity: 1 }
              }
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.55,
                delay: prefersReducedMotion ? 0 : stumpImpactDelay,
              }}
              style={{ transformOrigin: '0px -9px' }}
              className="stroke-amber-400 dark:stroke-amber-200"
              strokeWidth="1.5"
            />
          </motion.g>
        </g>

        {/* Cricket Bat Positioned at the Right Stump */}
        <g transform="translate(200, 106)">
          <motion.g
            key={`bat-${sequenceId}`}
            initial={{ rotate: 0 }}
            animate={staticGround ? { rotate: 0 } : { rotate: spec.batRotate }}
            transition={{
              duration: staticGround || prefersReducedMotion ? 0.01 : spec.totalDuration,
              times: staticGround ? undefined : spec.batTimes,
              ease: ['easeOut', [0.18, 0.9, 0.32, 1], 'easeOut', 'easeInOut'],
            }}
            style={{ transformOrigin: '0px 0px' }}
          >
            {/* Bat Grip Handle */}
            <rect
              x="-1.3"
              y="-4.5"
              width="2.6"
              height="8.5"
              rx="1.2"
              className="fill-slate-900 dark:fill-slate-950 stroke-slate-200/70"
              strokeWidth="0.5"
            />
            {/* Willow Bat Blade */}
            <rect
              x="-2.8"
              y="3.5"
              width="5.6"
              height="15.5"
              rx="1.6"
              className="fill-amber-300 dark:fill-amber-200 stroke-amber-800 dark:stroke-amber-700"
              strokeWidth="0.9"
            />
            {/* Willow Center Spine */}
            <line
              x1="0"
              y1="4.8"
              x2="0"
              y2="17.5"
              className="stroke-amber-700/70"
              strokeWidth="0.7"
            />
          </motion.g>
        </g>

        {/* Bat Contact Spark (for hit shots 0..6, Caught, and Run Out) */}
        {!staticGround && (spec.hasBatContact ?? outcome !== 'W') && (
          <g transform="translate(198, 120)">
            <motion.circle
              key={`contact-${sequenceId}`}
              cx="0"
              cy="0"
              r="3"
              fill="none"
              className="stroke-amber-200"
              strokeWidth="1.8"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.4, 2.4], opacity: [0, 0.95, 0] }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.3,
                delay: prefersReducedMotion ? 0 : contactDelay,
              }}
            />
          </g>
        )}

        {/* Stump Impact Flash (Bowled, Run Out throw, Stumped flick, Hit Wicket bat clip) */}
        {stumpsShatter && (
          <g transform="translate(206.5, 120)">
            <motion.circle
              key={`stump-hit-${sequenceId}`}
              cx="0"
              cy="0"
              r="4"
              fill="none"
              className="stroke-red-400"
              strokeWidth="2.2"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.4, 2.6], opacity: [0, 1, 0] }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.35,
                delay: prefersReducedMotion ? 0 : stumpImpactDelay,
              }}
            />
          </g>
        )}

        {/* Caught Dismissal: Pre-existing White Spot on Field Where Ball Lands on Top */}
        {spec.catchPoint && (
          <g
            key={`catch-${sequenceId}`}
            transform={`translate(${spec.catchPoint.x}, ${spec.catchPoint.y})`}
          >
            {/* Subtle outer ring around the waiting catch spot */}
            <circle
              cx="0"
              cy="0"
              r="10.5"
              className="fill-white/20 stroke-white/65"
              strokeWidth="1.2"
            />
            {/* Solid white circular spot already on the turf */}
            <circle
              cx="0"
              cy="0"
              r="7.2"
              className="fill-white/95 stroke-white"
              strokeWidth="1.2"
            />
            {/* Crisp ripple as the ball lands cleanly on top of the white circle */}
            <motion.circle
              cx="0"
              cy="0"
              r="7.5"
              fill="none"
              className="stroke-white"
              strokeWidth="2"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: [0.9, 2.2], opacity: [0.95, 0] }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.42,
                delay: prefersReducedMotion ? 0 : spec.catchPoint.delay,
              }}
            />
          </g>
        )}

        {/* LBW Dismissal: Pad Impact + Hawk-Eye Ball-Tracking Projection onto Stumps */}
        {spec.lbwImpact && (
          <g key={`lbw-${sequenceId}`}>
            <motion.line
              x1={spec.lbwImpact.x}
              y1={spec.lbwImpact.y}
              x2="206.5"
              y2="120"
              className="stroke-red-400"
              strokeWidth="2.2"
              strokeDasharray="2.5 2"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: [0, 1], opacity: [0, 1, 0.9] }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.34,
                delay: prefersReducedMotion ? 0 : spec.lbwImpact.delay + 0.06,
              }}
            />
            <g transform={`translate(${spec.lbwImpact.x}, ${spec.lbwImpact.y})`}>
              <motion.circle
                cx="0"
                cy="0"
                r="4.2"
                className="fill-red-500/50 stroke-red-300"
                strokeWidth="1.8"
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: [0.5, 2.2, 1.2], opacity: [0, 1, 0.85] }}
                transition={{
                  duration: prefersReducedMotion ? 0.01 : 0.4,
                  delay: prefersReducedMotion ? 0 : spec.lbwImpact.delay,
                }}
              />
            </g>
            {/* Plumb Target Hit Marker on Middle Stump */}
            <g transform="translate(206.5, 120)">
              <motion.circle
                cx="0"
                cy="0"
                r="3.2"
                className="fill-red-500 stroke-white"
                strokeWidth="1.1"
                initial={{ scale: 0.2, opacity: 0 }}
                animate={{ scale: [0.3, 1.5, 1], opacity: [0, 1, 0.9] }}
                transition={{
                  duration: prefersReducedMotion ? 0.01 : 0.3,
                  delay: prefersReducedMotion ? 0 : spec.lbwImpact.delay + 0.3,
                }}
              />
            </g>
          </g>
        )}

        {/* Run Out Dismissal: Fielder Intercept & Throw Marker */}
        {spec.fielderPickup && (
          <g
            key={`pickup-${sequenceId}`}
            transform={`translate(${spec.fielderPickup.x}, ${spec.fielderPickup.y})`}
          >
            <motion.circle
              cx="0"
              cy="0"
              r="5"
              fill="none"
              className="stroke-amber-300"
              strokeWidth="1.8"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.5, 2.2], opacity: [0, 1, 0] }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.32,
                delay: prefersReducedMotion ? 0 : spec.fielderPickup.delay,
              }}
            />
          </g>
        )}

        {/* Stumped Dismissal: Wicketkeeper Glove Collection Behind Stumps */}
        {spec.keeperCatch && (
          <g
            key={`keeper-${sequenceId}`}
            transform={`translate(${spec.keeperCatch.x}, ${spec.keeperCatch.y})`}
          >
            <motion.circle
              cx="0"
              cy="0"
              r="4.5"
              fill="none"
              className="stroke-amber-200"
              strokeWidth="1.8"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.5, 2.0], opacity: [0, 1, 0] }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : 0.28,
                delay: prefersReducedMotion ? 0 : spec.keeperCatch.delay,
              }}
            />
          </g>
        )}

        {/* Ground Shadow, Ball, Trail & Shot Markers (hidden in staticGround mode) */}
        {!staticGround && (
          <>
            {/* Ground Shadow Tracking Underneath the Ball */}
            <g ref={shadowGroupRef} transform="translate(154, 123.2)" opacity="0.34">
              <ellipse cx="0" cy="0" rx="3.8" ry="1.6" className="fill-black" />
            </g>

            {/* One-Bounce Turf Ripple Marker for Boundary (4) */}
            {spec.bouncePoint && (
              <g
                key={`bounce-${sequenceId}`}
                transform={`translate(${spec.bouncePoint.x}, ${spec.bouncePoint.y})`}
              >
                <motion.circle
                  cx="0"
                  cy="0"
                  r="2.4"
                  className="fill-amber-200/95"
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: [0, 1, 0.75], scale: [0.4, 1.15, 1] }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.35,
                    delay: prefersReducedMotion ? 0 : spec.bouncePoint.delay,
                  }}
                />
                <motion.circle
                  cx="0"
                  cy="0"
                  r="5"
                  fill="none"
                  className="stroke-white"
                  strokeWidth="1.6"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: [0.4, 2.5], opacity: [0, 0.95, 0] }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.45,
                    delay: prefersReducedMotion ? 0 : spec.bouncePoint.delay,
                  }}
                />
              </g>
            )}

            {/* Boundary Rope Hit Flash for 4 & 6 */}
            {spec.boundaryHit && (
              <g
                key={`rope-hit-${sequenceId}`}
                transform={`translate(${spec.boundaryHit.x}, ${spec.boundaryHit.y})`}
              >
                <motion.circle
                  cx="0"
                  cy="0"
                  r="5"
                  fill="none"
                  className="stroke-amber-300"
                  strokeWidth="2.2"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: [0.4, 2.5], opacity: [0, 1, 0] }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.45,
                    delay: prefersReducedMotion ? 0 : spec.boundaryHit.delay,
                  }}
                />
              </g>
            )}

            {/* Resting Point Indicator for 0, 1, 2, 3, 5 */}
            {spec.stopPoint && (
              <g
                key={`stop-${sequenceId}`}
                transform={`translate(${spec.stopPoint.x}, ${spec.stopPoint.y})`}
              >
                <motion.circle
                  cx="0"
                  cy="0"
                  r="5.5"
                  fill="none"
                  className="stroke-white/80"
                  strokeWidth="1.4"
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: [0.6, 1.6], opacity: [0, 0.9, 0] }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.4,
                    delay: prefersReducedMotion ? 0 : spec.totalDuration - 0.12,
                  }}
                />
              </g>
            )}

            {/* Airborne Ball-Tracking Trail (Sticks Directly Behind the Flying Ball in Mid-Air) */}
            <path
              ref={shotTrailRef}
              d=""
              fill="none"
              className={spec.trailColor}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeDasharray={outcome === '6' ? '3 3' : '4 3'}
            />

            {/* Animated Crimson Cricket Ball */}
            <g ref={ballGroupRef} transform="translate(154, 120) scale(0.94)">
              <circle
                r="4.4"
                className="fill-red-600 dark:fill-red-500 stroke-white/95"
                strokeWidth="0.9"
              />
              <path
                d="M -2.2 -2.2 Q 0 0 -2.2 2.2"
                fill="none"
                className="stroke-amber-100"
                strokeWidth="0.85"
              />
            </g>
          </>
        )}
      </svg>

      {showOutcomeBanner && (
        <AnimatePresence mode="wait">
          <motion.p
            key={`outcome-${sequenceId}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="mt-1 text-center font-mono text-[11px] font-bold tracking-wide text-emerald-50 tabular-nums"
          >
            {outcomeBanner}
          </motion.p>
        </AnimatePresence>
      )}

      {children}
    </div>
  );
}
