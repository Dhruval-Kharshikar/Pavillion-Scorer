import {
  CricketMatch,
  InningsData,
  MvpAnalysisResult,
  MvpImpactFactor,
  MvpPlayerRow,
} from '../types/cricket';
import {
  calcEconomy,
  calcStrikeRate,
  formatOvers,
  getAllInningsList,
  isTestMatch,
} from './scoringEngine';

const MVP_CACHE_PREFIX = 'pavilion_mvp_ai_v1:';

function normKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function clampRating(value: number): number {
  const clamped = Math.max(2.0, Math.min(10.0, value));
  return Math.round(clamped * 10) / 10;
}

function resolveTeamSide(match: CricketMatch, teamName: string): 'A' | 'B' {
  const norm = normKey(teamName);
  if (norm === normKey(match.teamAName) || norm === normKey(match.teamAShort)) {
    return 'A';
  }
  return 'B';
}

function getWinningTeamName(match: CricketMatch): string | null {
  if (match.status !== 'completed') return null;
  if (
    match.matchOutcome === 'draw' ||
    match.matchOutcome === 'tie' ||
    match.matchOutcome === 'no_result' ||
    match.matchOutcome === 'abandoned'
  ) {
    return null;
  }
  const result = (match.resultText || '').trim().toLowerCase();
  const teamALower = match.teamAName.trim().toLowerCase();
  const teamBLower = match.teamBName.trim().toLowerCase();
  if (teamALower && result.startsWith(teamALower)) return match.teamAName;
  if (teamBLower && result.startsWith(teamBLower)) return match.teamBName;
  if (teamALower && result.includes(`${teamALower} won`)) return match.teamAName;
  if (teamBLower && result.includes(`${teamBLower} won`)) return match.teamBName;
  return null;
}

function matchesFielderName(fielderName: string, playerName: string): boolean {
  const f = normKey(fielderName);
  const p = normKey(playerName);
  if (!f || !p) return false;
  return f === p;
}

interface MutablePlayerAgg {
  key: string;
  name: string;
  teamName: string;
  teamShort: string;
  teamSide: 'A' | 'B';
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  batted: boolean;
  isOut: boolean;
  dismissals: number;
  notOuts: number;
  ducks: number;
  bowled: boolean;
  legalBalls: number;
  maidens: number;
  runsConceded: number;
  wickets: number;
  dotBalls: number;
  wides: number;
  noBalls: number;
  catches: number;
  runOuts: number;
  stumpings: number;
}

/**
 * Computes a deterministic football-style match rating out of 10.0 for every
 * player who batted, bowled, or contributed in the field across all innings.
 * Baseline is 6.0 (neutral). Good contributions push ratings toward 10.0;
 * costly spells, ducks, slow knocks, or excess extras pull ratings down.
 */
