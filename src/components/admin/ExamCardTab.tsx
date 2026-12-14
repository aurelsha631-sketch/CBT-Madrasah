import { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Printer,
  Download,
  FileText,
  Search,
  CheckSquare,
  Square,
  User,
  Calendar,
  MapPin,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Camera,
  GraduationCap,
  Palette,
  Shuffle,
} from 'lucide-react';
import {
  matchesClassLevel,
  type AdminOverviewResponse,
  type Participant,
} from '../../types/cbt';
import {
  buildBarcodePattern,
  exportExamCardsPdf,
  exportExamCardsWord,
  formatCardClassName,
  type CardOrientation,
} from '../../lib/exam-card-export';
import {
  BRIGHT_KOP_THEMES,
  resolveCardKopTheme,
  type KopColorMode,
  type KopColorTheme,
} from '../../lib/exam-card-themes';
import { SafeImage } from '../cbt/SafeImage';
import { ClassPickerModal } from './ClassPickerModal';

interface ExamCardTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
}

export function ExamCardTab({ overview, adminToken, onRefresh }: ExamCardTabProps) {
  const [uploadTargetId, setUploadTargetId] = useState<string>(
    overview.participants[0]?.id ?? '',
  );
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Integrated Pilih Kelas state synced with Bank Soal & server
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [savingClass, setSavingClass] = useState(false);
  const [selectedClassLevel, setSelectedClassLevel] = useState<string>(
    overview.institution.selected_class_level ?? '',
  );
  const [filterBySelectedClass, setFilterBySelectedClass] = useState(false);

  // Multi-color bright kop palette state (default: each card gets a distinct bright kop color)
  const [kopColorMode, setKopColorMode] = useState<KopColorMode>('multicolor');
  const [perCardOverrides, setPerCardOverrides] = useState<Record<string, string>>({});

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [orientation, setOrientation] = useState<CardOrientation>('landscape');
  const [roomName, setRoomName] = useState('Lab Komputer 01');
  const [signerTitle, setSignerTitle] = useState('Panitia Pelaksana CBT');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(overview.participants.map((p) => p.id)),
  );
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);

  useEffect(() => {
    if (!uploadTargetId && overview.participants.length > 0) {
      setUploadTargetId(overview.participants[0].id);
    }
  }, [overview.participants, uploadTargetId]);

  useEffect(() => {
    const synced = overview.institution.selected_class_level ?? '';
    setSelectedClassLevel(synced);
    if (!synced) {
      setFilterBySelectedClass(false);
    }
  }, [overview.institution.selected_class_level]);

  // Consistent color theme map per participant shared across preview, print, PDF, and Word
  const themeByParticipantId = useMemo<Record<string, KopColorTheme>>(() => {
    const map: Record<string, KopColorTheme> = {};
    overview.participants.forEach((p, idx) => {
      map[p.id] = resolveCardKopTheme(p.id, idx, kopColorMode, perCardOverrides);
    });
    return map;
  }, [overview.participants, kopColorMode, perCardOverrides]);

  const cycleSingleCardColor = (participantId: string) => {
    const current = themeByParticipantId[participantId] ?? BRIGHT_KOP_THEMES[0];
    const currIdx = BRIGHT_KOP_THEMES.findIndex((t) => t.id === current.id);
    const nextTheme = BRIGHT_KOP_THEMES[(currIdx + 1) % BRIGHT_KOP_THEMES.length];
    setPerCardOverrides((prev) => ({ ...prev, [participantId]: nextTheme.id }));
  };

  const shuffleCardColors = () => {
    const next: Record<string, string> = {};
    const offset = Math.floor(Math.random() * BRIGHT_KOP_THEMES.length) + 1;
    overview.participants.forEach((p, idx) => {
      const curr = themeByParticipantId[p.id];
      const currIdx = curr ? BRIGHT_KOP_THEMES.findIndex((t) => t.id === curr.id) : idx;
      const target =
        BRIGHT_KOP_THEMES[(Math.max(0, currIdx) + offset + idx) % BRIGHT_KOP_THEMES.length];
      next[p.id] = target.id;
    });
    setKopColorMode('multicolor');
    setPerCardOverrides(next);
  };

  const matchingClassCount = useMemo(() => {
    if (!selectedClassLevel.trim()) return overview.participants.length;
    return overview.participants.filter((p) =>
      matchesClassLevel(p.class_name, selectedClassLevel),
    ).length;
  }, [overview.participants, selectedClassLevel]);

  const handleSelectClassLevel = async (nextClass: string) => {
    setSavingClass(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/class-level', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ selected_class_level: nextClass }),
      });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan pilihan kelas.' });
        return;
      }
      setSelectedClassLevel(nextClass);
      if (!nextClass) setFilterBySelectedClass(false);
      setClassModalOpen(false);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: nextClass
          ? `Kelas aktif "${nextClass}" disinkronkan antara Bank Soal dan Kartu Ujian.`
          : 'Pilihan kelas direset ke Semua Kelas.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingClass(false);
    }
  };

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const p of overview.participants) {
      if (p.class_name.trim()) set.add(p.class_name.trim());
    }
    return Array.from(set).sort();
  }, [overview.participants]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return overview.participants.filter((p) => {
      if (classFilter !== 'ALL' && p.class_name.trim() !== classFilter) return false;
      if (filterBySelectedClass && selectedClassLevel.trim()) {
        if (!matchesClassLevel(p.class_name, selectedClassLevel)) return false;
      }
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.exam_number.toLowerCase().includes(q) ||
        p.class_name.toLowerCase().includes(q)
      );
    });
  }, [overview.participants, classFilter, filterBySelectedClass, selectedClassLevel, searchQuery]);

  const cardsToPrint: Participant[] = useMemo(() => {
    const picked = filteredParticipants.filter((p) => selectedIds.has(p.id));
    return picked.length > 0 ? picked : filteredParticipants;
  }, [filteredParticipants, selectedIds]);

  const activeExam = overview.exams.find((e) => e.is_active) ?? overview.exams[0];

  const scheduleSummary = activeExam
    ? `${activeExam.exam_date} · ${activeExam.start_time_window ?? '08:00'}–${activeExam.end_time_window ?? '10:00'} (${activeExam.duration_minutes} mnt)`
    : `TA ${overview.institution.academic_year}`;

  const subjectLine =
    overview.exams.filter((e) => e.is_active).length > 1
      ? `${overview.exams.filter((e) => e.is_active).length} Mata Pelajaran Aktif`
      : activeExam?.subject_name ?? 'Ujian CBT Madrasah';

  const uploadTargetParticipant = overview.participants.find((p) => p.id === uploadTargetId);

  const handleUploadPhoto = async (participantId: string, file: File) => {
    setUploadingId(participantId);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const upRes = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: fd,
      });
      const upData = await upRes.json();
      if (!upRes.ok || !upData.url) {
        setFeedback({ type: 'err', text: upData.error ?? 'Gagal mengunggah file foto siswa.' });
        return;
      }

      const saveRes = await fetch(`/api/admin/participants/${participantId}/photo`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ photo_url: upData.url }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        setFeedback({ type: 'err', text: saveData.error ?? 'Gagal menyimpan foto ke data siswa.' });
        return;
      }
      await onRefresh();
      const targetName =
        overview.participants.find((p) => p.id === participantId)?.full_name ?? 'peserta';
      setFeedback({ type: 'ok', text: `Foto siswa "${targetName}" berhasil diunggah.` });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat mengunggah foto siswa.' });
    } finally {
      setUploadingId(null);
    }
  };

  const handleRemovePhoto = async (participantId: string) => {
    setUploadingId(participantId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/participants/${participantId}/photo`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ photo_url: null }),
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: 'Gagal menghapus foto siswa.' });
        return;
      }
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Foto siswa telah dihapus.' });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setUploadingId(null);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(filteredParticipants.map((p) => p.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleExportPdf = async () => {
    if (cardsToPrint.length === 0) return;
    setExportingPdf(true);
    setFeedback(null);
    try {
      await exportExamCardsPdf({
        cards: cardsToPrint,
        themeByParticipantId,
        institution: overview.institution,
        orientation,
        subjectLine,
        roomName,
        scheduleSummary,
        signerTitle,
        selectedClassLevel,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal membuat file PDF Kartu Ujian.' });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportWord = async () => {
    if (cardsToPrint.length === 0) return;
    setExportingWord(true);
    setFeedback(null);
    try {
      await exportExamCardsWord({
        cards: cardsToPrint,
        themeByParticipantId,
        institution: overview.institution,
        orientation,
        subjectLine,
        roomName,
        scheduleSummary,
        signerTitle,
        selectedClassLevel,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal membuat file Word (.docx) Kartu Ujian.' });
    } finally {
      setExportingWord(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Actions (Hidden on Print) */}
      <div className="no-print flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-400" />
            <span>Cetak Kartu Ujian (Ukuran ID Card CR80)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Ukuran standar kartu identitas CR80 (85,6 × 53,98 mm). Warna kop cerah &amp; terang tiap kartu, logo kop sekolah, dan foto siswa tampil persis sama saat dicetak maupun diunduh ke PDF dan Word.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={cardsToPrint.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Langsung ({cardsToPrint.length})</span>
          </button>

          {/* Sub Menu Unduh PDF */}
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exportingPdf || exportingWord || cardsToPrint.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
          </button>

          {/* Sub Menu Unduh Word di sebelah kanan Unduh PDF */}
          <button
            type="button"
            onClick={() => void handleExportWord()}
            disabled={exportingWord || exportingPdf || cardsToPrint.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>{exportingWord ? 'Menyiapkan Word...' : 'Unduh Word'}</span>
          </button>
        </div>
      </div>

      {/* Integrated Pilih Kelas Sync Banner */}
      <div className="no-print bg-[#111827] border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <GraduationCap className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-slate-400">Integrasi Pilih Kelas (Bank Soal &amp; Kartu Ujian):</span>
          <span className="font-semibold text-white">
            {selectedClassLevel || 'Semua Kelas'}
          </span>
          {selectedClassLevel && matchingClassCount === 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-blue-300">
                Label kelas &ldquo;{selectedClassLevel}&rdquo; disematkan langsung ke kartu ujian
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedClassLevel && matchingClassCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterBySelectedClass((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                filterBySelectedClass
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#0B1120] border-slate-700 text-blue-300 hover:text-white'
              }`}
            >
              {filterBySelectedClass
                ? `Hanya ${selectedClassLevel} (${matchingClassCount})`
                : `Saring ${selectedClassLevel} (${matchingClassCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setClassModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5 text-blue-400" />
            <span>Pilih Kelas</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`no-print p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
              : 'bg-red-950/50 border-red-700/60 text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filter & Card Configuration Bar (Hidden on Print) */}
      <section className="no-print bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          {/* Sub Menu "Unggah Foto Siswa" */}
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Unggah Foto Siswa
            </label>
            <div className="flex items-center gap-2">
              <select
                aria-label="Pilih siswa untuk unggah foto"
                value={uploadTargetId}
                onChange={(e) => setUploadTargetId(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
              >
                {overview.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.exam_number} — {p.full_name} {p.photo_url ? '(Ada Foto)' : ''}
                  </option>
                ))}
              </select>

              <label
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer shrink-0 transition-colors whitespace-nowrap ${
                  !uploadTargetId || uploadingId !== null ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingId === uploadTargetId ? 'Mengunggah...' : 'Unggah Foto'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f && uploadTargetId) {
                      void handleUploadPhoto(uploadTargetId, f);
                    }
                    e.target.value = '';
                  }}
                />
              </label>

              {uploadTargetParticipant?.photo_url && (
                <button
                  type="button"
                  disabled={uploadingId !== null}
                  onClick={() => void handleRemovePhoto(uploadTargetParticipant.id)}
                  title="Hapus foto siswa ini"
                  className="p-2 rounded-lg bg-slate-900 hover:bg-red-950/60 border border-slate-700 text-slate-400 hover:text-red-400 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Filter Kelas / Asal
            </label>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Semua Kelas ({overview.participants.length})</option>
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Cari Peserta
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor peserta atau nama..."
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 pt-3 border-t border-slate-800/80 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Orientasi ID Card (CR80)
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B1120] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  orientation === 'landscape'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Lanskap (85,6×54mm)
              </button>
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  orientation === 'portrait'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Potret (54×85,6mm)
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Ruang Ujian
            </label>
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Lab Komputer 01"
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Tanda Tangan / Panitia
            </label>
            <input
              type="text"
              value={signerTitle}
              onChange={(e) => setSignerTitle(e.target.value)}
              placeholder="Panitia Pelaksana CBT"
              className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={selectAllVisible}
              className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-200 whitespace-nowrap"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-400 hover:text-slate-200 whitespace-nowrap"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Bright Multi-Color Kop Palette Selector */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 mr-1">
              <Palette className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Warna Kop Kartu (Cerah &amp; Terang):</span>
            </span>

            <button
              type="button"
              onClick={() => {
                setKopColorMode('multicolor');
                setPerCardOverrides({});
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                kopColorMode === 'multicolor'
                  ? 'bg-blue-600 border-blue-400 text-white'
                  : 'bg-[#0B1120] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              Beraneka Warna (Otomatis Tiap Kartu)
            </button>

            <button
              type="button"
              onClick={shuffleCardColors}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B1120] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              title="Acak ulang kombinasi warna cerah tiap kartu"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-400" />
              <span>Acak Warna</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pilih warna kop seragam">
            {BRIGHT_KOP_THEMES.map((t) => {
              const active = kopColorMode === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  title={`Seragamkan semua kop ke ${t.name}`}
                  aria-label={t.name}
                  onClick={() => {
                    setKopColorMode(t.id);
                    setPerCardOverrides({});
                  }}
                  className={`w-6 h-6 rounded-md ${t.swatchClass} transition-transform hover:scale-110 ${
                    active
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111827]'
                      : 'border border-slate-900/40'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Printable CR80 ID Card Grid */}
      {filteredParticipants.length === 0 ? (
        <div className="no-print bg-[#111827] border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
          Tidak ada peserta yang cocok dengan filter pencarian.
        </div>
      ) : (
        <div className="id-card-print-grid flex flex-wrap gap-5 justify-start">
          {filteredParticipants.map((p, idx) => {
            const isPicked = selectedIds.has(p.id);
            const hideInPrint = selectedIds.size > 0 && !isPicked;
            const barcode = buildBarcodePattern(p.exam_number);
            const displayClass = formatCardClassName(p.class_name, selectedClassLevel);
            const theme =
              themeByParticipantId[p.id] ?? BRIGHT_KOP_THEMES[idx % BRIGHT_KOP_THEMES.length];

            return (
              <div
                key={p.id}
                className={`relative group ${hideInPrint ? 'no-print opacity-50' : ''}`}
              >
                {/* Individual bright kop color switcher button (screen only) */}
                <button
                  type="button"
                  onClick={() => cycleSingleCardColor(p.id)}
                  className="no-print absolute -top-2.5 -left-2.5 z-10 w-7 h-7 rounded-lg bg-[#0F172A] border border-slate-600 flex items-center justify-center text-amber-300 hover:border-amber-400 shadow"
                  title={`Ganti warna kop kartu (${theme.name})`}
                >
                  <Palette className="w-3.5 h-3.5" />
                </button>

                {/* Selection checkbox overlay (screen only) */}
                <button
                  type="button"
                  onClick={() => toggleSelect(p.id)}
                  className="no-print absolute -top-2.5 -right-2.5 z-10 w-7 h-7 rounded-lg bg-[#0F172A] border border-slate-600 flex items-center justify-center text-blue-400 hover:border-blue-400 shadow"
                  title={isPicked ? 'Batalkan pilihan cetak' : 'Pilih kartu untuk dicetak'}
                >
                  {isPicked ? (
                    <CheckSquare className="w-4 h-4 text-blue-400" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {/* Actual CR80 Card Surface */}
                <article
                  className={`id-card-surface bg-white text-slate-900 rounded-xl overflow-hidden border-2 shadow-lg flex flex-col justify-between transition-all ${
                    isPicked ? theme.accentBorderClass : 'border-slate-700'
                  } ${
                    orientation === 'landscape'
                      ? 'id-card-landscape w-[342px] h-[216px]'
                      : 'id-card-portrait w-[216px] h-[342px]'
                  }`}
                >
                  {/* Card Institutional Header with Bright Vivid Kop Color & Kop Logo */}
                  <div
                    className={`${theme.headerBgClass} px-3 py-2 border-b-[3px] ${theme.accentBorderClass} flex items-center gap-2.5 shrink-0`}
                  >
                    <SafeImage
                      src={overview.institution.logo_url}
                      alt={overview.institution.school_name}
                      className="w-7 h-7 rounded-md object-cover border border-white bg-white shadow-sm shrink-0"
                      fallbackLabel=""
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-display text-[10px] font-extrabold tracking-wide leading-tight truncate ${theme.titleTextClass}`}
                      >
                        KARTU PESERTA UJIAN CBT
                      </p>
                      <p className={`text-[9px] font-semibold truncate ${theme.schoolTextClass}`}>
                        {overview.institution.school_name}
                      </p>
                      <p className={`text-[8px] font-medium truncate ${theme.eventTextClass}`}>
                        {overview.institution.exam_event_name} · {overview.institution.academic_year}
                      </p>
                    </div>
                  </div>

                  {/* Card Body */}
                  {orientation === 'landscape' ? (
                    <div className="flex-1 px-3 py-2.5 flex items-start gap-3 min-h-0">
                      {/* Interactive 2x3 Photo Frame (Click to Upload Student Photo) */}
                      <label
                        title={`Klik untuk unggah foto ${p.full_name}`}
                        className="relative w-[62px] h-[82px] rounded-md bg-slate-100 border border-slate-300 overflow-hidden flex flex-col items-center justify-center text-slate-400 shrink-0 mt-0.5 cursor-pointer group/photo"
                      >
                        {p.photo_url ? (
                          <SafeImage
                            src={p.photo_url}
                            alt={`Foto ${p.full_name}`}
                            className="w-full h-full object-cover"
                            fallbackLabel=""
                          />
                        ) : (
                          <>
                            <User className="w-5 h-5" />
                            <span className="text-[8px] font-mono mt-1">FOTO 2×3</span>
                          </>
                        )}
                        <span className="no-print absolute inset-0 bg-slate-950/65 opacity-0 group-hover/photo:opacity-100 transition-opacity flex flex-col items-center justify-center text-white">
                          <Camera className="w-3.5 h-3.5" />
                          <span className="text-[8px] font-semibold mt-0.5">Unggah</span>
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadPhoto(p.id, f);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {/* Participant Metadata */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div
                          className={`px-2 py-1 rounded border inline-block max-w-full ${theme.badgeBgClass} ${theme.badgeBorderClass}`}
                        >
                          <p
                            className={`font-mono text-[11px] font-bold tracking-wide truncate ${theme.badgeTextClass}`}
                          >
                            {p.exam_number}
                          </p>
                        </div>
                        <p className="font-display text-xs font-bold text-slate-900 leading-tight truncate">
                          {p.full_name}
                        </p>
                        <p className="text-[10px] text-slate-600 truncate">{displayClass}</p>
                        <div className="pt-1 space-y-0.5 text-[9px] text-slate-600 border-t border-slate-200">
                          <p className="truncate font-medium text-slate-800">{subjectLine}</p>
                          <p className="flex items-center gap-1 truncate">
                            <MapPin className={`w-2.5 h-2.5 shrink-0 ${theme.iconTextClass}`} />
                            <span>{roomName}</span>
                          </p>
                          <p className="flex items-center gap-1 truncate font-mono text-[8.5px]">
                            <Calendar className={`w-2.5 h-2.5 shrink-0 ${theme.iconTextClass}`} />
                            <span>{scheduleSummary}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 px-3 py-2.5 flex flex-col items-center text-center gap-2 min-h-0">
                      <label
                        title={`Klik untuk unggah foto ${p.full_name}`}
                        className="relative w-[66px] h-[84px] rounded-md bg-slate-100 border border-slate-300 overflow-hidden flex flex-col items-center justify-center text-slate-400 shrink-0 cursor-pointer group/photo"
                      >
                        {p.photo_url ? (
                          <SafeImage
                            src={p.photo_url}
                            alt={`Foto ${p.full_name}`}
                            className="w-full h-full object-cover"
                            fallbackLabel=""
                          />
                        ) : (
                          <>
                            <User className="w-6 h-6" />
                            <span className="text-[8px] font-mono mt-1">FOTO 2×3</span>
                          </>
                        )}
                        <span className="no-print absolute inset-0 bg-slate-950/65 opacity-0 group-hover/photo:opacity-100 transition-opacity flex flex-col items-center justify-center text-white">
                          <Camera className="w-3.5 h-3.5" />
                          <span className="text-[8px] font-semibold mt-0.5">Unggah</span>
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadPhoto(p.id, f);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      <div
                        className={`w-full px-2 py-1 rounded border ${theme.badgeBgClass} ${theme.badgeBorderClass}`}
                      >
                        <p
                          className={`font-mono text-[11px] font-bold tracking-wide truncate ${theme.badgeTextClass}`}
                        >
                          {p.exam_number}
                        </p>
                      </div>
                      <div className="w-full space-y-0.5 min-w-0">
                        <p className="font-display text-xs font-bold text-slate-900 truncate">
                          {p.full_name}
                        </p>
                        <p className="text-[9.5px] text-slate-600 truncate">{displayClass}</p>
                        <p className="text-[9.5px] font-semibold text-slate-800 truncate pt-1">
                          {subjectLine}
                        </p>
                        <p className="text-[9px] text-slate-600 truncate">Ruang: {roomName}</p>
                        <p className="text-[8px] font-mono text-slate-500 truncate">
                          {scheduleSummary}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Barcode & Signature Footer */}
                  <div
                    className={`px-3 py-1.5 ${theme.footerBgClass} border-t ${theme.badgeBorderClass} flex items-center justify-between gap-2 shrink-0`}
                  >
                    <div className="flex items-end gap-[1.5px] h-4" aria-hidden="true">
                      {barcode.map((w, bIdx) => {
                        const widthClass =
                          w >= 3 ? 'w-[4px]' : w === 2 ? 'w-[2.5px]' : 'w-[1.5px]';
                        return (
                          <span
                            key={bIdx}
                            className={`h-full block ${widthClass} ${
                              bIdx % 2 === 0 ? 'bg-slate-900' : 'bg-transparent'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <span className="text-[8px] italic text-slate-600 truncate">{signerTitle}</span>
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}

      {/* Pop-up Pilih Kelas (Sinkron dengan Bank Soal) */}
      <ClassPickerModal
        open={classModalOpen}
        currentClass={selectedClassLevel}
        saving={savingClass}
        onClose={() => setClassModalOpen(false)}
        onSelect={handleSelectClassLevel}
      />
    </div>
  );
}
