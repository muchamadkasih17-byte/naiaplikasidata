import React, { useEffect, useMemo, useState } from 'react';
import { getInitials, resolvePhotoCandidates } from '../utils/helpers';

interface ClientAvatarProps {
  foto?: unknown;
  name?: unknown;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClientAvatarProps['size']>, string> = {
  sm: 'w-10 h-10 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-base',
  xl: 'w-24 h-24 text-xl',
};

export const ClientAvatar: React.FC<ClientAvatarProps> = ({
  foto,
  name,
  size = 'md',
  className = '',
}) => {
  const candidates = useMemo(() => resolvePhotoCandidates(foto), [foto]);
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidates]);

  const currentUrl = candidates[candidateIdx] ?? null;
  const initials = getInitials(name);
  const sizeCls = SIZE_CLASSES[size];

  if (!currentUrl) {
    return (
      <div
        aria-label={`Inisial ${String(name || 'Klien')}`}
        className={`${sizeCls} ${className} shrink-0 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 font-semibold flex items-center justify-center select-none tracking-tight`}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`${sizeCls} ${className} shrink-0 rounded-xl overflow-hidden bg-slate-100 border border-slate-200`}
    >
      <img
        src={currentUrl}
        alt={`Foto ${String(name || 'Klien')}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setCandidateIdx((prev) => prev + 1)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};
