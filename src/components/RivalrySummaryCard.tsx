import { CricketMatch, MatchFormat, Rivalry } from '../types/cricket';
import { getAllInningsList, getTeamTotalRuns, isTestMatch } from '../utils/scoringEngine';

export type RivalryFormatFilter = 'ALL' | Exclude<MatchFormat, 'ODI'>;

export interface RivalryHeadToHeadStats {
  encounters: CricketMatch[];
  totalPlayed: number;
  completedCount: number;
  winsA: number;
  winsB: number;
  ties: number;
  highA: number;
  highB: number;
}

export function getRivalryHeadToHead(
  rivalry: Rivalry,
  matches: CricketMatch[],
  formatFilter: RivalryFormatFilter = 'ALL'
): RivalryHeadToHeadStats {
  const tA = rivalry.teamA.toLowerCase();
  const tB = rivalry.teamB.toLowerCase();

  const encounters = matches
    .filter((m) => {
      if (formatFilter !== 'ALL') {
        const resolved: MatchFormat = isTestMatch(m) ? 'TEST' : m.format;
        if (resolved !== formatFilter) return false;
      }
      const mA = m.teamAName.toLowerCase();
      const mB = m.teamBName.toLowerCase();
      return (mA === tA && mB === tB) || (mA === tB && mB === tA);
    })
    .sort((a, b) => (b.createdAtMs || b.updatedAtMs) - (a.createdAtMs || a.updatedAtMs));

  let winsA = 0;
  let winsB = 0;
  let ties = 0;
  let highA = 0;
  let highB = 0;

  encounters.forEach((m) => {
    if (m.status !== 'completed') return;

    getAllInningsList(m).forEach(({ innings }) => {
      const team = innings.battingTeam.toLowerCase();
      if (team === tA) highA = Math.max(highA, innings.runs);
      if (team === tB) highB = Math.max(highB, innings.runs);
    });

    if (m.matchOutcome === 'draw' || m.matchOutcome === 'tie') {
      ties++;
      return;
    }
    if (m.matchOutcome === 'no_result' || m.matchOutcome === 'abandoned' || !m.innings2) {
      return;
    }

    const totalA = getTeamTotalRuns(m, rivalry.teamA);
    const totalB = getTeamTotalRuns(m, rivalry.teamB);
    if (totalA > totalB) winsA++;
    else if (totalB > totalA) winsB++;
    else ties++;
  });

  return {
    encounters,
    totalPlayed: encounters.length,
    completedCount: winsA + winsB + ties,
    winsA,
    winsB,
    ties,
    highA,
    highB,
  };
}

interface RivalrySummaryCardProps {
  teamA: string;
  teamB: string;
  stats: Pick<
    RivalryHeadToHeadStats,
    'completedCount' | 'winsA' | 'winsB' | 'ties' | 'highA' | 'highB'
  >;
  emptyMessage?: string;
  size?: 'compact' | 'default';
}

export function RivalrySummaryCard({
  teamA,
  teamB,
  stats,
  emptyMessage = 'No completed matches recorded yet between these teams.',
  size = 'compact',
}: RivalrySummaryCardProps) {
  const isDefault = size === 'default';
  const winPctA =
    stats.completedCount > 0 ? Math.round((stats.winsA / stats.completedCount) * 100) : 0;
  const winPctB =
    stats.completedCount > 0 ? Math.round((stats.winsB / stats.completedCount) * 100) : 0;

  return (
    <div
      className={`bg-blue-50/50 dark:bg-[#07132B] border border-blue-100 dark:border-blue-900/50 rounded-xl ${
        isDefault ? 'p-3.5 sm:p-5 space-y-3' : 'p-3 sm:p-4 space-y-2.5 sm:space-y-3'
      }`}
    >
      <div className={`grid grid-cols-2 ${isDefault ? 'gap-3 sm:gap-6' : 'gap-3 sm:gap-4'}`}>
        <div className="space-y-0.5 sm:space-y-1">
          <p
            className={`font-display font-bold text-[#0A1D3D] dark:text-white truncate ${
              isDefault ? 'text-sm sm:text-lg' : 'text-xs sm:text-base'
            }`}
          >
            {teamA}
          </p>
          <p
            className={`font-mono font-black text-blue-700 dark:text-blue-400 tabular-nums ${
              isDefault ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
            }`}
          >
            {stats.winsA}{' '}
            <span className={`${isDefault ? 'text-xs' : 'text-[11px] sm:text-xs'} font-normal text-slate-500`}>
              wins
            </span>
          </p>
          <p className={`${isDefault ? 'text-[11px]' : 'text-[10px] sm:text-[11px]'} text-slate-500 font-mono`}>
            High: {stats.highA || '—'}
          </p>
        </div>

        <div className="space-y-0.5 sm:space-y-1 text-right">
          <p
            className={`font-display font-bold text-[#0A1D3D] dark:text-white truncate ${
              isDefault ? 'text-sm sm:text-lg' : 'text-xs sm:text-base'
            }`}
          >
            {teamB}
          </p>
          <p
            className={`font-mono font-black text-orange-600 dark:text-orange-400 tabular-nums ${
              isDefault ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
            }`}
          >
            {stats.winsB}{' '}
            <span className={`${isDefault ? 'text-xs' : 'text-[11px] sm:text-xs'} font-normal text-slate-500`}>
              wins
            </span>
          </p>
          <p className={`${isDefault ? 'text-[11px]' : 'text-[10px] sm:text-[11px]'} text-slate-500 font-mono`}>
            High: {stats.highB || '—'}
          </p>
        </div>
      </div>

      {stats.completedCount > 0 ? (
        <div className={isDefault ? 'space-y-1.5' : 'space-y-1'}>
          <div
            className={`${
              isDefault ? 'h-3' : 'h-2.5'
            } w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex`}
          >
            <div
              style={{ width: `${winPctA}%` }}
              className="bg-blue-600 dark:bg-blue-500 transition-all duration-300"
              title={`${teamA}: ${winPctA}%`}
            />
            <div
              style={{ width: `${winPctB}%` }}
              className="bg-orange-500 dark:bg-orange-400 transition-all duration-300"
              title={`${teamB}: ${winPctB}%`}
            />
          </div>
          <div className={`flex justify-between font-mono ${isDefault ? 'text-[11px]' : 'text-[10px]'}`}>
            <span className="font-semibold text-blue-700 dark:text-blue-400">{winPctA}%</span>
            {stats.ties > 0 && (
              <span className="text-slate-500 dark:text-slate-400">
                {stats.ties} tie{stats.ties > 1 ? 's' : ''}
              </span>
            )}
            <span className="font-semibold text-orange-600 dark:text-orange-400">{winPctB}%</span>
          </div>
        </div>
      ) : (
        <p
          className={`${
            isDefault ? 'text-xs text-slate-500 dark:text-slate-400' : 'text-[11px] text-slate-400 dark:text-slate-500'
          } text-center`}
        >
          {emptyMessage}
        </p>
      )}
    </div>
  );
}
