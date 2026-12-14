import { useEffect, useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  AlertCircle,
  Lock,
  BookOpen,
  Clock,
  Maximize2,
  UserCheck,
  ArrowRight,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type {
  ParticipantLookupResponse,
  PublicBootstrapResponse,
  StudentLoginSuccess,
} from '../../types/cbt';
import { SafeImage } from '../cbt/SafeImage';

interface StudentLoginPageProps {
  bootstrap: PublicBootstrapResponse;
  onLoginSuccess: (payload: StudentLoginSuccess) => void;
  onOpenAdmin: () => void;
}

interface ErrorModalState {
  title: string;
  message: string;
  variant: 'not_found' | 'already_completed' | 'error';
}

type LookupStatus = 'idle' | 'loading' | 'found' | 'not_found' | 'error';

export function StudentLoginPage({
  bootstrap,
  onLoginSuccess,
  onOpenAdmin,
}: StudentLoginPageProps) {
  const [examNumber, setExamNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [foundClassName, setFoundClassName] = useState('');
  const [lookupStatus, setLookupStatus] = useState<LookupStatus>('idle');
  const [lookupMessage, setLookupMessage] = useState('');
  const [selectedExamId, setSelectedExamId] = useState(bootstrap.exams[0]?.id ?? '');
  const [loading, setLoading] = useState(false);
  const [errorModal, setErrorModal] = useState<ErrorModalState | null>(null);
  const [pendingSession, setPendingSession] = useState<StudentLoginSuccess | null>(null);

  const selectedExam = bootstrap.exams.find((e) => e.id === selectedExamId);

  useEffect(() => {
    const trimmed = examNumber.trim();
    if (!trimmed) {
      setLookupStatus('idle');
      setFullName('');
      setFoundClassName('');
      setLookupMessage('');
      return;
    }

    const controller = new AbortController();
    setLookupStatus('loading');
    setFullName('');
    setFoundClassName('');
    setLookupMessage('');

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/public/participant-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ exam_number: trimmed }),
          signal: controller.signal,
        });
        const data = (await res.json()) as ParticipantLookupResponse;
        if (controller.signal.aborted) return;

        if (!res.ok) {
          setLookupStatus('error');
          setFullName('');
          setFoundClassName('');
          setLookupMessage(
            !data.found && data.message
              ? data.message
              : 'Gagal memeriksa Nomor Peserta Ujian di database.',
          );
          return;
        }

        if (data.found) {
          setLookupStatus('found');
          setFullName(data.full_name);
          setFoundClassName(data.class_name);
          setLookupMessage('');
        } else {
          setLookupStatus('not_found');
          setFullName('');
          setFoundClassName('');
          setLookupMessage(data.message || 'Data Nomor Ujian Tidak Terdaftar');
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setLookupStatus('error');
        setFullName('');
        setFoundClassName('');
        setLookupMessage('Gagal terhubung ke server untuk memeriksa Nomor Peserta Ujian.');
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [examNumber]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!examNumber.trim() || !selectedExamId) {
      setErrorModal({
        title: 'Formulir Belum Lengkap',
        message: 'Harap masukkan Nomor Peserta Ujian dan pilih Mata Pelajaran ujian.',
        variant: 'error',
      });
      return;
    }

    if (lookupStatus === 'loading') {
      return;
    }

    if (lookupStatus === 'not_found' || !fullName.trim()) {
      setErrorModal({
        title: 'Nomor Ujian Tidak Terdaftar',
        message: 'Data Nomor Ujian Tidak Terdaftar',
        variant: 'not_found',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam_number: examNumber.trim(),
          full_name: fullName.trim(),
          exam_id: selectedExamId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorModal({
          title: data.title ?? 'Gagal Masuk Ujian',
          message: data.message ?? data.error ?? 'Terjadi kesalahan saat memverifikasi peserta.',
          variant:
            data.code === 'ALREADY_COMPLETED'
              ? 'already_completed'
              : data.code === 'NOT_FOUND'
                ? 'not_found'
                : 'error',
        });
        return;
      }
      setPendingSession(data as StudentLoginSuccess);
    } catch {
      setErrorModal({
        title: 'Gagal Terhubung ke Server',
        message: 'Periksa koneksi jaringan lokal atau internet Anda lalu coba kembali.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEnterExamFullscreen = async () => {
    if (!pendingSession) return;
    if (document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Embedded preview may restrict fullscreen; proceed cleanly
      }
    }
    onLoginSuccess(pendingSession);
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="w-full border-b border-slate-800/90 bg-[#0F172A]/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <SafeImage
              src={bootstrap.institution.logo_url}
              alt={bootstrap.institution.school_name}
              className="w-9 h-9 rounded-lg object-cover border border-slate-700/80 shrink-0"
              fallbackLabel=""
            />
            <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap truncate">
              {bootstrap.institution.exam_event_name}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-400 whitespace-nowrap">
            <span>{bootstrap.institution.school_name}</span>
            <span aria-hidden="true">·</span>
            <span>Tahun Pelajaran {bootstrap.institution.academic_year}</span>
          </div>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            Panel Admin / Proktor
          </button>
        </div>
      </header>

      {/* Main Split Portal */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Institutional Context & Integrity Brief */}
        <section className="lg:col-span-5 space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <SafeImage
                src={bootstrap.institution.logo_url}
                alt={`Logo ${bootstrap.institution.school_name}`}
                className="w-16 h-16 rounded-xl object-cover border border-slate-700/90 shrink-0"
                fallbackLabel="Logo"
              />
              <div>
                <p className="text-xs font-medium text-blue-400">
                  Portal Peserta Computer Based Test
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5 [text-wrap:balance]">
                  {bootstrap.institution.school_name}
                </h1>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Ketikkan Nomor Peserta Ujian yang tertera pada kartu ujian Anda. Nama Lengkap Peserta akan tampil secara otomatis dari database panitia untuk mengakses lembar soal {bootstrap.institution.exam_event_name}.
            </p>
          </div>

          {/* Exam Rules Summary */}
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-white">
              Tata Tertib &amp; Protokol Keamanan Ujian
            </h2>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs text-blue-400 mt-0.5 shrink-0">01.</span>
                <span>
                  Ujian berjalan dalam mode layar penuh (Fullscreen) dan memantau perpindahan tab secara otomatis.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs text-blue-400 mt-0.5 shrink-0">02.</span>
                <span>
                  Meninggalkan halaman ujian selama 5 detik atau lebih akan dicatat sebagai pelanggaran. Pelanggaran ke-3 mengakhiri ujian secara otomatis.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs text-blue-400 mt-0.5 shrink-0">03.</span>
                <span>
                  Setiap jawaban tersimpan otomatis ke memori lokal dan server sehingga aman bila koneksi sempat terputus.
                </span>
              </li>
            </ul>
          </div>

          {/* Available Active Exams Overview */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-400">
              Jadwal Ujian Aktif ({bootstrap.exams.length})
            </h2>
            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-[#111827]/70">
              {bootstrap.exams.map((ex) => (
                <div key={ex.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {ex.subject_name}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {ex.question_count ?? 0} soal · KKM {ex.passing_score} · {ex.exam_date}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap shrink-0">
                    {ex.duration_minutes} menit
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Login Form OR Pre-Exam Fullscreen Gate */}
        <section className="lg:col-span-7">
          {!pendingSession ? (
            <div className="bg-[#111827] border border-slate-800 rounded-xl p-6 sm:p-8">
              <div className="mb-6 pb-5 border-b border-slate-800/90">
                <h2 className="font-display text-xl font-bold text-white">
                  Login Peserta Ujian
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Ketik Nomor Peserta Ujian Anda untuk menampilkan Nama Lengkap Peserta secara otomatis dari database.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="exam_number"
                    className="block text-sm font-medium text-slate-200 mb-2"
                  >
                    Nomor Peserta Ujian
                  </label>
                  <div className="relative">
                    <input
                      id="exam_number"
                      type="text"
                      value={examNumber}
                      onChange={(e) => setExamNumber(e.target.value)}
                      placeholder="Masukkan Nomor Peserta sesuai kartu ujian"
                      autoComplete="off"
                      aria-invalid={lookupStatus === 'not_found'}
                      className={`w-full px-4 py-3 pr-11 rounded-lg bg-[#0B1120] border text-slate-100 placeholder-slate-500 font-mono text-sm focus:outline-none focus:ring-2 transition-colors ${
                        lookupStatus === 'not_found'
                          ? 'border-red-500/80 focus:border-red-500 focus:ring-red-500/25'
                          : lookupStatus === 'found'
                            ? 'border-emerald-500/70 focus:border-emerald-500 focus:ring-emerald-500/25'
                            : 'border-slate-700 focus:border-blue-500 focus:ring-blue-500/25'
                      }`}
                    />
                    <div className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center">
                      {lookupStatus === 'loading' && (
                        <Loader2 className="w-4 h-4 text-blue-400 animate-spin" aria-hidden="true" />
                      )}
                      {lookupStatus === 'found' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                      )}
                      {lookupStatus === 'not_found' && (
                        <AlertCircle className="w-4 h-4 text-red-400" aria-hidden="true" />
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="full_name"
                    className="block text-sm font-medium text-slate-200 mb-2"
                  >
                    Nama Lengkap Peserta
                  </label>
                  <input
                    id="full_name"
                    type="text"
                    value={fullName}
                    readOnly
                    aria-readonly="true"
                    placeholder={
                      lookupStatus === 'loading'
                        ? 'Memeriksa data di database...'
                        : 'Nama lengkap akan muncul otomatis saat Nomor Peserta diketik'
                    }
                    className={`w-full px-4 py-3 rounded-lg border text-sm transition-colors cursor-default focus:outline-none ${
                      lookupStatus === 'found'
                        ? 'bg-emerald-950/25 border-emerald-500/60 text-white font-semibold'
                        : lookupStatus === 'not_found'
                          ? 'bg-red-950/20 border-red-500/70 text-slate-400 placeholder-red-300/60'
                          : 'bg-[#0B1120]/80 border-slate-800 text-slate-300 placeholder-slate-500'
                    }`}
                  />

                  {lookupStatus === 'loading' && (
                    <p className="mt-2 flex items-center gap-2 text-xs text-slate-400" role="status">
                      <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin shrink-0" />
                      <span>Mencari data Nomor Peserta di database...</span>
                    </p>
                  )}

                  {lookupStatus === 'found' && (
                    <p className="mt-2 flex items-center gap-2 text-xs text-emerald-400" role="status">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Peserta ditemukan di database
                        {foundClassName ? ` · ${foundClassName}` : ''}
                      </span>
                    </p>
                  )}

                  {lookupStatus === 'not_found' && (
                    <div
                      role="alert"
                      className="mt-2.5 flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-500/50 text-xs font-medium text-red-200"
                    >
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{lookupMessage || 'Data Nomor Ujian Tidak Terdaftar'}</span>
                    </div>
                  )}

                  {lookupStatus === 'error' && (
                    <div
                      role="alert"
                      className="mt-2.5 flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-950/40 border border-amber-500/50 text-xs font-medium text-amber-200"
                    >
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{lookupMessage}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="exam_select"
                    className="block text-sm font-medium text-slate-200 mb-2"
                  >
                    Pilih Ujian
                  </label>
                  <select
                    id="exam_select"
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg bg-[#0B1120] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 transition-colors"
                  >
                    {bootstrap.exams.length === 0 ? (
                      <option value="">Belum ada ujian aktif</option>
                    ) : (
                      bootstrap.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.subject_name} — {ex.duration_minutes} Menit ({ex.question_count ?? 0} Soal)
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {selectedExam && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                      {selectedExam.title}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {selectedExam.duration_minutes} menit
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    loading ||
                    lookupStatus === 'loading' ||
                    lookupStatus !== 'found' ||
                    bootstrap.exams.length === 0
                  }
                  className="w-full mt-2 py-3 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{loading ? 'Memverifikasi Database...' : 'Verifikasi & Masuk Ruang Ujian'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          ) : (
            /* Pre-Exam Verification & Fullscreen Gate */
            <div className="bg-[#111827] border border-blue-500/40 rounded-xl p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-4 pb-5 border-b border-slate-800">
                <div className="w-11 h-11 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-xs font-medium text-emerald-400">
                    Data Peserta Terverifikasi
                  </p>
                  <h2 className="font-display text-xl font-bold text-white mt-0.5">
                    Konfirmasi Mulai Ujian
                  </h2>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800">
                  <dt className="text-xs text-slate-400">Nomor Peserta</dt>
                  <dd className="font-mono font-semibold text-white mt-1">
                    {pendingSession.participant.exam_number}
                  </dd>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800">
                  <dt className="text-xs text-slate-400">Nama Lengkap</dt>
                  <dd className="font-semibold text-white mt-1">
                    {pendingSession.participant.full_name}
                  </dd>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800">
                  <dt className="text-xs text-slate-400">Mata Pelajaran</dt>
                  <dd className="font-semibold text-blue-300 mt-1">
                    {pendingSession.exam.subject_name}
                  </dd>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800">
                  <dt className="text-xs text-slate-400">Jumlah Soal &amp; Waktu</dt>
                  <dd className="font-mono tabular-nums font-semibold text-white mt-1">
                    {pendingSession.questions.length} Soal · {Math.ceil(pendingSession.session.remaining_seconds / 60)} Menit
                  </dd>
                </div>
              </dl>

              <div className="p-4 rounded-lg bg-slate-900/90 border border-slate-800 flex items-start gap-3 text-xs text-slate-300 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Dengan menekan tombol di bawah, layar akan masuk ke mode Fullscreen, klik kanan dan salin-tempel akan dikunci, dan sistem pengawasan perpindahan tab mulai aktif.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingSession(null)}
                  className="px-5 py-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sm font-medium text-slate-300 transition-colors whitespace-nowrap"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={handleEnterExamFullscreen}
                  className="flex-1 py-3 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Maximize2 className="w-4 h-4" />
                  Mulai Ujian (Mode Layar Penuh)
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Validation Error Pop-Up Modal */}
      {errorModal && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setErrorModal(null)}
        >
          <div
            className="max-w-md w-full bg-[#111827] border border-red-500/50 rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5 mb-4">
              <div className="w-10 h-10 rounded-lg bg-red-500/15 border border-red-500/40 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">{errorModal.title}</h3>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  {errorModal.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setErrorModal(null)}
                className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
