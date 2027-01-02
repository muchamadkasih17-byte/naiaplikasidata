import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallBannerProps {
  variant?: 'header-button' | 'sidebar' | 'ios-banner' | 'login-card' | 'settings-section';
}

type GuideTab = 'android' | 'ios';

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  variant = 'ios-banner',
}) => {
  const {
    isInstalled,
    isIos,
    isIosChrome,
    isInAppBrowser,
    canInstallAndroid,
    showIosHint,
    promptInstall,
    dismissIosHint,
  } = usePWAInstall();

  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<GuideTab>(() => (isIos ? 'ios' : 'android'));
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setActiveTab(isIos ? 'ios' : 'android');
  }, [isIos]);

  const openGuide = (tab?: GuideTab) => {
    setActiveTab(tab ?? (isIos ? 'ios' : 'android'));
    setShowGuide(true);
  };

  const handleInstallAction = async () => {
    if (canInstallAndroid) {
      const accepted = await promptInstall();
      if (!accepted) {
        openGuide('android');
      }
      return;
    }
    openGuide(isIos ? 'ios' : 'android');
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // Abaikan jika clipboard tidak diizinkan
    }
  };

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 backdrop-blur-[2px]"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-[#F7F9F2]">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="Ikon NAI Rehab"
                    className="w-10 h-10 rounded-xl border border-slate-200 bg-white object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <h2
                      id="pwa-guide-title"
                      className="text-sm font-extrabold text-[#3E1252] leading-tight"
                    >
                      Pasang NAI Rehab di HP
                    </h2>
                    <p className="text-[11px] text-slate-600 leading-tight mt-0.5">
                      Tampil layar penuh &amp; tetap aman saat offline
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Tutup panduan install"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 overflow-y-auto">
                {isInAppBrowser && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <p className="leading-snug">
                        Anda membuka dari browser dalam aplikasi (seperti WhatsApp/Instagram).
                        Ketuk menu titik tiga (<strong>⋮</strong>) lalu pilih{' '}
                        <strong>Buka di Chrome</strong> (Android) atau{' '}
                        <strong>Buka di Safari</strong> (iPhone) agar aplikasi bisa dipasang.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-[11px] hover:bg-amber-100 transition"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Link Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Link Aplikasi</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Tabs Android / iPhone */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab('android')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
                      activeTab === 'android'
                        ? 'bg-white text-[#3E1252] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Android
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ios')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
                      activeTab === 'ios'
                        ? 'bg-white text-[#3E1252] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    iPhone / iPad
                  </button>
                </div>

                {activeTab === 'android' ? (
                  <div className="space-y-3">
                    {canInstallAndroid && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await promptInstall();
                          if (ok) setShowGuide(false);
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#8CC63F] hover:bg-[#6AAE1F] text-white text-sm font-extrabold shadow-sm transition min-h-[44px]"
                      >
                        <Download className="w-4 h-4" />
                        <span>Install Sekarang di Android</span>
                      </button>
                    )}

                    <ol className="space-y-2.5 text-xs text-slate-700">
                      <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-full bg-[#8CC63F] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                          1
                        </span>
                        <span className="leading-relaxed">
                          Buka link aplikasi di browser <strong>Google Chrome</strong> (atau
                          Samsung Internet / Edge).
                        </span>
                      </li>
                      <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-full bg-[#8CC63F] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                          2
                        </span>
                        <span className="leading-relaxed">
                          Ketuk ikon menu{' '}
                          <MoreVertical className="inline w-3.5 h-3.5 text-slate-700 align-text-bottom" />{' '}
                          di pojok kanan atas browser.
                        </span>
                      </li>
                      <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-full bg-[#8CC63F] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                          3
                        </span>
                        <span className="leading-relaxed">
                          Pilih <strong>&ldquo;Install aplikasi&rdquo;</strong> atau{' '}
                          <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong>, lalu ketuk{' '}
                          <strong>Install</strong>.
                        </span>
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {isIosChrome && (
                      <p className="text-[11px] text-[#5E217A] bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 leading-snug">
                        Disarankan membuka lewat <strong>Safari</strong> agar pemasangan di iPhone
                        paling stabil (atau gunakan tombol Share di pojok kanan atas Chrome).
                      </p>
                    )}

                    <ol className="space-y-2.5 text-xs text-slate-700">
                      <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-full bg-[#5E217A] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                          1
                        </span>
                        <span className="leading-relaxed">
                          Buka link aplikasi ini menggunakan browser <strong>Safari</strong> di
                          iPhone / iPad.
                        </span>
                      </li>
                      <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-full bg-[#5E217A] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                          2
                        </span>
                        <span className="leading-relaxed">
                          Ketuk tombol <strong>Bagikan / Share</strong>{' '}
                          <Share className="inline w-3.5 h-3.5 text-[#5E217A] align-text-bottom" />{' '}
                          di bagian bawah (atau kanan atas pada iPad).
                        </span>
                      </li>
                      <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <span className="w-6 h-6 rounded-full bg-[#5E217A] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                          3
                        </span>
                        <span className="leading-relaxed">
                          Gulir ke bawah lalu pilih{' '}
                          <strong>&ldquo;Tambah ke Layar Utama / Add to Home Screen&rdquo;</strong>{' '}
                          <PlusSquare className="inline w-3.5 h-3.5 text-[#5E217A] align-text-bottom" />
                          , kemudian ketuk <strong>Tambah / Add</strong>.
                        </span>
                      </li>
                    </ol>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Link Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Link</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#5E217A] hover:bg-[#3E1252] transition"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'settings-section') {
    return (
      <>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F7F9F2] border border-[#8CC63F]/40 text-[#5E217A] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pasang Aplikasi di HP Android &amp; iPhone
              </h3>
              {isInstalled ? (
                <p className="text-xs text-emerald-700 font-semibold mt-0.5 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Aplikasi sudah terpasang di perangkat ini.</span>
                </p>
              ) : (
                <p className="text-xs text-slate-500 mt-0.5">
                  Unduh NAI Rehab ke layar utama HP agar lebih cepat dibuka, tampil penuh seperti
                  aplikasi asli, dan tetap menyimpan antrian saat sinyal lemah.
                </p>
              )}
            </div>
          </div>

          {!isInstalled && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canInstallAndroid && (
                <button
                  type="button"
                  onClick={() => void handleInstallAction()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8CC63F] hover:bg-[#6AAE1F] text-white text-xs font-bold shadow-xs transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install Sekarang</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openGuide('android')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#8CC63F]/60 bg-[#F7F9F2] hover:bg-[#8CC63F]/15 text-[#3E1252] text-xs font-bold transition"
              >
                <Download className="w-3.5 h-3.5 text-[#6AAE1F]" />
                <span>Panduan Android</span>
              </button>
              <button
                type="button"
                onClick={() => openGuide('ios')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#5E217A]/30 bg-purple-50 hover:bg-purple-100 text-[#5E217A] text-xs font-bold transition"
              >
                <Share className="w-3.5 h-3.5" />
                <span>Panduan iPhone</span>
              </button>
            </div>
          )}
        </div>
        {guideModal}
      </>
    );
  }

  if (variant === 'login-card') {
    if (isInstalled) return null;
    return (
      <>
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-600">
            <Smartphone className="w-3.5 h-3.5 text-[#5E217A] shrink-0" />
            <span>Pasang di HP Android / iPhone</span>
          </div>
          <button
            type="button"
            onClick={() => void handleInstallAction()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5E217A] hover:bg-[#3E1252] text-white text-[11px] font-bold transition"
          >
            <Download className="w-3 h-3" />
            <span>{canInstallAndroid ? 'Install Aplikasi' : 'Cara Install'}</span>
          </button>
        </div>
        {guideModal}
      </>
    );
  }

  if (variant === 'header-button') {
    if (isInstalled) return null;
    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallAction()}
          title="Pasang aplikasi di HP Android atau iPhone"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-[#8CC63F] hover:bg-[#6AAE1F] text-white text-xs font-bold shadow-xs transition shrink-0 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">
            {canInstallAndroid ? 'Install Aplikasi' : 'Pasang di HP'}
          </span>
          <span className="sm:hidden">Install</span>
        </button>
        {guideModal}
      </>
    );
  }

  if (variant === 'sidebar') {
    if (isInstalled) return null;
    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallAction()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-[#3E1252] bg-white hover:bg-[#F7F9F2] rounded-xl shadow-xs transition"
        >
          <Download className="w-3.5 h-3.5 text-[#6AAE1F]" />
          <span>{canInstallAndroid ? 'Install Aplikasi' : 'Pasang di HP / iPhone'}</span>
        </button>
        {guideModal}
      </>
    );
  }

  if (!showIosHint) return null;

  return (
    <>
      <div
        role="status"
        className="mx-3.5 sm:mx-6 mt-3 flex items-center justify-between gap-2.5 rounded-xl border border-[#5E217A]/25 bg-white px-3.5 py-2.5 shadow-xs text-xs text-slate-800"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#5E217A]/10 text-[#5E217A] shrink-0">
            <Share className="w-3.5 h-3.5" />
          </span>
          <p className="leading-snug">
            Pasang di iPhone: <strong className="text-[#3E1252]">Share &gt; Tambah ke Layar Utama</strong>
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openGuide('ios')}
            className="px-2.5 py-1 rounded-lg bg-[#5E217A] hover:bg-[#3E1252] text-white text-[11px] font-bold transition"
          >
            Cara
          </button>
          <button
            type="button"
            onClick={dismissIosHint}
            aria-label="Tutup petunjuk install"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      {guideModal}
    </>
  );
};
