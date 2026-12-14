import { useState, type FormEvent } from 'react';
import { Upload, Save, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import type { AdminOverviewResponse } from '../../types/cbt';
import { SafeImage } from '../cbt/SafeImage';

interface DashboardSettingsTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
}

export function DashboardSettingsTab({
  overview,
  adminToken,
  onRefresh,
}: DashboardSettingsTabProps) {
  const [schoolName, setSchoolName] = useState(overview.institution.school_name);
  const [academicYear, setAcademicYear] = useState(overview.institution.academic_year);
  const [examEventName, setExamEventName] = useState(overview.institution.exam_event_name);
  const [defaultPassingScore, setDefaultPassingScore] = useState(
    String(overview.institution.default_passing_score),
  );
  const [logoUrl, setLogoUrl] = useState(overview.institution.logo_url);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleLogoUpload = async (file: File) => {
    setUploadingLogo(true);
    setProfileFeedback(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileFeedback({ type: 'err', text: data.error ?? 'Gagal mengunggah logo.' });
        return;
      }
      setLogoUrl(data.url as string);
      setProfileFeedback({ type: 'ok', text: 'Logo berhasil diunggah. Klik Simpan Profil untuk menerapkan.' });
    } catch {
      setProfileFeedback({ type: 'err', text: 'Kesalahan jaringan saat mengunggah logo.' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const res = await fetch('/api/admin/institution', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          school_name: schoolName.trim(),
          academic_year: academicYear.trim(),
          exam_event_name: examEventName.trim(),
          default_passing_score: Number(defaultPassingScore) || 75,
          logo_url: logoUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan profil.' });
        return;
      }
      await onRefresh();
      setProfileFeedback({ type: 'ok', text: 'Profil satuan pendidikan berhasil diperbarui.' });
    } catch {
      setProfileFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePin = async (e: FormEvent) => {
    e.preventDefault();
    setPinFeedback(null);
    if (newPin.trim().length < 4) {
      setPinFeedback({ type: 'err', text: 'PIN baru minimal 4 karakter.' });
      return;
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      setPinFeedback({ type: 'err', text: 'Konfirmasi PIN baru tidak cocok.' });
      return;
    }
    setSavingPin(true);
    try {
      const res = await fetch('/api/admin/pin', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          current_pin: currentPin.trim(),
          new_pin: newPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinFeedback({ type: 'err', text: data.error ?? 'Gagal mengganti PIN.' });
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setPinFeedback({ type: 'ok', text: 'PIN Admin berhasil diperbarui dan dienkripsi.' });
    } catch {
      setPinFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* 4-Column KPI Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-400">Total Peserta Terdaftar</p>
          <p className="font-mono text-3xl font-bold text-white tabular-nums mt-2">
            {overview.stats.total_participants}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            {overview.exams.filter((e) => e.is_active).length} mata pelajaran aktif
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-400">Total Selesai Ujian</p>
          <p className="font-mono text-3xl font-bold text-emerald-400 tabular-nums mt-2">
            {overview.stats.total_completed}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            {overview.stats.total_in_progress} sesi sedang berlangsung
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-400">Belum Mengikuti Ujian</p>
          <p className="font-mono text-3xl font-bold text-amber-400 tabular-nums mt-2">
            {overview.stats.total_not_started}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            {overview.stats.flagged_count} tercatat indikasi curang
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-400">Rata-rata Nilai</p>
          <p className="font-mono text-3xl font-bold text-blue-400 tabular-nums mt-2">
            {overview.stats.average_score.toFixed(1)}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            Kelulusan {overview.stats.pass_rate}% (KKM)
          </p>
        </div>
      </section>

      {/* Two-Column Settings Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Institution Profile Form */}
        <section className="xl:col-span-7 bg-[#111827] border border-slate-800 rounded-xl p-6">
          <div className="pb-4 mb-5 border-b border-slate-800">
            <h2 className="font-display text-base font-bold text-white">
              Profil Satuan Pendidikan &amp; Identitas Ujian
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Identitas ini ditampilkan pada halaman login peserta, lembar ujian, dan bukti hasil PDF.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="flex items-center gap-4">
              <SafeImage
                src={logoUrl}
                alt="Logo Satuan Pendidikan"
                className="w-16 h-16 rounded-xl object-cover border border-slate-700 shrink-0"
                fallbackLabel="Logo"
              />
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-200">Logo Institusi</p>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingLogo ? 'Mengunggah...' : 'Unggah Logo Baru'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    disabled={uploadingLogo}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleLogoUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nama Sekolah / Madrasah
                </label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nama Acara Ujian
                </label>
                <input
                  type="text"
                  required
                  value={examEventName}
                  onChange={(e) => setExamEventName(e.target.value)}
                  placeholder="Contoh: Madrasah Competition OMI 2026"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Tahun Pelajaran
                </label>
                <input
                  type="text"
                  required
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2025/2026"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  KKM Default (0–100)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={defaultPassingScore}
                  onChange={(e) => setDefaultPassingScore(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {profileFeedback && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  profileFeedback.type === 'ok'
                    ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
                    : 'bg-red-950/50 border-red-700/60 text-red-200'
                }`}
              >
                {profileFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{profileFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Menyimpan...' : 'Simpan Profil Lembaga'}</span>
            </button>
          </form>
        </section>

        {/* Change Admin PIN Form */}
        <section className="xl:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-6">
          <div className="pb-4 mb-5 border-b border-slate-800 flex items-center gap-3">
            <KeyRound className="w-5 h-5 text-blue-400 shrink-0" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Keamanan &amp; Ganti PIN Admin
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Perbarui PIN proktor secara berkala sebelum pelaksanaan ujian.
              </p>
            </div>
          </div>

          {overview.env_pin_override ? (
            <p className="text-xs text-slate-300 leading-relaxed bg-slate-900 border border-slate-800 rounded-lg p-4">
              PIN Admin sedang ditetapkan melalui environment variable <span className="font-mono">ADMIN_PIN</span> di sisi server. Untuk mengubahnya, perbarui nilai secret pada pengaturan server.
            </p>
          ) : (
            <form onSubmit={handleSavePin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  PIN Saat Ini
                </label>
                <input
                  type="password"
                  required
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  PIN Baru (min. 4 karakter)
                </label>
                <input
                  type="password"
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Konfirmasi PIN Baru
                </label>
                <input
                  type="password"
                  required
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>

              {pinFeedback && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                    pinFeedback.type === 'ok'
                      ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
                      : 'bg-red-950/50 border-red-700/60 text-red-200'
                  }`}
                >
                  {pinFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{pinFeedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingPin}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold text-white transition-colors"
              >
                {savingPin ? 'Memperbarui...' : 'Perbarui PIN Admin'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