export function buildMvpPlayerRows(
  match: CricketMatch,
  aiAnalysis?: MvpAnalysisResult | null
): MvpPlayerRow[] {
  const inningsList = getAllInningsList(match);
  const testMode = isTestMatch(match);
  const winningTeam = getWinningTeamName(match);

  // Match-wide reference run rate so strike rate / economy scale across formats
  let matchTotalRuns = 0;
  let matchTotalLegalBalls = 0;
  for (const { innings } of inningsList) {
    matchTotalRuns += innings.runs;
    matchTotalLegalBalls += innings.legalBalls;
  }
  const parRunRate =
    matchTotalLegalBalls >= 12
      ? Math.max(testMode ? 2.5 : 4.5, (matchTotalRuns / matchTotalLegalBalls) * 6)
      : testMode
        ? 3.2
        : match.format === 'T10'
          ? 9.5
          : match.format === 'T20'
            ? 8.0
            : 5.5;
  const parStrikeRate = (parRunRate / 6) * 100;

  const players = new Map<string, MutablePlayerAgg>();

  const getOrCreate = (teamName: string, name: string): MutablePlayerAgg => {
    const side = resolveTeamSide(match, teamName);
    const canonicalTeamName = side === 'A' ? match.teamAName : match.teamBName;
    const teamShort = side === 'A' ? match.teamAShort : match.teamBShort;
    const key = `${side}:${normKey(name)}`;
    let entry = players.get(key);
    if (!entry) {
      entry = {
        key,
        name: name.trim(),
        teamName: canonicalTeamName,
        teamShort,
        teamSide: side,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        batted: false,
        isOut: false,
        dismissals: 0,
        notOuts: 0,
        ducks: 0,
        bowled: false,
        legalBalls: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        dotBalls: 0,
        wides: 0,
        noBalls: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
      };
      players.set(key, entry);
    }
    return entry;
  };

  // First pass: batting & bowling stats from every innings
  for (const { innings } of inningsList) {
    for (const bat of innings.batters) {
      const participated =
        bat.balls > 0 ||
        bat.runs > 0 ||
        bat.isOut ||
        bat.id === innings.strikerId ||
        bat.id === innings.nonStrikerId;
      if (!participated || !bat.name.trim()) continue;
      const p = getOrCreate(innings.battingTeam, bat.name);
      p.batted = true;
      p.runs += bat.runs;
      p.balls += bat.balls;
      p.fours += bat.fours;
      p.sixes += bat.sixes;
      if (bat.isOut) {
        p.isOut = true;
        p.dismissals += 1;
        if (
          bat.runs === 0 &&
          !(bat.dismissalText || '').toLowerCase().includes('retired hurt')
        ) {
          p.ducks += 1;
        }
      } else if (bat.balls > 0 || bat.runs > 0) {
        p.notOuts += 1;
      }
    }

    // Track dot balls per bowler from innings.balls
    const bowlerDots = new Map<string, number>();
    for (const ball of innings.balls) {
      if (
        ball.isLegal &&
        ball.totalRuns === 0 &&
        ball.extraType === 'none' &&
        !ball.isWicket
      ) {
        bowlerDots.set(ball.bowlerId, (bowlerDots.get(ball.bowlerId) ?? 0) + 1);
      }
    }

    for (const bw of innings.bowlers) {
      const participated = bw.legalBalls > 0 || bw.runs > 0 || bw.wickets > 0 || bw.wides > 0 || bw.noBalls > 0;
      if (!participated || !bw.name.trim()) continue;
      const p = getOrCreate(innings.bowlingTeam, bw.name);
      p.bowled = true;
      p.legalBalls += bw.legalBalls;
      p.maidens += bw.maidens;
      p.runsConceded += bw.runs;
      p.wickets += bw.wickets;
      p.wides += bw.wides;
      p.noBalls += bw.noBalls;
      p.dotBalls += bowlerDots.get(bw.id) ?? 0;
    }

    // Fielding contributions credited to bowlingTeam players
    for (const ball of innings.balls) {
      if (!ball.isWicket || !ball.fielderName?.trim()) continue;
      const fielderName = ball.fielderName.trim();
      // Match existing player name case-insensitively to avoid duplicates
      let existingName = fielderName;
      for (const existing of players.values()) {
        if (
          existing.teamSide === resolveTeamSide(match, innings.bowlingTeam) &&
          matchesFielderName(fielderName, existing.name)
        ) {
          existingName = existing.name;
          break;
        }
      }
      const p = getOrCreate(innings.bowlingTeam, existingName);
      if (ball.dismissalType === 'caught') {
        p.catches += 1;
      } else if (ball.dismissalType === 'run_out') {
        p.runOuts += 1;
      } else if (ball.dismissalType === 'stumped') {
        p.stumpings += 1;
      }
    }
  }

  const aiByKey = new Map<string, { aiRating: number; verdict: string }>();
  if (aiAnalysis?.ratings) {
    for (const r of aiAnalysis.ratings) {
      aiByKey.set(r.key, { aiRating: r.aiRating, verdict: r.verdict });
    }
  }

  const rows: MvpPlayerRow[] = [];

  for (const p of players.values()) {
    let score = 6.0;
    const factors: MvpImpactFactor[] = [];

    const addFactor = (label: string, rawDelta: number) => {
      const delta = Math.round(rawDelta * 100) / 100;
      if (Math.abs(delta) < 0.05) return;
      score += delta;
      factors.push({ label, delta });
    };

    // --- Batting Impact ---
    if (p.batted) {
      const runDivisor = testMode ? 32 : match.format === 'T10' ? 18 : 24;
      if (p.runs > 0) {
        addFactor(`${p.runs} run${p.runs === 1 ? '' : 's'}`, Math.min(2.6, p.runs / runDivisor));
      }

      // Milestones bonus
      if (p.runs >= 100) {
        addFactor('Century milestone', 0.85);
      } else if (p.runs >= 50) {
        addFactor('Half-century milestone', 0.45);
      }

      // Boundary power bonus
      const boundaryBonus = p.sixes * 0.14 + p.fours * 0.06;
      if (boundaryBonus >= 0.12) {
        addFactor(
          `${p.fours}×4, ${p.sixes}×6`,
          Math.min(0.65, boundaryBonus)
        );
      }

      // Strike rate bonus / penalty relative to match par
      const minBallsForSr = testMode ? 20 : match.format === 'T10' ? 5 : 8;
      if (p.balls >= minBallsForSr) {
        const sr = (p.runs / p.balls) * 100;
        const srDiff = (sr - parStrikeRate) / (testMode ? 60 : 85);
        const srImpact = Math.max(-0.95, Math.min(0.85, srDiff));
        if (srImpact >= 0.1) {
          addFactor(`High SR (${Math.round(sr)})`, srImpact);
        } else if (srImpact <= -0.1) {
          addFactor(`Slow SR (${Math.round(sr)})`, srImpact);
        }
      }

      // Duck penalty (more painful on golden/0-run dismissals)
      if (p.ducks > 0) {
        addFactor(p.ducks > 1 ? `${p.ducks} ducks` : 'Dismissed for a duck', -0.75 * p.ducks);
      } else if (p.dismissals > 0 && p.runs < 10 && p.balls >= 6) {
        addFactor('Low score dismissal', -0.35);
      }

      // Not-out bonus for staying till end with meaningful contribution
      if (p.notOuts > 0 && p.runs >= 15) {
        addFactor('Unbeaten finish', 0.2);
      }
    }

    // --- Bowling Impact ---
    if (p.bowled) {
      if (p.wickets > 0) {
        addFactor(
          `${p.wickets} wicket${p.wickets === 1 ? '' : 's'}`,
          Math.min(2.7, p.wickets * (testMode ? 0.65 : 0.72))
        );
        if (p.wickets >= 5) {
          addFactor('5-wicket haul', 0.75);
        } else if (p.wickets >= 3) {
          addFactor('3+ wicket spell', 0.35);
        }
      }

      if (p.maidens > 0) {
        addFactor(
          `${p.maidens} maiden${p.maidens === 1 ? '' : 's'}`,
          Math.min(0.6, p.maidens * 0.28)
        );
      }

      // Economy bonus/penalty vs match par
      const minBallsForEcon = testMode ? 12 : 6;
      if (p.legalBalls >= minBallsForEcon) {
        const econ = (p.runsConceded / p.legalBalls) * 6;
        const econDiff = (parRunRate - econ) / (testMode ? 2.4 : 3.2);
        const econImpact = Math.max(-1.3, Math.min(0.95, econDiff));
        if (econImpact >= 0.12) {
          addFactor(`Tight econ (${econ.toFixed(1)})`, econImpact);
        } else if (econImpact <= -0.12) {
          addFactor(`Costly econ (${econ.toFixed(1)})`, econImpact);
        }
      }

      // Dot ball pressure bonus
      if (p.legalBalls >= 6) {
        const dotPct = p.dotBalls / p.legalBalls;
        if (dotPct >= 0.45) {
          addFactor(`${p.dotBalls} dot balls`, Math.min(0.45, (dotPct - 0.3) * 0.8));
        }
      }

      // Wicketless spell slight penalty if bowled meaningful overs
      if (p.wickets === 0 && p.legalBalls >= (testMode ? 24 : 12)) {
        addFactor('Wicketless spell', -0.25);
      }

      // Extras discipline penalty
      const extraBalls = p.wides + p.noBalls;
      if (extraBalls >= 2) {
        addFactor(`${extraBalls} wides/no-balls`, -Math.min(0.75, (extraBalls - 1) * 0.14));
      }
    }

    // --- Fielding Impact ---
    if (p.catches > 0) {
      addFactor(`${p.catches} catch${p.catches === 1 ? '' : 'es'}`, Math.min(1.05, p.catches * 0.35));
    }
    if (p.runOuts > 0) {
      addFactor(`${p.runOuts} run-out${p.runOuts === 1 ? '' : 's'}`, Math.min(1.2, p.runOuts * 0.45));
    }
    if (p.stumpings > 0) {
      addFactor(`${p.stumpings} stumping${p.stumpings === 1 ? '' : 's'}`, Math.min(1.0, p.stumpings * 0.4));
    }

    // --- All-rounder synergy ---
    if (p.batted && p.bowled && p.runs >= 15 && p.wickets >= 1) {
      addFactor('All-round impact', 0.25);
    }

    // --- Match Winner subtle boost ---
    if (winningTeam && normKey(winningTeam) === normKey(p.teamName)) {
      addFactor('Winning side bonus', 0.15);
    }

    const baseRating = clampRating(score);
    const aiMatch = aiByKey.get(p.key);
    const finalRating = aiMatch ? clampRating(aiMatch.aiRating) : baseRating;

    // Sort factors by absolute magnitude descending for crisp UI display
    factors.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    rows.push({
      key: p.key,
      name: p.name,
      teamName: p.teamName,
      teamShort: p.teamShort,
      teamSide: p.teamSide,
      runs: p.runs,
      balls: p.balls,
      fours: p.fours,
      sixes: p.sixes,
      batted: p.batted,
      isOut: p.isOut,
      notOuts: p.notOuts,
      ducks: p.ducks,
      strikeRate: calcStrikeRate(p.runs, p.balls),
      bowled: p.bowled,
      legalBalls: p.legalBalls,
      overs: formatOvers(p.legalBalls),
      maidens: p.maidens,
      runsConceded: p.runsConceded,
      wickets: p.wickets,
      economy: calcEconomy(p.runsConceded, p.legalBalls),
      dotBalls: p.dotBalls,
      wides: p.wides,
      noBalls: p.noBalls,
      catches: p.catches,
      runOuts: p.runOuts,
      stumpings: p.stumpings,
      baseRating,
      rating: finalRating,
      aiRating: aiMatch?.aiRating,
      verdict: aiMatch?.verdict,
      factors,
    });
  }

  // Sort by rating desc, then runs+wickets*20 desc
  rows.sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating;
    const impactA = a.runs + a.wickets * 20 + (a.catches + a.runOuts + a.stumpings) * 10;
    const impactB = b.runs + b.wickets * 20 + (b.catches + b.runOuts + b.stumpings) * 10;
    return impactB - impactA;
  });

  return rows;
}

