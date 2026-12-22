import { BallEvent, CricketMatch, InningsData, InningsNumber } from '../types/cricket';
import {
  calcEconomy,
  calcRunRate,
  calcStrikeRate,
  formatOvers,
  getOversLimitForInnings,
  getTargetScoreForInnings,
  isTestMatch,
} from './scoringEngine';

export interface EndOfOverBatterStat {
  id: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: string;
  isOut: boolean;
}

export interface EndOfOverBowlerStat {
  id: string;
  name: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: string;
}

export interface EndOfOverSummary {
  overNumberZeroBased: number;
  displayOverNumber: number;
  balls: BallEvent[];
  overRuns: number;
  overWickets: number;
  totalRuns: number;
  totalWickets: number;
  legalBallsTotal: number;
  runRate: string;
  bowler: EndOfOverBowlerStat | null;
  batters: EndOfOverBatterStat[];
  equationText: string | null;
}

function isRetirement(ball: BallEvent): boolean {
  return ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out';
}

function getTeamLeadTrailAtScore(
  match: CricketMatch,
  inningsNumber: InningsNumber,
  battingTeam: string,
  currentInningsRuns: number
): string | null {
  if (!isTestMatch(match) || inningsNumber === 1) return null;
  const normBat = battingTeam.trim().toLowerCase();
  let battingTotal = currentInningsRuns;
  let opponentTotal = 0;

  const prior: Array<{ num: InningsNumber; data: InningsData | null | undefined }> = [
    { num: 1, data: match.innings1 },
    { num: 2, data: match.innings2 },
    { num: 3, data: match.innings3 },
    { num: 4, data: match.innings4 },
  ];

  for (const p of prior) {
    if (!p.data || p.num >= inningsNumber) continue;
    if (p.data.battingTeam.trim().toLowerCase() === normBat) {
      battingTotal += p.data.runs;
    } else {
      opponentTotal += p.data.runs;
    }
  }

  const diff = battingTotal - opponentTotal;
  if (diff === 0) return 'Scores level';
  if (diff > 0) return `${battingTeam} lead by ${diff}`;
  return `${battingTeam} trail by ${Math.abs(diff)}`;
}

/**
 * Replays innings.balls to produce exact End-of-Over snapshots for every
 * completed over (6 legal balls), including cumulative bowler/batter stats,
 * over runs, total score, CRR, and chase equation or Test lead/trail.
 */
