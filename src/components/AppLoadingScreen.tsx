import React from 'react';
import { BrandLogoImage } from './BrandLogoImage';

interface AppLoadingScreenProps {
  brandLogo: string | null;
  staffName?: string;
}

/**
 * Layar loading berlogo & jargon Yayasan yang tampil setelah login
 * sementara data klien sedang dimuat dari Google Spreadsheets.
 */
export const AppLoadingScreen: React.FC<AppLoadingScreenProps> = ({
  brandLogo,
  staffName,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat data dari Spreadsheet"
      className="min-h-screen w-full bg-[#f5f7f3] flex flex-col items-center justify-center px-6 py-10 text-center"
    >
      <div className="w-full max-w-md flex flex-col items-center space-y-6">
        {/* Logo Yayasan transparan */}
        <div className="flex items-center justify-center">
          <BrandLogoImage
            logo={brandLogo}
            alt="Logo Yayasan Rehabilitasi Nawasena Arsa Indonesia"
            wrapperClassName="h-24 sm:h-28 flex items-center justify-center"
            imgClassName="h-24 sm:h-28 w-auto max-w-[260px] object-contain"
          />
        </div>

        {/* Nama & Jargon Yayasan */}
        <div className="space-y-1.5">
          <h1 className="text-base sm:text-lg font-extrabold text-[#3E1252] leading-snug">
            Yayasan Rehabilitasi Nawasena Arsa Indonesia
          </h1>
          <p className="text-xs sm:text-[13px] font-bold tracking-[0.16em] text-[#4E8416] uppercase">
            PEDULI - MENGEDUKASI - MENGISPIRASI
          </p>
        </div>

        {/* Lingkaran loading yang berputar */}
        <div className="flex flex-col items-center gap-3 pt-2">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-full border-[3.5px] border-slate-200 border-t-[#5E217A] border-r-[#5A9718] animate-spin"
          />
          <p className="text-[13px] font-medium text-slate-600">
            {staffName
              ? `Menyiapkan data untuk ${staffName}...`
              : 'Memuat data dari Spreadsheet...'}
          </p>
        </div>
      </div>
    </div>
  );
};
