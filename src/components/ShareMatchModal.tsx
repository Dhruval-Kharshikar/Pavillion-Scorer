import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Copy, Eye, Globe, Lock, LogIn, Share2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { CricketMatch } from '../types/cricket';
import {
  formatInningsScore,
  formatOvers,
  getAllInningsList,
  getFormatDisplayLabel,
  isTestMatch,
} from '../utils/scoringEngine';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface ShareMatchModalProps {
  isOpen: boolean;
  user: User | null;
  isSpectatorMode?: boolean;
  match: CricketMatch | null;
  isUpdating: boolean;
  errorMessage: string | null;
  onToggleShare: (match: CricketMatch, enable: boolean) => Promise<void>;
  onPreviewSpectator: (matchId: string) => void;
  onOpenAuth: () => void;
  onClose: () => void;
}

export function buildLiveShareUrl(matchId: string): string {
  if (typeof window === 'undefined') return `?live=${encodeURIComponent(matchId)}`;
  return `${window.location.origin}${window.location.pathname}?live=${encodeURIComponent(matchId)}`;
}

function buildMatchShareMessage(match: CricketMatch, shareUrl: string): string {
  const inningsList = getAllInningsList(match);
  const scoresText = inningsList
    .map(({ innings: inn }) => `${inn.battingTeam} ${formatInningsScore(match, inn)} (${formatOvers(inn.legalBalls)} ov)`)
    .join(' | ');
  const summary = match.resultText ? `${match.resultText}` : scoresText;
  const dayInfo = isTestMatch(match) ? ` [Day ${match.currentDay ?? 1}]` : '';
  return `${match.title}${dayInfo} — ${summary}\nView live score & scorecard: ${shareUrl}`;
}

export function ShareMatchModal({
  isOpen,
  user,
  isSpectatorMode = false,
  match,
  isUpdating,
  errorMessage,
  onToggleShare,
  onPreviewSpectator,
  onOpenAuth,
  onClose,
}: ShareMatchModalProps) {
  const [copied, setCopied] = useState(false);
  const [instagramHint, setInstagramHint] = useState(false);

  useBodyScrollLock(isOpen && Boolean(match));

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setInstagramHint(false);
    }
  }, [isOpen, match?.id]);

  if (!isOpen || !match) return null;

  const shareUrl = buildLiveShareUrl(match.id);
  const shareMessage = buildMatchShareMessage(match, shareUrl);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
  const isShared = Boolean(match.isShared);
  const canSharePublicly = isSpectatorMode || isShared;

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const input = document.getElementById('live-share-url-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        return true;
      }
      return false;
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    if (!isSpectatorMode && user && !isShared) {
      await onToggleShare(match, true);
    }
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setInstagramHint(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleInstagramShare = async () => {
    if (!isSpectatorMode && user && !isShared) {
      await onToggleShare(match, true);
    }
    await copyToClipboard(shareMessage);
    setCopied(false);
    setInstagramHint(true);
    window.setTimeout(() => setInstagramHint(false), 4500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-match-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 bg-slate-50 dark:bg-[#0D2144] border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-5 h-5 text-blue-600 dark:text-blue-200 shrink-0" />
            <div className="min-w-0">
              <h2 id="share-match-title" className="font-display text-base sm:text-lg font-bold truncate text-slate-900 dark:text-white">
                Share Match
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-blue-200 mt-0.5 truncate">
                Copy link or share directly to WhatsApp &amp; Instagram.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share match modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 dark:text-blue-100 dark:hover:text-white dark:hover:bg-white/15 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Selected Match Summary */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-[#070E20] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-bold text-[#0A1D3D] dark:text-white truncate">
                {match.title}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {getFormatDisplayLabel(isTestMatch(match) ? 'TEST' : match.format)} |{' '}
                {isTestMatch(match)
                  ? `Day ${match.currentDay ?? 1} of ${match.testConfig?.totalDays ?? 5}`
                  : `${match.oversLimit} Ov`}
                {match.status === 'in_progress' ? ' | Live' : ''}
              </p>
            </div>
            {(isSpectatorMode || user) && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border shrink-0 ${
                  canSharePublicly
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/70'
                    : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                {canSharePublicly ? (
                  <>
                    <Globe className="w-3 h-3" />
                    <span>{isUpdating ? 'Syncing...' : 'Public'}</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>{isUpdating ? 'Enabling...' : 'Private'}</span>
                  </>
                )}
              </span>
            )}
          </div>

          {!isSpectatorMode && !user ? (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with Google to generate a live read-only match link you can copy or share directly on WhatsApp and Instagram.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="w-full min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : (
            <>
              {errorMessage && (
                <p className="text-xs font-medium text-red-700 dark:text-red-400">
                  {errorMessage}
                </p>
              )}

              {/* Share Link Input + Copy Button */}
              <div className="space-y-1.5">
                <label
                  htmlFor="live-share-url-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Match Link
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
                    disabled={isUpdating}
                    onClick={handleCopy}
                    className="min-h-[38px] px-3.5 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>

              {/* Direct Social Share Buttons: WhatsApp & Instagram */}
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (!isSpectatorMode && user && !isShared) {
                      void onToggleShare(match, true);
                    }
                  }}
                  className="min-h-[44px] px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.76 14.08c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38.2 0 .4.01.57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.18.3.8 1.32 1.71 2.14 1.18 1.05 2.17 1.38 2.47 1.53.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.07.13.07.72-.17 1.4Z" />
                  </svg>
                  <span>WhatsApp</span>
                </a>

                <a
                  href="https://www.instagram.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void handleInstagramShare()}
                  className="min-h-[44px] px-3.5 py-2.5 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>Instagram</span>
                </a>
              </div>

              {instagramHint && (
                <p className="text-[11px] sm:text-xs font-medium text-pink-700 dark:text-pink-300 bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800/70 rounded-xl px-3 py-2">
                  Match link &amp; score copied! Paste it into your Instagram DM or Story link sticker.
                </p>
              )}

              {/* Secondary Controls */}
              {!isSpectatorMode && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  {canSharePublicly ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPreviewSpectator(match.id);
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview Spectator View</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => void onToggleShare(match, false)}
                        className="font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 transition-colors disabled:opacity-50"
                      >
                        {isUpdating ? 'Updating...' : 'Make Private'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => void onToggleShare(match, true)}
                      className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 transition-colors disabled:opacity-50"
                    >
                      {isUpdating ? 'Enabling public link...' : 'Enable public link'}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
