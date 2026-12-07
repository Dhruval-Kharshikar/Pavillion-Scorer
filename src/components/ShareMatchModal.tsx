import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Copy, Eye, Globe, Lock, LogIn, Share2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch } from '../types/cricket';

interface ShareMatchModalProps {
  isOpen: boolean;
  user: User | null;
  isSpectatorMode?: boolean;
  match: CricketMatch | null;
  availableMatches: CricketMatch[];
  isUpdating: boolean;
  errorMessage: string | null;
  onSelectMatch: (matchId: string) => void;
  onToggleShare: (match: CricketMatch, enable: boolean) => Promise<void>;
  onPreviewSpectator: (matchId: string) => void;
  onOpenAuth: () => void;
  onNewMatch: () => void;
  onClose: () => void;
}

export function buildLiveShareUrl(matchId: string): string {
  if (typeof window === 'undefined') return `?live=${encodeURIComponent(matchId)}`;
  return `${window.location.origin}${window.location.pathname}?live=${encodeURIComponent(matchId)}`;
}

export function ShareMatchModal({
  isOpen,
  user,
  isSpectatorMode = false,
  match,
  availableMatches,
  isUpdating,
  errorMessage,
  onSelectMatch,
  onToggleShare,
  onPreviewSpectator,
  onOpenAuth,
  onNewMatch,
  onClose,
}: ShareMatchModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) setCopied(false);
  }, [isOpen, match?.id]);

  if (!isOpen) return null;

  const shareUrl = match ? buildLiveShareUrl(match.id) : '';
  const isShared = Boolean(match?.isShared);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const input = document.getElementById('live-share-url-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    }
  };

  const handleEnableAndCopy = async () => {
    if (!match) return;
    await onToggleShare(match, true);
    try {
      await navigator.clipboard.writeText(buildLiveShareUrl(match.id));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure; link box is immediately visible
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-match-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 bg-[#0A1D3D] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-5 h-5 text-blue-200 shrink-0" />
            <div className="min-w-0">
              <h2 id="share-match-title" className="font-display text-lg font-bold truncate">
                Live Match Sharing
              </h2>
              <p className="text-xs text-blue-200 mt-0.5 truncate">
                Anyone with the link can view Live Score &amp; Scorecard (read-only).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close live share modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-blue-100 hover:text-white hover:bg-white/15 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {isSpectatorMode && match ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sharing live read-only view for
                </p>
                <p className="font-display text-base font-bold text-[#0A1D3D] dark:text-white mt-0.5">
                  {match.title}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="live-share-url-input"
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-[#070E20] text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[38px] px-3.5 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          ) : !user ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with Google to sync your match to the cloud and generate a live read-only link anyone can watch from any device.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="w-full min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : !match ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                No match is selected yet. Start a new match or open one from Live Matches or Match History to share it live.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNewMatch();
                }}
                className="w-full min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors"
              >
                Start a New Match
              </button>
            </div>
          ) : (
            <>
              {availableMatches.length > 1 && (
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Select Match to Share
                  <select
                    value={match.id}
                    onChange={(e) => onSelectMatch(e.target.value)}
                    disabled={isUpdating}
                    className="mt-1.5 w-full px-3 py-2 text-sm bg-white dark:bg-[#070E20] text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-800 dark:focus:border-blue-500"
                  >
                    {availableMatches.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} · {item.status === 'completed' ? 'Completed' : 'Ongoing'}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                    {match.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {match.format === 'CUSTOM' ? 'Custom' : match.format} ·{' '}
                    {match.status === 'completed' ? 'Completed' : 'Ongoing'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border shrink-0 ${
                    isShared
                      ? 'bg-lime-50 text-lime-800 border-lime-300 dark:bg-lime-950/50 dark:text-lime-300 dark:border-lime-700/70'
                      : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                  }`}
                >
                  {isShared ? (
                    <>
                      <Globe className="w-3 h-3" />
                      <span>Public</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" />
                      <span>Private</span>
                    </>
                  )}
                </span>
              </div>

              {errorMessage && (
                <p className="text-xs font-medium text-red-700 dark:text-red-400">
                  {errorMessage}
                </p>
              )}

              {isShared ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="live-share-url-input"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Read-Only Spectator Link
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="live-share-url-input"
                        type="text"
                        readOnly
                        value={shareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-[#070E20] text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="min-h-[38px] px-3.5 py-2 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPreviewSpectator(match.id);
                      }}
                      className="min-h-[42px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 hover:text-[#0A1D3D] dark:hover:bg-blue-900/60 dark:hover:text-blue-100 text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview Spectator View</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => void onToggleShare(match, false)}
                      className="min-h-[42px] px-3.5 py-2 bg-white dark:bg-[#070E20] border border-slate-300 dark:border-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-300 dark:hover:bg-red-950/50 dark:hover:text-red-300 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {isUpdating ? 'Updating...' : 'Stop Sharing'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Spectators will see live ball-by-ball score updates and the full scorecard without any ability to edit scores or players.
                  </p>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => void handleEnableAndCopy()}
                    className="w-full min-h-[44px] px-5 py-2.5 bg-[#0A1D3D] hover:bg-[#143366] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>
                      {isUpdating ? 'Enabling Live Share...' : 'Enable Live Share & Copy Link'}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
