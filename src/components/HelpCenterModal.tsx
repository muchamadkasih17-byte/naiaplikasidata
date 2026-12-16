import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  History,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { FAQ_CATEGORIES, FAQ_ITEMS, FaqCategory } from '../data/faqData';
import { ProblemReportRecord } from '../services/api';
import { compressImageOnCanvas, formatTimestampDisplay } from '../utils/helpers';

interface HelpCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserName: string;
  currentUserRoleLabel: string;
  isAdmin: boolean;
  currentScreenLabel: string;
  reports: ProblemReportRecord[];
  isSubmittingReport?: boolean;
  onSubmitReport: (params: {
    tanggalJam: string;
    nama: string;
    peran: string;
    layar: string;
    perangkat: string;
    masalah: string;
    screenshotFileName?: string;
    screenshotMimeType?: string;
    screenshotBase64?: string;
    screenshotPreviewUrl?: string;
  }) => Promise<{ message: string }>;
}

type HelpTab = 'faq' | 'report' | 'history';

function detectDeviceType(): 'HP' | 'Laptop' {
  if (typeof window === 'undefined') return 'Laptop';
  return window.innerWidth < 768 ? 'HP' : 'Laptop';
}

function getNowTimestampString(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  isOpen,
  onClose,
  currentUserName,
  currentUserRoleLabel,
  isAdmin,
  currentScreenLabel,
  reports,
  isSubmittingReport = false,
  onSubmitReport,
}) => {
  const [activeTab, setActiveTab] = useState<HelpTab>('faq');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | FaqCategory>('Semua');
  const [openFaqIds, setOpenFaqIds] = useState<number[]>([1]);

  // Form Laporan Masalah
  const [problemText, setProblemText] = useState('');
  const [screenshotFileName, setScreenshotFileName] = useState('');
  const [screenshotMimeType, setScreenshotMimeType] = useState('image/jpeg');
  const [screenshotBase64, setScreenshotBase64] = useState('');
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [isCompressingShot, setIsCompressingShot] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSuccess, setReportSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const deviceType = detectDeviceType();
  const currentTimestamp = getNowTimestampString();

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      const catMatch = selectedCategory === 'Semua' || item.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const inQuestion = item.question.toLowerCase().includes(q);
      const inTopic = item.topic.toLowerCase().includes(q);
      const inSteps = item.answerSteps.some((step) => step.toLowerCase().includes(q));
      return inQuestion || inTopic || inSteps;
    });
  }, [searchQuery, selectedCategory]);

  const groupedTopics = useMemo(() => {
    const map = new Map<string, typeof filteredFaqs>();
    for (const item of filteredFaqs) {
      const existing = map.get(item.topic) || [];
      existing.push(item);
      map.set(item.topic, existing);
    }
    return Array.from(map.entries());
  }, [filteredFaqs]);

  const myReports = useMemo(() => {
    const normalizedMe = currentUserName.trim().toLowerCase();
    if (isAdmin) return reports;
    return reports.filter((r) => String(r.Nama || '').trim().toLowerCase() === normalizedMe);
  }, [reports, currentUserName, isAdmin]);

  if (!isOpen) return null;

  const toggleFaq = (id: number) => {
    setOpenFaqIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleScreenshotSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReportError('');
    setIsCompressingShot(true);
    try {
      const compressed = await compressImageOnCanvas(file, 1000, 0.72, 350);
      setScreenshotFileName(compressed.fileName);
      setScreenshotMimeType(compressed.mimeType);
      setScreenshotBase64(compressed.fotoBase64);
      setScreenshotPreview(compressed.dataUrl);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Gagal membaca file screenshot.'
      );
    } finally {
      setIsCompressingShot(false);
    }
  };

  const clearScreenshot = () => {
    setScreenshotFileName('');
    setScreenshotMimeType('image/jpeg');
    setScreenshotBase64('');
    setScreenshotPreview('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError('');
    setReportSuccess('');

    const trimmed = problemText.trim();
    if (!trimmed) {
      setReportError('Tuliskan masalah atau kendala yang kamu alami terlebih dahulu.');
      return;
    }

    try {
      const res = await onSubmitReport({
        tanggalJam: getNowTimestampString(),
        nama: currentUserName,
        peran: currentUserRoleLabel,
        layar: currentScreenLabel,
        perangkat: detectDeviceType(),
        masalah: trimmed,
        screenshotFileName,
        screenshotMimeType,
        screenshotBase64,
        screenshotPreviewUrl: screenshotPreview,
      });
      setReportSuccess(
        res.message || 'Laporanmu sudah dikirim ke Admin. Admin akan hubungi kamu.'
      );
      setProblemText('');
      clearScreenshot();
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Gagal mengirim laporan ke Admin.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-center-title"
    >
      <div className="bg-white w-full sm:max-w-3xl h-[92dvh] sm:h-auto sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header Ungu #5E217A */}
        <div className="bg-[#5E217A] text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 id="help-center-title" className="text-base sm:text-lg font-bold truncate">
                Pusat Bantuan & FAQ NAI
              </h2>
              <p className="text-xs text-purple-100 truncate">
                128 Panduan Langkah demi Langkah & Kirim Laporan ke Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
            aria-label="Tutup Pusat Bantuan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-[#F7F9F2] border-b border-slate-200 px-3 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('faq')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition min-h-[44px] ${
              activeTab === 'faq'
                ? 'bg-[#8CC63F] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:border-[#8CC63F]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            Panduan FAQ ({FAQ_ITEMS.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('report')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition min-h-[44px] ${
              activeTab === 'report'
                ? 'bg-[#5E217A] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:border-[#5E217A]'
            }`}
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
            Laporkan Masalah
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition min-h-[44px] ${
              activeTab === 'history'
                ? 'bg-[#6AAE1F] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:border-[#6AAE1F]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            Riwayat Laporan Saya ({myReports.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F7F9F2]/60 space-y-4">
          {activeTab === 'faq' && (
            <div className="space-y-4">
              {/* Search & Filter */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3 shadow-xs">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari pertanyaan... misal: foto KTP, pulangkan, laporan, password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#F7F9F2] border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8CC63F] focus:bg-white min-h-[44px]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                      aria-label="Hapus pencarian"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {FAQ_CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap min-h-[36px] ${
                          isSelected
                            ? 'bg-[#5E217A] text-white shadow-xs'
                            : 'bg-[#F7F9F2] text-slate-700 border border-slate-200 hover:border-[#5E217A]/50'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span>
                    Menampilkan <strong className="text-slate-800 tabular-nums">{filteredFaqs.length}</strong> dari{' '}
                    <strong className="text-slate-800 tabular-nums">{FAQ_ITEMS.length}</strong> panduan tanya jawab
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('report')}
                    className="text-[#5E217A] font-semibold hover:underline"
                  >
                    Masih bingung? Tanya Admin
                  </button>
                </div>
              </div>

              {/* FAQ Grouped List */}
              {groupedTopics.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-700">
                    Pertanyaan dengan kata kunci "{searchQuery}" tidak ditemukan.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('report');
                      setProblemText(searchQuery);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#5E217A] hover:bg-[#3E1252] text-white text-sm font-semibold rounded-xl transition min-h-[44px]"
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                    Laporkan Masalah ke Admin
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedTopics.map(([topicName, items]) => (
                    <div
                      key={topicName}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
                    >
                      <div className="px-4 py-2.5 bg-[#8CC63F]/15 border-b border-[#8CC63F]/25 flex items-center justify-between gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-[#3E1252]">
                          {topicName}
                        </h3>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white text-[#6AAE1F] border border-[#8CC63F]/40 tabular-nums">
                          {items.length} Tanya Jawab
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {items.map((item) => {
                          const isExpanded = openFaqIds.includes(item.id);
                          return (
                            <div key={item.id}>
                              <button
                                type="button"
                                onClick={() => toggleFaq(item.id)}
                                className="w-full px-4 py-3 text-left flex items-start justify-between gap-3 hover:bg-[#F7F9F2] transition min-h-[48px]"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#5E217A]/10 text-[#5E217A] text-xs font-bold shrink-0 mt-0.5 tabular-nums">
                                    {item.id}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                                      {item.question}
                                    </p>
                                    <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                      {item.category}
                                    </span>
                                  </div>
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-[#5E217A] shrink-0 mt-1" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                                )}
                              </button>

                              {isExpanded && (
                                <div className="px-4 pb-3.5 pt-1 pl-12 bg-[#F7F9F2]/70">
                                  <ol className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-decimal list-outside pl-4">
                                    {item.answerSteps.map((step, idx) => (
                                      <li key={idx} className="leading-relaxed">
                                        {step}
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'report' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#3E1252]">
                    Laporkan Masalah ke Admin NAI
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Data akun, layar aktif, perangkat, dan waktu tercatat otomatis agar Admin cepat membantu Anda.
                  </p>
                </div>

                {/* Auto-captured context */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#F7F9F2] border border-slate-200 rounded-xl p-3 text-xs">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 uppercase block">Nama</span>
                    <span className="font-bold text-slate-800 truncate block">{currentUserName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 uppercase block">Peran</span>
                    <span className="font-bold text-[#5E217A] truncate block">{currentUserRoleLabel}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 uppercase block">Layar</span>
                    <span className="font-bold text-slate-800 truncate block">{currentScreenLabel}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 uppercase block">Perangkat & Jam</span>
                    <span className="font-bold text-slate-800 tabular-nums truncate block">
                      {deviceType} • {currentTimestamp}
                    </span>
                  </div>
                </div>

                {reportSuccess && (
                  <div className="bg-[#8CC63F]/15 border border-[#6AAE1F] rounded-xl p-3.5 flex items-start gap-2.5 text-slate-900">
                    <CheckCircle2 className="w-5 h-5 text-[#6AAE1F] shrink-0 mt-0.5" />
                    <div className="text-xs sm:text-sm font-semibold">
                      {reportSuccess}
                    </div>
                  </div>
                )}

                {reportError && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs sm:text-sm font-medium text-rose-700">
                    {reportError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-800">
                    Masalah atau Pertanyaan Anda
                  </label>
                  <textarea
                    rows={4}
                    value={problemText}
                    onChange={(e) => setProblemText(e.target.value)}
                    placeholder="Masih bingung? Tulis masalahmu di sini..."
                    className="w-full px-3.5 py-3 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5E217A]"
                  />
                </div>

                {/* Screenshot attachment */}
                <div className="space-y-2">
                  <label className="block text-xs sm:text-sm font-bold text-slate-800">
                    Lampirkan Screenshot (Opsional)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleScreenshotSelected}
                    className="hidden"
                  />

                  {!screenshotPreview ? (
                    <button
                      type="button"
                      disabled={isCompressingShot}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#5E217A] bg-purple-50 hover:bg-purple-100 border border-[#5E217A]/30 rounded-xl transition min-h-[44px]"
                    >
                      {isCompressingShot ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImagePlus className="w-4 h-4" />
                      )}
                      {isCompressingShot ? 'Memproses gambar...' : 'Lampirkan Screenshot'}
                    </button>
                  ) : (
                    <div className="border border-slate-200 rounded-xl p-3 bg-[#F7F9F2] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={screenshotPreview}
                          alt="Preview Screenshot"
                          className="w-16 h-16 rounded-lg object-cover border border-slate-300 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            {screenshotFileName || 'screenshot.jpg'}
                          </p>
                          <p className="text-[11px] text-[#6AAE1F] font-semibold">
                            Screenshot siap dikirim ke Admin
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearScreenshot}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition shrink-0 min-h-[40px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2">
                  <button
                    type="submit"
                    disabled={isSubmittingReport || isCompressingShot}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-[#8CC63F] hover:bg-[#6AAE1F] rounded-xl shadow-xs transition disabled:opacity-50 min-h-[44px]"
                  >
                    {isSubmittingReport ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    {isSubmittingReport ? 'Mengirim ke Admin...' : 'Kirim ke Admin'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              {myReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700">
                    Belum ada laporan masalah yang dikirim.
                  </p>
                  <p className="text-xs text-slate-500">
                    Jika menemukan kendala atau butuh bantuan, tekan tab Laporkan Masalah di atas.
                  </p>
                </div>
              ) : (
                myReports.map((rep, idx) => {
                  const statusUpper = String(rep.Status || 'Baru').trim().toLowerCase();
                  const badgeClass =
                    statusUpper === 'selesai'
                      ? 'bg-[#8CC63F]/20 text-[#3E1252] border-[#6AAE1F]/40'
                      : statusUpper === 'ditangani'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-[#5E217A] text-white border-[#3E1252]';
                  return (
                    <div
                      key={`${rep.rowNumber || idx}-${rep.Tanggal_Jam}`}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${badgeClass}`}>
                            {rep.Status || 'Baru'}
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            {rep.Nama} ({rep.Peran})
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {formatTimestampDisplay(rep.Tanggal_Jam)} • {rep.Layar} ({rep.Perangkat})
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-800 bg-[#F7F9F2] rounded-xl p-3 border border-slate-100">
                        {rep.Masalah_Yang_Diketik}
                      </p>

                      {rep.Link_Screenshot && (
                        <div>
                          <a
                            href={rep.Link_Screenshot}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E217A] hover:underline"
                          >
                            Lihat Lampiran Screenshot
                          </a>
                        </div>
                      )}

                      {rep.Balasan_Admin && (
                        <div className="bg-[#8CC63F]/15 border border-[#8CC63F]/40 rounded-xl p-3 space-y-1">
                          <span className="text-[11px] font-bold text-[#3E1252] block">
                            Balasan Admin:
                          </span>
                          <p className="text-xs sm:text-sm text-slate-800">
                            {rep.Balasan_Admin}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0 pb-4 sm:pb-3">
          <span className="text-[11px] text-slate-500">
            Layar saat ini: <strong className="text-slate-700">{currentScreenLabel}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition min-h-[44px]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
