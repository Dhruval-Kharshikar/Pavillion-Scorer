import {
  BallEvent,
  CommentaryEventType,
  CricketMatch,
  InningsData,
  InningsNumber,
} from '../types/cricket';
import {
  calcEconomy,
  formatOvers,
  getAllInningsList,
  getOversLimitForInnings,
  getTargetScoreForInnings,
  isTestMatch,
} from './scoringEngine';

export interface SelectiveCommentaryFacts {
  delivery: {
    overDisplay: string;
    outcomeLabel: string;
    runsOffBat: number;
    totalRunsOnBall: number;
    extraType: string;
    isWicket: boolean;
    dismissalType: string | null;
    fielderName: string | null;
    dismissedBatterName: string | null;
    isOverComplete: boolean;
  };
  matchNow: {
    format: string;
    battingTeam: string;
    bowlingTeam: string;
    score: string;
    overs: string;
    strikerName: string;
    bowlerName: string;
  };
  momentType: 'milestone' | 'crucial' | 'quirky' | 'routine';
  /**
   * Verified, plain-English facts included ONLY for milestones, crucial moments,
   * or notable random quirks. Empty on routine deliveries so the AI stays playful
   * without forcing stats on every ball.
   */
  statSpotlights: string[];
}

export interface BuiltCommentaryPayload {
  eventType: CommentaryEventType;
  overDisplay: string;
  facts: SelectiveCommentaryFacts;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function daysBetween(olderMs: number, newerMs: number): number {
  if (!olderMs || !newerMs || newerMs <= olderMs) return 0;
  return Math.floor((newerMs - olderMs) / DAY_MS);
}

function isRetirementDismissal(ball: BallEvent): boolean {
  return ball.dismissalType === 'retired_hurt' || ball.dismissalType === 'retired_out';
}

function isBowlerCreditWicket(ball: BallEvent): boolean {
  return (
    ball.isWicket &&
    ball.dismissalType !== 'run_out' &&
    !isRetirementDismissal(ball)
  );
}

function getCurrentPartnership(innings: InningsData): {
  runs: number;
  balls: number;
  prevRuns: number;
} {
  let runs = 0;
  let balls = 0;
  let lastBallRuns = 0;
  for (let i = innings.balls.length - 1; i >= 0; i--) {
    const b = innings.balls[i];
    if (b.isWicket && !isRetirementDismissal(b)) break;
    if (isRetirementDismissal(b)) continue;
    runs += b.totalRuns;
    if (b.extraType !== 'wide') balls += 1;
    if (i === innings.balls.length - 1) lastBallRuns = b.totalRuns;
  }
  return { runs, balls, prevRuns: Math.max(0, runs - lastBallRuns) };
}

function findLastBatterMilestone(
  strikerName: string,
  targetScore: 50 | 100,
  currentMatchId: string,
  currentInningsNumber: InningsNumber,
  nowMs: number,
  allMatches: CricketMatch[]
): { inningsSince: number; daysSince: number } | null {
  const normStriker = normalizeName(strikerName);
  const orderedMatches = [...allMatches].sort(
    (a, b) => (a.createdAtMs || a.updatedAtMs || 0) - (b.createdAtMs || b.updatedAtMs || 0)
  );

  const records: Array<{ runs: number; ts: number }> = [];
  for (const m of orderedMatches) {
    const ts = m.createdAtMs || m.updatedAtMs || nowMs;
    for (const { number, innings } of getAllInningsList(m)) {
      if (m.id === currentMatchId && number === currentInningsNumber) continue;
      const found = innings.batters.find((b) => normalizeName(b.name) === normStriker);
      if (!found || (found.balls === 0 && found.runs === 0 && !found.isOut)) continue;
      records.push({ runs: found.runs, ts });
    }
  }

  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].runs >= targetScore) {
      return {
        inningsSince: records.length - 1 - i,
        daysSince: daysBetween(records[i].ts, nowMs),
      };
    }
  }
  return null;
}

