import { useEffect, useState } from 'react';
import { User as UserIcon } from 'lucide-react';
import { getUserInitials } from '../utils/profilePresets';

interface UserAvatarProps {
  src?: string | null;
  name?: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
  guestFallback?: boolean;
}

export function UserAvatar({
  src,
  name = 'Scorer',
  sizeClass = 'w-9 h-9',
  textClass = 'text-xs',
  className = '',
  guestFallback = false,
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={`${name} profile photo`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-display font-bold select-none ${
        guestFallback
          ? 'bg-white/15 text-white border border-white/30'
          : 'bg-amber-400 text-slate-950'
      } ${textClass} ${className}`}
    >
      {guestFallback ? (
        <UserIcon className="w-[55%] h-[55%]" />
      ) : (
        getUserInitials(name)
      )}
    </div>
  );
}
