import React from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallBannerProps {
  variant?: 'header-button' | 'sidebar' | 'ios-banner';
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  variant = 'ios-banner',
}) => {
  const { canInstallAndroid, showIosHint, promptInstall, dismissIosHint } = usePWAInstall();

  if (variant === 'header-button') {
    if (!canInstallAndroid) return null;
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-[#8CC63F] hover:bg-[#6AAE1F] text-white text-xs font-bold shadow-xs transition shrink-0 whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Install Aplikasi</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  if (variant === 'sidebar') {
    if (!canInstallAndroid) return null;
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-[#3E1252] bg-white hover:bg-[#F7F9F2] rounded-xl shadow-xs transition"
      >
        <Download className="w-3.5 h-3.5 text-[#6AAE1F]" />
        <span>Install Aplikasi</span>
      </button>
    );
  }

  if (!showIosHint) return null;

  return (
    <div
      role="status"
      className="mx-3.5 sm:mx-6 mt-3 flex items-center justify-between gap-2.5 rounded-xl border border-[#5E217A]/25 bg-white px-3.5 py-2.5 shadow-xs text-xs text-slate-800"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#5E217A]/10 text-[#5E217A] shrink-0">
          <Share className="w-3.5 h-3.5" />
        </span>
        <p className="leading-snug">
          Pasang di iPhone: <strong className="text-[#3E1252]">Safari &gt; Share &gt; Add to Home Screen</strong>
        </p>
      </div>
      <button
        type="button"
        onClick={dismissIosHint}
        aria-label="Tutup petunjuk install"
        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
