import React, { useEffect, useMemo, useState } from 'react';
import { resolvePhotoCandidates } from '../utils/helpers';

export const DEFAULT_NAI_LOGO_SRC = '/assets/aistudio/image_980b5141.png';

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
  alt = 'Logo NAI - Yayasan Rehabilitasi Nawasena Arsa Indonesia',
  wrapperClassName = 'h-10 w-auto max-w-[110px] rounded-lg bg-white border border-slate-200 px-1.5 py-1 flex items-center justify-center shadow-xs shrink-0 overflow-hidden',
  imgClassName = 'h-full w-auto object-contain',
}) => {
  const candidates = useMemo(() => {
    const custom = resolvePhotoCandidates(logo);
    if (!custom.includes(DEFAULT_NAI_LOGO_SRC)) {
      return [...custom, DEFAULT_NAI_LOGO_SRC];
    }
    return custom;
  }, [logo]);

  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidates]);

  const currentUrl = candidates[candidateIdx] ?? DEFAULT_NAI_LOGO_SRC;

  return (
    <div className={wrapperClassName}>
      <img
        src={currentUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          if (candidateIdx < candidates.length - 1) {
            setCandidateIdx((prev) => prev + 1);
          }
        }}
        className={imgClassName}
      />
    </div>
  );
};
