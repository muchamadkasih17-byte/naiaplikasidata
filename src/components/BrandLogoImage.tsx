import React, { useEffect, useMemo, useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import { resolvePhotoCandidates } from '../utils/helpers';

interface BrandLogoImageProps {
  logo?: string | null;
  alt?: string;
  wrapperClassName?: string;
  fallbackWrapperClassName?: string;
  iconClassName?: string;
  imgClassName?: string;
}

export const BrandLogoImage: React.FC<BrandLogoImageProps> = ({
  logo,
  alt = 'Logo Yayasan Rehabilitasi Nawasena Arsa Indonesia',
  wrapperClassName = 'w-11 h-11 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-sm shrink-0 overflow-hidden',
  fallbackWrapperClassName = 'w-11 h-11 rounded-xl bg-gradient-to-br from-nawasena-600 to-emerald-700 flex items-center justify-center text-white shadow-md shrink-0',
  iconClassName = 'w-6 h-6',
  imgClassName = 'w-full h-full object-contain',
}) => {
  const candidates = useMemo(() => resolvePhotoCandidates(logo), [logo]);
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidates]);

  const currentUrl = candidates[candidateIdx] ?? null;

  if (!currentUrl) {
    return (
      <div className={fallbackWrapperClassName}>
        <HeartHandshake className={iconClassName} />
      </div>
    );
  }

  return (
    <div className={wrapperClassName}>
      <img
        src={currentUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setCandidateIdx((prev) => prev + 1)}
        className={imgClassName}
      />
    </div>
  );
};