function findBadLastSpellVsOpponent(
  bowlerName: string,
  opponentTeam: string,
  currentMatchId: string,
  allMatches: CricketMatch[]
): { wickets: number; runs: number; overs: string; economy: string } | null {
  const normBowler = normalizeName(bowlerName);
  const normOpp = normalizeName(opponentTeam);

  const matchesVsOpp = [...allMatches]
    .filter((m) => m.id !== currentMatchId && m.status === 'completed')
    .sort((a, b) => (b.createdAtMs || b.updatedAtMs || 0) - (a.createdAtMs || a.updatedAtMs || 0));

  for (const m of matchesVsOpp) {
    for (const { innings } of getAllInningsList(m)) {
      if (normalizeName(innings.battingTeam) !== normOpp) continue;
      const found = innings.bowlers.find((bw) => normalizeName(bw.name) === normBowler);
      if (!found || found.legalBalls < 6) continue;
      const ecoVal = (found.runs / found.legalBalls) * 6;
      if (found.wickets === 0 || ecoVal >= 10) {
        return {
          wickets: found.wickets,
          runs: found.runs,
          overs: formatOvers(found.legalBalls),
          economy: calcEconomy(found.runs, found.legalBalls),
        };
      }
      return null;
    }
  }
  return null;
}

function findBatterVsBowlerQuirk(
  strikerName: string,
  bowlerName: string,
  allMatches: CricketMatch[]
): string | null {
  const normStriker = normalizeName(strikerName);
  const normBowler = normalizeName(bowlerName);
  let runs = 0;
  let balls = 0;
  let dismissals = 0;

  for (const m of allMatches) {
    for (const { innings } of getAllInningsList(m)) {
      const batterIds = new Set(
        innings.batters.filter((b) => normalizeName(b.name) === normStriker).map((b) => b.id)
      );
      const bowlerIds = new Set(
        innings.bowlers.filter((bw) => normalizeName(bw.name) === normBowler).map((bw) => bw.id)
      );
      if (batterIds.size === 0 || bowlerIds.size === 0) continue;

      for (const b of innings.balls) {
        if (!batterIds.has(b.strikerId) || !bowlerIds.has(b.bowlerId)) continue;
        if (b.extraType === 'wide' || isRetirementDismissal(b)) continue;
        balls += 1;
        runs += b.batsmanRuns;
        if (
          isBowlerCreditWicket(b) &&
          (!b.dismissedBatterId || batterIds.has(b.dismissedBatterId))
        ) {
          dismissals += 1;
        }
      }
    }
  }

  if (dismissals >= 2) {
    return `${bowlerName} has dismissed ${strikerName} ${dismissals} times across their recorded matchups (${runs} runs off ${balls} balls).`;
  }
  if (balls >= 12 && runs / balls >= 1.7) {
    return `${strikerName} enjoys facing ${bowlerName}: ${runs} runs off ${balls} balls without getting out cheaply (${dismissals} dismissal${dismissals === 1 ? '' : 's'}).`;
  }
  return null;
}

function getBatterDotBallCount(innings: InningsData, batterId: string): {
  dots: number;
  faced: number;
} {
  let dots = 0;
  let faced = 0;
  for (const b of innings.balls) {
    if (b.strikerId !== batterId || b.extraType === 'wide' || isRetirementDismissal(b)) continue;
    faced += 1;
    if (b.batsmanRuns === 0 && !b.isWicket) dots += 1;
  }
  return { dots, faced };
}

