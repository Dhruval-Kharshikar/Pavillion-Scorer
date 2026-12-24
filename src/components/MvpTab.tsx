import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Crown,
  Loader2,
  Lock,
  RotateCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { CricketMatch, MvpAnalysisResult, MvpPlayerRow } from '../types/cricket';
import {
  buildMvpApiPayload,
  buildMvpPlayerRows,
  getMvpCacheSignature,
  loadCachedMvpAnalysis,
  saveCachedMvpAnalysis,
} from '../utils/mvpEngine';
import { saveMatchMvpSnapshot, subscribeMatchMvpSnapshot } from '../services/mvpService';
import { setMatchAiEnabledInFirestore } from '../services/matchService';
import { getAuthorizedJsonHeaders, useSubscriptionAccess } from '../utils/admin';

interface MvpTabProps {
  match: CricketMatch;
  readOnly?: boolean;
  isSharedView?: boolean;
  isPartnerView?: boolean;
  onOpenSubscription?: () => void;
}

function getRatingBadgeClass(rating: number): string {
  if (rating >= 9.0) return 'bg-emerald-700 text-white shadow-xs';
  if (rating >= 8.0) return 'bg-emerald-600 text-white shadow-xs';
  if (rating >= 7.0) return 'bg-lime-600 text-white shadow-xs';
  if (rating >= 6.0) return 'bg-sky-600 text-white shadow-xs';
  if (rating >= 5.0) return 'bg-amber-500 text-slate-950 shadow-xs';
  return 'bg-red-600 text-white shadow-xs';
}

function getRatingLabel(rating: number): string {
  if (rating >= 9.0) return 'Masterclass';
  if (rating >= 8.0) return 'Outstanding';
  if (rating >= 7.0) return 'Strong';
  if (rating >= 6.0) return 'Solid';
  if (rating >= 5.0) return 'Below Par';
  return 'Tough Game';
}

function formatDelta(delta: number): string {
  const rounded = delta.toFixed(2).replace(/\.?0+$/, '');
  return delta > 0 ? `+${rounded}` : rounded;
}

function formatFieldingSummary(row: MvpPlayerRow): string {
  const parts: string[] = [];
  if (row.catches > 0) parts.push(`${row.catches}c`);
  if (row.runOuts > 0) parts.push(`${row.runOuts}ro`);
  if (row.stumpings > 0) parts.push(`${row.stumpings}st`);
  return parts.length > 0 ? parts.join(' ') : '—';
}