export function buildEndOfOverSummaries(
  match: CricketMatch,
  innings: InningsData
): EndOfOverSummary[] {
  const inningsNumber: InningsNumber = innings.inningsNumber ?? match.currentInnings;
  const testMode = isTestMatch(match);
  const oversLimit = getOversLimitForInnings(match);
  const target = inningsNumber > 1 ? (getTargetScoreForInnings(match, inningsNumber) ?? null) : null;

  const batterStats = new Map<
    string,
    { id: string; name: string; runs: number; balls: number; fours: number; sixes: number; isOut: boolean }
  >();
  innings.batters.forEach((b) => {
    batterStats.set(b.id, {
      id: b.id,
      name: b.name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
    });
  });

  const bowlerStats = new Map<
    string,
    { id: string; name: string; legalBalls: number; maidens: number; runs: number; wickets: number }
  >();
  innings.bowlers.forEach((bw) => {
    bowlerStats.set(bw.id, {
      id: bw.id,
      name: bw.name,
      legalBalls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
    });
  });

  const summaries: EndOfOverSummary[] = [];
  let totalRuns = 0;
  let totalWickets = 0;
  let legalBallsTotal = 0;

  // Group deliveries in chronological order by overNumber
  const overMap = new Map<number, BallEvent[]>();
  const overOrder: number[] = [];
  for (const ball of innings.balls) {
    let list = overMap.get(ball.overNumber);
    if (!list) {
      list = [];
      overMap.set(ball.overNumber, list);
      overOrder.push(ball.overNumber);
    }
    list.push(ball);
  }

  for (const overNum of overOrder) {
    const balls = overMap.get(overNum) ?? [];
    let overLegal = 0;
    let overRuns = 0;
    let overWickets = 0;
    let overBowlerRuns = 0;
    let lastBowlerId = '';
    let lastStrikerId = '';
    let lastNonStrikerId = '';

    for (const ball of balls) {
      const retirement = isRetirement(ball);
      totalRuns += ball.totalRuns;
      overRuns += ball.totalRuns;

      if (!retirement && ball.isLegal) {
        legalBallsTotal += 1;
        overLegal += 1;
      }

      if (ball.isWicket) {
        if (ball.dismissalType !== 'retired_hurt') {
          totalWickets += 1;
          overWickets += 1;
        }
        const dismissedId = ball.dismissedBatterId || ball.strikerId;
        const db = batterStats.get(dismissedId);
        if (db && ball.dismissalType !== 'retired_hurt') {
          db.isOut = true;
        }
      }

      if (!retirement) {
        const bat = batterStats.get(ball.strikerId);
        if (bat) {
          if (ball.extraType !== 'wide') bat.balls += 1;
          bat.runs += ball.batsmanRuns;
          if (ball.batsmanRuns === 4 && ball.extraType === 'none') bat.fours += 1;
          if (ball.batsmanRuns === 6 && ball.extraType === 'none') bat.sixes += 1;
        }

        const bw = bowlerStats.get(ball.bowlerId);
        if (bw) {
          if (ball.isLegal) bw.legalBalls += 1;
          const charged =
            ball.extraType === 'wide'
              ? ball.extraRuns
              : ball.extraType === 'noball'
                ? 1 + ball.batsmanRuns
                : ball.extraType === 'bye' || ball.extraType === 'legbye'
                  ? 0
                  : ball.totalRuns;
          bw.runs += charged;
          overBowlerRuns += charged;
          if (ball.isWicket && ball.dismissalType !== 'run_out') {
            bw.wickets += 1;
          }
        }
      }

      if (ball.bowlerId) lastBowlerId = ball.bowlerId;
      if (ball.strikerId) lastStrikerId = ball.strikerId;
      if (ball.nonStrikerId) lastNonStrikerId = ball.nonStrikerId;
    }

    if (overLegal < 6) continue;

    // Credit maiden to bowler if 0 runs charged in the over
    const bowlerEntry = bowlerStats.get(lastBowlerId);
    if (bowlerEntry && overBowlerRuns === 0) {
      bowlerEntry.maidens += 1;
    }

    // Determine batters currently at crease at end of over (prefer active non-out pair)
    const activePairIds = [lastStrikerId, lastNonStrikerId].filter((id, idx, arr) => {
      if (!id || arr.indexOf(id) !== idx) return false;
      const b = batterStats.get(id);
      return Boolean(b && !b.isOut);
    });
    const pairToShow =
      activePairIds.length > 0
        ? activePairIds
        : [lastStrikerId, lastNonStrikerId].filter(
            (id, idx, arr) => Boolean(id) && arr.indexOf(id) === idx && batterStats.has(id)
          );

    const batters: EndOfOverBatterStat[] = pairToShow
      .map((id) => batterStats.get(id))
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map((b) => ({
        id: b.id,
        name: b.name,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: calcStrikeRate(b.runs, b.balls),
        isOut: b.isOut,
      }));

    let equationText: string | null = null;
    if (testMode) {
      equationText = getTeamLeadTrailAtScore(match, inningsNumber, innings.battingTeam, totalRuns);
    } else if (target != null && oversLimit != null) {
      const runsNeeded = Math.max(0, target - totalRuns);
      const ballsRem = Math.max(0, oversLimit * 6 - legalBallsTotal);
      if (runsNeeded === 0) {
        equationText = 'Target reached';
      } else if (ballsRem > 0) {
        const rrr = calcRunRate(runsNeeded, ballsRem);
        equationText = `Need ${runsNeeded} off ${ballsRem} balls (RRR ${rrr})`;
      } else {
        equationText = `Need ${runsNeeded} runs`;
      }
    }

    summaries.push({
      overNumberZeroBased: overNum,
      displayOverNumber: overNum + 1,
      balls,
      overRuns,
      overWickets,
      totalRuns,
      totalWickets,
      legalBallsTotal,
      runRate: calcRunRate(totalRuns, legalBallsTotal),
      bowler: bowlerEntry
        ? {
            id: bowlerEntry.id,
            name: bowlerEntry.name,
            overs: formatOvers(bowlerEntry.legalBalls),
            maidens: bowlerEntry.maidens,
            runs: bowlerEntry.runs,
            wickets: bowlerEntry.wickets,
            economy: calcEconomy(bowlerEntry.runs, bowlerEntry.legalBalls),
          }
        : null,
      batters,
      equationText,
    });
  }

  return summaries;
}
