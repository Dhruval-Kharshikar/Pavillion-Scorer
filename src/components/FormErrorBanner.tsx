import { useEffect, useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';

interface FormErrorBannerProps {
  message: string | null;
  shakeKey?: number;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function FormErrorBanner({
  message,
  shakeKey = 0,
  onDismiss,
  actionLabel,
  onAction,
  compact = false,
}: FormErrorBannerProps) {
  const bannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = bannerRef.current;
    if (!el || !message || typeof el.animate !== 'function') return;

    const anim = el.animate(
      [
        { transform: 'translateX(0px)' },
        { transform: 'translateX(-10px)' },
        { transform: 'translateX(10px)' },
        { transform: 'translateX(-7px)' },
        { transform: 'translateX(7px)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(0px)' },
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)',
      }
    );

    return () => {
      anim.cancel();
    };
  }, [message, shakeKey]);

  if (!message) return null;

  return (
    <div
      ref={bannerRef}
      role="alert"
      aria-live="assertive"
      className={`flex items-center justify-between gap-2.5 rounded-xl border border-red-300 dark:border-red-700/80 bg-red-50 dark:bg-red-950/70 text-red-800 dark:text-red-100 shadow-sm transition-colors hover:border-red-400 dark:hover:border-red-600 ${
        compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-red-100 dark:bg-red-900/70 text-red-700 dark:text-red-200 shrink-0">
          <AlertCircle className="w-3.5 h-3.5" />
        </span>
        <span className="font-medium leading-snug">{message}</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-600 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
          >
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/70 hover:text-red-900 dark:hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