export function buildCommentaryPayload(
  match: CricketMatch,
  innings: InningsData,
  ball: BallEvent,
  allMatches: CricketMatch[]
): BuiltCommentaryPayload {
  const uniqueMatchesMap = new Map<string, CricketMatch>();
  allMatches.forEach((m) => uniqueMatchesMap.set(m.id, m));
  uniqueMatchesMap.set(match.id, match);
  const fullPool = Array.from(uniqueMatchesMap.values());

  const inningsNumber: InningsNumber = innings.inningsNumber ?? match.currentInnings;
  const nowMs = Date.now();
  const rawOversLimit = getOversLimitForInnings(match);
  const oversLimit = rawOversLimit ?? match.oversLimit ?? 20;
  const testMode = isTestMatch(match);
  const target = inningsNumber > 1 ? (getTargetScoreForInnings(match, inningsNumber) ?? null) : null;
  const runsNeeded = target != null ? Math.max(0, target - innings.runs) : null;
  const totalBallsLimit = testMode || rawOversLimit == null ? null : rawOversLimit * 6;
  const ballsRemaining =
    totalBallsLimit != null ? Math.max(0, totalBallsLimit - innings.legalBalls) : null;

  const striker = innings.batters.find((b) => b.id === ball.strikerId);
  const dismissedBatter = ball.dismissedBatterId
    ? innings.batters.find((b) => b.id === ball.dismissedBatterId)
    : undefined;
  const bowler = innings.bowlers.find((bw) => bw.id === ball.bowlerId);

  const strikerName = striker?.name ?? 'The batter';
  const bowlerName = bowler?.name ?? 'The bowler';

  const currentOverBalls = innings.balls.filter((b) => b.overNumber === ball.overNumber);
  const legalInThisOver = currentOverBalls.filter((b) => b.isLegal && !isRetirementDismissal(b)).length;
  const isOverComplete = ball.isLegal && !isRetirementDismissal(ball) && legalInThisOver === 6;
  const thisOverRuns = currentOverBalls.reduce((sum, b) => sum + b.totalRuns, 0);
  const isMaidenOver = isOverComplete && thisOverRuns === 0;

  const overDisplay = ball.isLegal
    ? `${ball.overNumber}.${ball.ballInOver}`
    : formatOvers(innings.legalBalls);

  const isBoundaryFour = ball.batsmanRuns === 4 && ball.extraType === 'none';
  const isBoundarySix = ball.batsmanRuns === 6 && ball.extraType === 'none';
  const isActualWicket = ball.isWicket && !isRetirementDismissal(ball);

  // Milestone flags
  const strikerRunsAfter = striker?.runs ?? 0;
  const strikerRunsBefore = Math.max(0, strikerRunsAfter - ball.batsmanRuns);
  const crossedFifty = strikerRunsBefore < 50 && strikerRunsAfter >= 50;
  const crossedHundred = strikerRunsBefore < 100 && strikerRunsAfter >= 100;
  const bowlerCredit = isBowlerCreditWicket(ball);
  const bowlerWicketsAfter = bowler?.wickets ?? 0;
  const threeForReached = bowlerCredit && bowlerWicketsAfter === 3;
  const fiveForReached = bowlerCredit && bowlerWicketsAfter === 5;
  const partnership = getCurrentPartnership(innings);
  const partnershipFifty = partnership.prevRuns < 50 && partnership.runs >= 50;
  const partnershipHundred = partnership.prevRuns < 100 && partnership.runs >= 100;

  const milestoneFacts: string[] = [];
  if (crossedHundred) {
    const prev100 = findLastBatterMilestone(strikerName, 100, match.id, inningsNumber, nowMs, fullPool);
    milestoneFacts.push(
      prev100 && prev100.inningsSince >= 2
        ? `${strikerName} just reached a century (${strikerRunsAfter} off ${striker?.balls ?? 0} balls) — their first 100 in ${prev100.inningsSince} innings and ${prev100.daysSince} days.`
        : `${strikerName} just brought up a century (${strikerRunsAfter} off ${striker?.balls ?? 0} balls).`
    );
  } else if (crossedFifty) {
    const prev50 = findLastBatterMilestone(strikerName, 50, match.id, inningsNumber, nowMs, fullPool);
    milestoneFacts.push(
      prev50 && prev50.inningsSince >= 2
        ? `${strikerName} just reached a fifty (${strikerRunsAfter} off ${striker?.balls ?? 0} balls) — their first 50+ score in ${prev50.inningsSince} innings and ${prev50.daysSince} days.`
        : `${strikerName} just reached a half-century (${strikerRunsAfter} off ${striker?.balls ?? 0} balls).`
    );
  }
  if (fiveForReached) {
    milestoneFacts.push(`${bowlerName} just claimed a 5-wicket haul (${bowler?.wickets}/${bowler?.runs} in ${formatOvers(bowler?.legalBalls ?? 0)} overs).`);
  } else if (threeForReached) {
    milestoneFacts.push(`${bowlerName} now has 3 wickets in this innings (${bowler?.wickets}/${bowler?.runs} in ${formatOvers(bowler?.legalBalls ?? 0)} overs).`);
  }
  if (partnershipHundred) {
    milestoneFacts.push(`The current partnership just crossed 100 runs (${partnership.runs} off ${partnership.balls} balls).`);
  } else if (partnershipFifty) {
    milestoneFacts.push(`The current partnership just crossed 50 runs (${partnership.runs} off ${partnership.balls} balls).`);
  }
  if (isMaidenOver) {
    milestoneFacts.push(`${bowlerName} just bowled a maiden over.`);
  }

  // Crucial / exciting match moments
  const crucialFacts: string[] = [];
  if (isActualWicket) {
    const outName = dismissedBatter?.name ?? strikerName;
    const outRuns = dismissedBatter?.runs ?? 0;
    const outBalls = dismissedBatter?.balls ?? 0;
    if (outRuns === 0 && outBalls <= 1) {
      crucialFacts.push(`${outName} is out for a golden duck (0 off ${outBalls} ball).`);
    } else if (outRuns === 0) {
      crucialFacts.push(`${outName} is out for a duck (0 off ${outBalls} balls).`);
    } else {
      crucialFacts.push(`${outName} departs for ${outRuns} (${outBalls} balls).`);
    }

    if (bowlerCredit) {
      const bowlerLegalPrev = innings.balls
        .filter((b) => b.bowlerId === ball.bowlerId && b.isLegal && !isRetirementDismissal(b))
        .slice(0, -1);
      const lastPrev = bowlerLegalPrev[bowlerLegalPrev.length - 1];
      if (lastPrev && isBowlerCreditWicket(lastPrev)) {
        const secondPrev = bowlerLegalPrev[bowlerLegalPrev.length - 2];
        if (secondPrev && isBowlerCreditWicket(secondPrev)) {
          crucialFacts.push(`${bowlerName} just completed a HAT-TRICK — 3 legal wickets in a row!`);
        } else {
          crucialFacts.push(`${bowlerName} has taken 2 wickets in 2 legal balls and is now on a hat-trick.`);
        }
      }
    }

    // Check collapse: 2+ wickets inside last 12 legal balls
    const lastTwelveLegal = innings.balls
      .filter((b) => b.isLegal && !isRetirementDismissal(b))
      .slice(-12);
    const recentWickets = lastTwelveLegal.filter((b) => b.isWicket && !isRetirementDismissal(b)).length;
    if (recentWickets >= 2) {
      crucialFacts.push(`${innings.bowlingTeam} have struck ${recentWickets} times in the last ${lastTwelveLegal.length} legal balls.`);
    }
  }

  if (runsNeeded != null && ballsRemaining != null && !testMode) {
    const rrr = ballsRemaining > 0 ? (runsNeeded / ballsRemaining) * 6 : 0;
    if (runsNeeded === 0) {
      crucialFacts.push(`${innings.battingTeam} just sealed the chase!`);
    } else if (runsNeeded <= 24 || ballsRemaining <= 12) {
      crucialFacts.push(`Tight finish: ${innings.battingTeam} need ${runsNeeded} runs from ${ballsRemaining} balls (RRR ${rrr.toFixed(2)}).`);
    } else if (rrr >= 11 && oversLimit >= 6 && (isBoundaryFour || isBoundarySix || isActualWicket)) {
      crucialFacts.push(`Equation pressure: ${runsNeeded} needed from ${ballsRemaining} balls (RRR ${rrr.toFixed(2)}).`);
    }
  }

  // Random / quirky verified observations (only surfaced when genuinely interesting!)
  const quirkyFacts: string[] = [];

  // 1. Bowler redemption after a rough past match against this exact opponent
  if (bowlerCredit) {
    const badPrev = findBadLastSpellVsOpponent(bowlerName, innings.battingTeam, match.id, fullPool);
    if (badPrev) {
      quirkyFacts.push(
        `Sweet comeback: last time ${bowlerName} bowled against ${innings.battingTeam}, they went for ${badPrev.runs} runs (${badPrev.wickets} wkts in ${badPrev.overs} ov, Econ ${badPrev.economy}).`
      );
    }
  }

  // 2. Team boundary drought (no 4s or 6s in >= 18 legal balls / 3 overs)
  if (!isBoundaryFour && !isBoundarySix) {
    const legalBallsList = innings.balls.filter((b) => b.isLegal && !isRetirementDismissal(b));
    let ballsSinceBoundary = 0;
    for (let i = legalBallsList.length - 1; i >= 0; i--) {
      if (legalBallsList[i].batsmanRuns === 4 || legalBallsList[i].batsmanRuns === 6) break;
      ballsSinceBoundary += 1;
    }
    if (ballsSinceBoundary >= 18 && ballsSinceBoundary % 6 === 0) {
      const droughtOvers = Math.floor(ballsSinceBoundary / 6);
      quirkyFacts.push(`No boundaries have been hit for ${droughtOvers} overs (${ballsSinceBoundary} legal balls).`);
    }
  } else {
    // Check if breaking a long boundary drought (18+ legal balls)
    const prevLegalBalls = innings.balls
      .filter((b) => b.isLegal && !isRetirementDismissal(b))
      .slice(0, -1);
    let droughtBefore = 0;
    for (let i = prevLegalBalls.length - 1; i >= 0; i--) {
      if (prevLegalBalls[i].batsmanRuns === 4 || prevLegalBalls[i].batsmanRuns === 6) break;
      droughtBefore += 1;
    }
    if (droughtBefore >= 18) {
      quirkyFacts.push(`That boundary snaps a drought of ${formatOvers(droughtBefore)} overs without a four or six.`);
    }
    // Back-to-back boundaries
    const prevBall = innings.balls[innings.balls.length - 2];
    if (prevBall && (prevBall.batsmanRuns === 4 || prevBall.batsmanRuns === 6) && prevBall.extraType === 'none') {
      quirkyFacts.push('Back-to-back boundaries!');
    }
  }

  // 3. Zero dot balls for striker in this innings (after facing 6+ balls)
  if (striker && !isActualWicket) {
    const { dots, faced } = getBatterDotBallCount(innings, striker.id);
    if (faced >= 6 && dots === 0 && (faced === 6 || faced % 4 === 0)) {
      quirkyFacts.push(`${strikerName} has faced ${faced} balls in this innings without a single dot ball.`);
    }
  }

  // 4. Batter running lots without hitting a boundary yet
  if (striker && striker.runs >= 20 && striker.fours === 0 && striker.sixes === 0 && striker.runs % 5 === 0) {
    quirkyFacts.push(`${strikerName} is on ${striker.runs} (${striker.balls}) with zero boundaries — pure hustle between the wickets.`);
  }

  // 5. Batter vs bowler matchup chirp (only when noteworthy and on wicket/boundary)
  if (isActualWicket || isBoundaryFour || isBoundarySix) {
    const h2hQuirk = findBatterVsBowlerQuirk(strikerName, bowlerName, fullPool);
    if (h2hQuirk) quirkyFacts.push(h2hQuirk);
  }

  // Assemble ONLY the relevant moment type & spotlights (keep routine balls stat-free!)
  let momentType: SelectiveCommentaryFacts['momentType'] = 'routine';
  let statSpotlights: string[] = [];

  if (milestoneFacts.length > 0) {
    momentType = 'milestone';
    statSpotlights = [...milestoneFacts, ...crucialFacts.slice(0, 1), ...quirkyFacts.slice(0, 1)].slice(0, 3);
  } else if (crucialFacts.length > 0) {
    momentType = 'crucial';
    statSpotlights = [...crucialFacts, ...quirkyFacts.slice(0, 1)].slice(0, 2);
  } else if (quirkyFacts.length > 0) {
    momentType = 'quirky';
    statSpotlights = quirkyFacts.slice(0, 1);
  }

  let eventType: CommentaryEventType = 'normal';
  if (milestoneFacts.length > 0) eventType = 'milestone';
  else if (isActualWicket) eventType = 'wicket';
  else if (isBoundaryFour || isBoundarySix) eventType = 'boundary';
  else if (ball.extraType !== 'none') eventType = 'extra';
  else if (ball.totalRuns === 0) eventType = 'dot';

  return {
    eventType,
    overDisplay,
    facts: {
      delivery: {
        overDisplay,
        outcomeLabel: ball.label,
        runsOffBat: ball.batsmanRuns,
        totalRunsOnBall: ball.totalRuns,
        extraType: ball.extraType,
        isWicket: isActualWicket,
        dismissalType: isActualWicket ? (ball.dismissalType ?? null) : null,
        fielderName: isActualWicket ? (ball.fielderName ?? null) : null,
        dismissedBatterName: isActualWicket ? (dismissedBatter?.name ?? strikerName) : null,
        isOverComplete,
      },
      matchNow: {
        format: testMode ? 'TEST' : match.format,
        battingTeam: innings.battingTeam,
        bowlingTeam: innings.bowlingTeam,
        score: `${innings.runs}/${innings.wickets}`,
        overs: formatOvers(innings.legalBalls),
        strikerName,
        bowlerName,
      },
      momentType,
      statSpotlights,
    },
  };
}
