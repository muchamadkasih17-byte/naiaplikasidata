import React, { useEffect, useMemo, useState } from 'react';
import { getStaffInitials, resolvePhotoCandidates } from '../utils/helpers';

interface StaffAvatarProps {
  foto?: string | null;
  name: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export const StaffAvatar: React.FC<StaffAvatarProps> = ({
  foto,
  name,
  sizeClass = 'w-10 h-10',
  textClass = 'text-xs',
  className = '',
}) => {
  const candidates = useMemo(() => resolvePhotoCandidates(foto), [foto]);
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidates]);

  const currentUrl = candidates[candidateIdx] ?? null;
  const initials = getStaffInitials(name);

  if (!currentUrl) {
    return (
      <span
        aria-label={`Inisial ${name || 'Pegawai'}`}
        className={`${sizeClass} ${textClass} ${className} rounded-full bg-gradient-to-br from-nawasena-600 to-emerald-700 text-white font-bold flex items-center justify-center shrink-0 select-none`}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={currentUrl}
      alt={`Foto profil ${name || 'Pegawai'}`}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setCandidateIdx((prev) => prev + 1)}
      className={`${sizeClass} ${className} rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0`}
    />
  );
};