export function MvpTab({
  match,
  readOnly = false,
  isSharedView = false,
  isPartnerView = false,
  onOpenSubscription,
}: MvpTabProps) {
  const { user, isPro } = useSubscriptionAccess();
  const isSpectatorView = !isPartnerView && Boolean(readOnly || isSharedView);
  const isMatchAiEnabled = Boolean(match.aiEnabled);
  const isCloudMatch = match.ownerId !== 'local' && Boolean(match.ownerId);
  const canReadCloudMvp = isPro || (isSpectatorView && isMatchAiEnabled);
  const canRunAi = isPro;
  const signature = useMemo(() => getMvpCacheSignature(match), [match]);

  const [localAnalysis, setLocalAnalysis] = useState<MvpAnalysisResult | null>(() => {
    const cached = loadCachedMvpAnalysis(match.id);
    return cached && cached.signature === getMvpCacheSignature(match) ? cached : null;
  });
  const [cloudAnalysis, setCloudAnalysis] = useState<MvpAnalysisResult | null>(null);
  const [cloudSnapshotReady, setCloudSnapshotReady] = useState<boolean>(() => !isCloudMatch);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const autoRequestedSigRef = useRef<string | null>(null);

  const matchingCloudAnalysis =
    cloudAnalysis && cloudAnalysis.signature === signature ? cloudAnalysis : null;
  const matchingLocalAnalysis =
    localAnalysis && localAnalysis.signature === signature ? localAnalysis : null;
  const aiAnalysis = isPro
    ? matchingCloudAnalysis ?? matchingLocalAnalysis
    : isSpectatorView && isMatchAiEnabled
      ? matchingCloudAnalysis ?? cloudAnalysis
      : null;

  const canViewAiMvp =
    isPro || (isSpectatorView && (isMatchAiEnabled || Boolean(cloudAnalysis)));

  // Split-second clear peek on initial navigation when locked, then smoothly blur into lock state
  const [isBlurred, setIsBlurred] = useState(false);

  useEffect(() => {
    if (!canViewAiMvp) {
      const timer = setTimeout(() => {
        setIsBlurred(true);
      }, 750);
      return () => clearTimeout(timer);
    } else {
      setIsBlurred(false);
    }
  }, [canViewAiMvp]);

  // Subscribe to synced Firestore AI MVP snapshot for Pro/Admin users or non-partner spectators on a Pro match
  useEffect(() => {
    if (!isCloudMatch || !canReadCloudMvp) {
      setCloudAnalysis(null);
      setCloudSnapshotReady(true);
      return;
    }
    setCloudSnapshotReady(false);
    const unsub = subscribeMatchMvpSnapshot(
      match.id,
      (snapshot) => {
        setCloudAnalysis(snapshot);
        setCloudSnapshotReady(true);
      },
      () => {
        setCloudSnapshotReady(true);
      }
    );
    return () => unsub();
  }, [match.id, isCloudMatch, canReadCloudMvp]);

  // Sync local cached analysis when switching matches
  useEffect(() => {
    setError(null);
    setExpandedKey(null);
    const cached = loadCachedMvpAnalysis(match.id);
    if (cached && cached.signature === signature) {
      setLocalAnalysis(cached);
    } else {
      setLocalAnalysis(null);
    }
  }, [match.id, signature]);

  const baseRows = useMemo(() => buildMvpPlayerRows(match, null), [match]);
  const rows = useMemo(() => buildMvpPlayerRows(match, aiAnalysis), [match, aiAnalysis]);

  const mvpRow = useMemo(() => {
    if (rows.length === 0) return null;
    if (aiAnalysis?.mvpKey) {
      const matched = rows.find((r) => r.key === aiAnalysis.mvpKey);
      if (matched) return matched;
    }
    return rows[0];
  }, [rows, aiAnalysis]);

  const runAiEvaluation = useCallback(async () => {
    if (inFlightRef.current || baseRows.length === 0) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const payload = buildMvpApiPayload(match, baseRows);
      const authHeaders = await getAuthorizedJsonHeaders();
      const bodyStr = JSON.stringify(payload);
      let response: Response;
      try {
        response = await fetch('/api/mvp', {
          method: 'POST',
          headers: authHeaders,
          body: bodyStr,
        });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
        response = await fetch('/api/mvp', {
          method: 'POST',
          headers: authHeaders,
          body: bodyStr,
        });
      }

      const rawText = await response.text();
      let data: {
        mvpKey?: string;
        mvpName?: string;
        mvpReason?: string;
        ratings?: Array<{ key: string; aiRating: number; verdict: string }>;
        error?: string;
      } = {};
      let isJson = false;
      if (rawText) {
        try {
          const parsed = JSON.parse(rawText) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            data = parsed as typeof data;
            isJson = true;
          }
        } catch {
          isJson = false;
        }
      }

      if (!response.ok || !Array.isArray(data.ratings)) {
        if (data.error) {
          throw new Error(data.error);
        }
        const snippet = !isJson
          ? rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
          : '';
        throw new Error(
          `AI MVP request failed (HTTP ${response.status}${snippet ? `: ${snippet}` : ''}).`
        );
      }

      const result: MvpAnalysisResult = {
        mvpKey: data.mvpKey || baseRows[0].key,
        mvpName: data.mvpName || baseRows[0].name,
        mvpReason: data.mvpReason || '',
        ratings: data.ratings,
        generatedAtMs: Date.now(),
        signature,
      };
      saveCachedMvpAnalysis(match.id, result);
      setLocalAnalysis(result);

      if (
        isCloudMatch &&
        user &&
        (match.ownerId === user.uid || (!readOnly && match.status !== 'completed'))
      ) {
        void saveMatchMvpSnapshot(match.id, match.ownerId, result)
          .then(() => {
            setCloudAnalysis(result);
          })
          .catch(() => undefined);

        if (match.ownerId === user.uid && match.aiEnabled !== true) {
          void setMatchAiEnabledInFirestore(match.id, true).catch(() => undefined);
        }
      }
    } catch (err) {
      const rawMsg =
        err instanceof Error
          ? err.message
          : 'Unable to generate AI MVP ratings right now. Tap Refresh AI to retry.';
      const isNetworkFailure = /failed to fetch|networkerror|load failed/i.test(rawMsg);
      setError(
        isNetworkFailure
          ? typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'You appear to be offline. Reconnect to the internet and tap Retry.'
            : 'Could not reach the AI server (connection dropped or page loaded from an old redirected domain). Reload on pavilion-scorer.vercel.app and tap Retry.'
          : rawMsg
      );
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [match, baseRows, signature, isCloudMatch, user, readOnly]);

  // Auto-run once per uncached match state for the match's Pro scorer (after checking Firestore snapshot)
  useEffect(() => {
    if (readOnly || !canRunAi || !cloudSnapshotReady || baseRows.length === 0) return;
    if (aiAnalysis && aiAnalysis.signature === signature) return;
    const key = `${match.id}:${signature}`;
    if (autoRequestedSigRef.current === key) return;
    autoRequestedSigRef.current = key;
    void runAiEvaluation();
  }, [
    readOnly,
    canRunAi,
    cloudSnapshotReady,
    match.id,
    signature,
    baseRows.length,
    aiAnalysis,
    runAiEvaluation,
  ]);

  const hasAiRatings = Boolean(aiAnalysis);

  if (rows.length === 0) {
    return (
      <div className="w-full md:max-w-7xl md:mx-auto md:px-6">
        <section className="w-full bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 md:rounded-2xl overflow-hidden shadow-xs">
          <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="font-display text-base sm:text-lg font-bold">
              Match MVP &amp; Player Ratings
            </h3>
          </div>
          <div className="px-4 sm:px-5 py-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Bowl the first delivery to start tracking live player ratings out of 10.
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="w-full relative">
      <div
        className={`w-full space-y-4 transition-all duration-700 ease-out ${
          !canViewAiMvp && isBlurred ? 'filter blur-md select-none pointer-events-none' : ''
        }`}
      >
        <div className="w-full md:max-w-7xl md:mx-auto md:px-6 space-y-4">
          {/* Section 1: AI Match MVP Spotlight */}
          <section
            aria-label="Match MVP Spotlight"
            className="w-full bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 md:rounded-2xl overflow-hidden shadow-xs"
          >
          <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h3 className="font-display text-base sm:text-lg font-bold truncate">
                Match MVP
              </h3>
              {loading && (
                <Loader2
                  aria-label="Evaluating MVP ratings"
                  className="w-3.5 h-3.5 text-blue-700 dark:text-sky-300 animate-spin shrink-0"
                />
              )}
            </div>

            {canRunAi ? (
              <button
                type="button"
                onClick={() => void runAiEvaluation()}
                disabled={loading}
                className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : hasAiRatings ? (
                  <RotateCw className="w-3 h-3" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{loading ? 'Analyzing...' : hasAiRatings ? 'Refresh AI' : 'AI Analyze'}</span>
              </button>
            ) : !canViewAiMvp && !readOnly && onOpenSubscription ? (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 transition-all whitespace-nowrap shrink-0 shadow-xs active:scale-95"
              >
                <Sparkles className="w-3 h-3 text-slate-950" />
                <span>AI Verdicts (Pro)</span>
              </button>
            ) : !canViewAiMvp && !readOnly ? (
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                AI analysis: Pro only
              </span>
            ) : null}
          </div>

          {error && (
            <div
              role="alert"
              className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 bg-red-50/85 dark:bg-red-950/35 border-b border-red-200/80 dark:border-red-900/60 text-xs text-red-800 dark:text-red-200"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <p className="leading-snug">{error}</p>
              </div>
              {canRunAi && (
                <button
                  type="button"
                  onClick={() => void runAiEvaluation()}
                  className="h-7 px-2.5 rounded-lg bg-white dark:bg-red-900/50 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-100 font-semibold text-[11px] whitespace-nowrap shrink-0"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {mvpRow && (
            <div
              className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 ${
                mvpRow.teamSide === 'A'
                  ? 'bg-blue-50/75 dark:bg-blue-950/45 border-l-blue-600'
                  : 'bg-orange-50/75 dark:bg-orange-950/40 border-l-orange-500'
              }`}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                    {mvpRow.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold tracking-wide ${
                      mvpRow.teamSide === 'A'
                        ? 'bg-blue-600 text-white'
                        : 'bg-orange-500 text-white'
                    }`}
                  >
                    {mvpRow.teamName}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {match.status === 'completed' ? 'Player of the Match' : 'Live MVP Leader'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-700 dark:text-slate-200 tabular-nums">
                  {mvpRow.batted && (
                    <span>
                      Bat: <strong className="text-slate-900 dark:text-white">{mvpRow.runs}({mvpRow.balls})</strong>{' '}
                      SR {mvpRow.strikeRate}
                    </span>
                  )}
                  {mvpRow.bowled && (
                    <span>
                      Bowl:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {mvpRow.wickets}-{mvpRow.runsConceded}
                      </strong>{' '}
                      ({mvpRow.overs} ov, Ec {mvpRow.economy})
                    </span>
                  )}
                  {mvpRow.catches + mvpRow.runOuts + mvpRow.stumpings > 0 && (
                    <span>
                      Field: <strong className="text-slate-900 dark:text-white">{formatFieldingSummary(mvpRow)}</strong>
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
                  {hasAiRatings && aiAnalysis?.mvpReason
                    ? aiAnalysis.mvpReason
                    : mvpRow.verdict ||
                      `Top match impact score (${mvpRow.rating.toFixed(1)}/10 — ${getRatingLabel(
                        mvpRow.rating
                      )}) across batting, bowling, and fielding.`}
                </p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                <div
                  className={`inline-flex items-baseline gap-0.5 px-3.5 py-2 rounded-2xl font-mono tabular-nums ${getRatingBadgeClass(
                    mvpRow.rating
                  )}`}
                >
                  <span className="text-2xl sm:text-3xl font-extrabold leading-none">
                    {mvpRow.rating.toFixed(1)}
                  </span>
                  <span className="text-xs font-semibold opacity-85">/10</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {getRatingLabel(mvpRow.rating)}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Section 2: Full Match Player Ratings Table (Team A = Blue, Team B = Orange) */}
        <section
          aria-label="MVP Player Ratings Table"
          className="w-full bg-white dark:bg-[#0D2144] border-y md:border border-blue-200/80 dark:border-slate-800 md:rounded-2xl overflow-hidden shadow-xs"
        >
          <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-sky-200/90 dark:bg-[#070E20] border-b border-sky-300/90 dark:border-slate-800 text-slate-900 dark:text-white flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base sm:text-lg font-bold">
              Player Ratings ({rows.length})
            </h3>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-800 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-sm bg-blue-600 border border-blue-700/60"
                />
                <span className="truncate max-w-[110px] sm:max-w-none">{match.teamAName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-sm bg-orange-500 border border-orange-600/60"
                />
                <span className="truncate max-w-[110px] sm:max-w-none">{match.teamBName}</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0A1735] text-[10px] sm:text-xs text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 pl-3 pr-1 sm:px-4 text-left font-medium w-7">#</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-left font-medium">Player</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-right font-medium">Bat</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-right font-medium">Bowl</th>
                  <th className="hidden sm:table-cell py-2.5 px-3 text-right font-medium">
                    Field
                  </th>
                  <th className="py-2.5 pl-1.5 pr-3 sm:px-4 text-right font-medium">
                    Rating
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/80 dark:divide-slate-900/70">
                {rows.map((row, idx) => {
                  const isTeamA = row.teamSide === 'A';
                  const isExpanded = expandedKey === row.key;
                  const rowBgClass = isTeamA
                    ? 'bg-blue-100/80 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/55 border-l-4 border-l-blue-600'
                    : 'bg-orange-100/80 hover:bg-orange-100 dark:bg-orange-950/55 dark:hover:bg-orange-900/50 border-l-4 border-l-orange-500';
                  const detailBgClass = isTeamA
                    ? 'bg-blue-50/90 dark:bg-[#0B1B3A] border-l-4 border-l-blue-600'
                    : 'bg-orange-50/90 dark:bg-[#27160B] border-l-4 border-l-orange-500';

                  return (
                    <Fragment key={row.key}>
                      <tr
                        onClick={() => setExpandedKey(isExpanded ? null : row.key)}
                        className={`cursor-pointer transition-colors ${rowBgClass}`}
                      >
                        <td className="py-2 sm:py-2.5 pl-3 pr-1 sm:px-4 font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums align-middle">
                          {idx + 1}
                        </td>
                        <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 align-middle min-w-[115px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {row.name}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[10px] leading-tight mt-0.5 text-slate-600 dark:text-slate-300">
                            <span className="font-semibold">{row.teamShort}</span>
                            {row.verdict && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[170px] sm:max-w-none">
                                  {row.verdict}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100 whitespace-nowrap align-middle">
                          {row.batted ? (
                            <div>
                              <span className="font-semibold">
                                {row.runs}({row.balls})
                              </span>
                              <div className="hidden sm:block text-[10px] text-slate-600 dark:text-slate-300">
                                SR {row.strikeRate}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 sm:py-2.5 px-1.5 sm:px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100 whitespace-nowrap align-middle">
                          {row.bowled ? (
                            <div>
                              <span className="font-semibold">
                                {row.wickets}-{row.runsConceded}
                              </span>
                              <div className="hidden sm:block text-[10px] text-slate-600 dark:text-slate-300">
                                {row.overs} ov · Ec {row.economy}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">—</span>
                          )}
                        </td>
                        <td className="hidden sm:table-cell py-2 sm:py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap align-middle">
                          {formatFieldingSummary(row)}
                        </td>
                        <td className="py-2 sm:py-2.5 pl-1.5 pr-3 sm:px-4 text-right whitespace-nowrap align-middle">
                          <span
                            className={`inline-flex items-center justify-center min-w-[44px] sm:min-w-[52px] h-7 sm:h-8 px-2 rounded-full font-mono text-xs sm:text-sm font-extrabold tabular-nums ${getRatingBadgeClass(
                              row.rating
                            )}`}
                          >
                            {row.rating.toFixed(1)}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className={detailBgClass}>
                          <td colSpan={6} className="px-4 sm:px-5 py-2.5 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-700 dark:text-slate-200 mr-1">
                                Rating Impact (base 6.0):
                              </span>
                              {row.factors.length === 0 ? (
                                <span className="text-slate-500 dark:text-slate-400">
                                  Neutral match contribution
                                </span>
                              ) : (
                                row.factors.map((f, fIdx) => (
                                  <span
                                    key={`${row.key}-f-${fIdx}`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums ${
                                      f.delta > 0
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                        : 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'
                                    }`}
                                  >
                                    <span className="font-sans">{f.label}</span>
                                    <span>{formatDelta(f.delta)}</span>
                                  </span>
                                ))
                              )}
                              {row.aiRating != null && (
                                <span className="ml-auto font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                  {getRatingLabel(row.rating)} · AI adjusted from {row.baseRating.toFixed(1)}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 sm:px-5 py-2 bg-slate-50/90 dark:bg-[#0A1735] border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>Tap any player row to see what boosted or lowered their rating.</span>
            <span className="font-mono tabular-nums">
              {hasAiRatings ? 'AI-evaluated ratings' : 'Live stat-based ratings'}
            </span>
          </div>
        </section>
      </div>
    </div>

    {/* Big "Subscribe to Unlock" Division overlay when locked after split-second peek */}
    {!canViewAiMvp && isBlurred && (
      <div className="absolute inset-0 z-30 flex items-start justify-center p-4 bg-slate-950/20 dark:bg-slate-950/40 backdrop-blur-xs transition-opacity duration-500">
        <div className="sticky top-24 my-auto max-w-md w-full bg-white/95 dark:bg-[#0A1735]/95 backdrop-blur-md border-2 border-amber-400 dark:border-amber-500/70 rounded-2xl shadow-2xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center mx-auto shadow-md">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-extrabold text-[11px] uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Pavilion Pro Feature
            </span>
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0A1D3D] dark:text-white tracking-tight">
              Subscribe to Unlock
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
              {isPartnerView
                ? 'Partner co-scoring is free, while AI Match MVP & player ratings require your own Pavilion Pro subscription (even when the match host has Pro).'
                : isSpectatorView
                  ? 'AI Match MVP isn’t enabled on this shared match yet. Subscribe to Pavilion Pro to unlock AI MVP spotlights, player ratings out of 10.0, and deep verdicts on your matches.'
                  : 'Unlock football-style AI Match MVP spotlight, player ratings out of 10.0, and deep performance verdicts.'}
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenSubscription}
              className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Crown className="w-4 h-4 text-slate-950" />
              <span>Start Autopay — ₹149/mo</span>
            </button>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Auto-renews · Cancel anytime · AI Live Commentary included
            </p>
          </div>
        </div>
      </div>
    )}
  </div>
);
}