export function getMvpCacheSignature(match: CricketMatch): string {
  const inningsList = getAllInningsList(match);
  const totalBalls = inningsList.reduce((acc, i) => acc + i.innings.legalBalls, 0);
  const totalWickets = inningsList.reduce((acc, i) => acc + i.innings.wickets, 0);
  const totalRuns = inningsList.reduce((acc, i) => acc + i.innings.runs, 0);
  return `${match.status}:${totalRuns}:${totalWickets}:${totalBalls}`;
}

export function buildMvpApiPayload(match: CricketMatch, rows: MvpPlayerRow[]) {
  const inningsList = getAllInningsList(match);
  const summarizeInnings = (inn: InningsData) =>
    `${inn.battingTeam} ${inn.runs}/${inn.wickets} (${formatOvers(inn.legalBalls)} ov)`;

  return {
    matchContext: {
      title: match.title,
      format: match.format,
      oversLimit: isTestMatch(match) ? 'Test' : match.oversLimit,
      status: match.status,
      resultText: match.resultText || 'Match in progress',
      teamA: match.teamAName,
      teamB: match.teamBName,
      inningsScores: inningsList.map((i) => summarizeInnings(i.innings)),
    },
    players: rows.map((r) => ({
      key: r.key,
      name: r.name,
      team: r.teamName,
      bat: r.batted
        ? `${r.runs}(${r.balls}), ${r.fours}x4, ${r.sixes}x6, SR ${r.strikeRate}${r.ducks > 0 ? ', duck' : ''}${r.notOuts > 0 ? ', not out' : ''}`
        : 'DNB',
      bowl: r.bowled
        ? `${r.wickets}-${r.runsConceded} (${r.overs} ov, ${r.maidens}m), Ec ${r.economy}, ${r.dotBalls} dots, ${r.wides}wd/${r.noBalls}nb`
        : 'DNB',
      field:
        r.catches + r.runOuts + r.stumpings > 0
          ? `${r.catches}c, ${r.runOuts}ro, ${r.stumpings}st`
          : 'none',
      baseRating: r.baseRating,
    })),
  };
}

export function loadCachedMvpAnalysis(matchId: string): MvpAnalysisResult | null {
  try {
    const raw = window.localStorage.getItem(`${MVP_CACHE_PREFIX}${matchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MvpAnalysisResult;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.ratings)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedMvpAnalysis(matchId: string, result: MvpAnalysisResult): void {
  try {
    window.localStorage.setItem(`${MVP_CACHE_PREFIX}${matchId}`, JSON.stringify(result));
  } catch {
    // Ignore storage quota errors
  }
}
