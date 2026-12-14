import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Plug,
  Save,
  RefreshCw,
  UploadCloud,
  DownloadCloud,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Copy,
  Check,
  ShieldCheck,
  Trash2,
  HardDrive,
  Database,
  Layers,
  ToggleLeft,
  ToggleRight,
  School,
  BookOpen,
  Users,
  FileQuestion,
  Clock,
  CheckSquare,
  Award,
} from 'lucide-react';
import type {
  SupabasePullSummary,
  SupabaseStatusResponse,
  SupabaseSyncSummary,
  SupabaseTableCounts,
  SupabaseTestResult,
} from '../../types/cbt';
import { SUPABASE_DDL_SQL } from '../../lib/supabase-schema-sql';

interface SupabaseSettingsTabProps {
  adminToken: string;
}

const ENV_TEMPLATE = `SUPABASE_URL=https://PROJECT_REF_ANDA.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...`;

const STORAGE_BUCKET_SQL = `INSERT INTO storage.buckets (id, name, public)
VALUES ('cbt-media', 'cbt-media', true)
ON CONFLICT (id) DO NOTHING;`;

interface CoreTableMetadata {
  key: keyof SupabaseTableCounts;
  tableName: string;
  label: string;
  desc: string;
  icon: typeof School;
}

const CORE_TABLES_INFO: CoreTableMetadata[] = [
  {
    key: 'institution',
    tableName: 'institution_settings',
    label: 'Profil Lembaga & Pengaturan Ujian',
    desc: 'Nama sekolah, logo, tahun ajaran, event ujian, KKM default, dan proteksi audio kecurangan.',
    icon: School,
  },
  {
    key: 'exams',
    tableName: 'exams',
    label: 'Paket / Mata Pelajaran Ujian',
    desc: 'Daftar ujian aktif, durasi menit, sesi waktu (start-end), pengacakan soal, dan pengacakan opsi.',
    icon: BookOpen,
  },
  {
    key: 'participants',
    tableName: 'participants',
    label: 'Daftar Peserta Ujian',
    desc: 'Nomor peserta ujian, nama lengkap siswa, rombel/kelas, tautan foto kartu, dan status aktif.',
    icon: Users,
  },
  {
    key: 'questions',
    tableName: 'questions',
    label: 'Bank Soal KaTeX & Multi-Tipe',
    desc: 'Butir soal PG, PG Kompleks, Menjodohkan, Benar/Salah, Isian Singkat, Esai, stimulus gambar & bobot.',
    icon: FileQuestion,
  },
  {
    key: 'exam_sessions',
    tableName: 'exam_sessions',
    label: 'Sesi Ujian & Timer Peserta',
    desc: 'Waktu mulai/selesai, sisa detik timer server, IP address, hitungan dan log pelanggaran tab/layar.',
    icon: Clock,
  },
  {
    key: 'student_answers',
    tableName: 'student_answers',
    label: 'Jawaban Siswa per Butir Soal',
    desc: 'Pilihan opsi PG/PGK, pasangan menjodohkan, nilai B/S, teks esai/isian, ragu-ragu & koreksi proktor.',
    icon: CheckSquare,
  },
  {
    key: 'exam_results',
    tableName: 'exam_results',
    label: 'Rekapitulasi Nilai & Kelulusan',
    desc: 'Jumlah benar/salah/kosong, nilai akhir terhitung, status kelulusan (Lulus/Belum Lulus) & selesai.',
    icon: Award,
  },
];

export function SupabaseSettingsTab({ adminToken }: SupabaseSettingsTabProps) {
  const [status, setStatus] = useState<SupabaseStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [projectUrl, setProjectUrl] = useState('');
  const [storageBucket, setStorageBucket] = useState('cbt-media');
  const [anonKey, setAnonKey] = useState('');
  const [serviceRoleKey, setServiceRoleKey] = useState('');
  const [showAnon, setShowAnon] = useState(false);
  const [showService, setShowService] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [togglingAutoSync, setTogglingAutoSync] = useState(false);
  const [clearing, setClearing] = useState(false);

  const [testResult, setTestResult] = useState<SupabaseTestResult | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
    details?: SupabaseTableCounts;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/supabase/status', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as SupabaseStatusResponse;
        setStatus(data);
        setProjectUrl(data.project_url || '');
        setStorageBucket(data.storage_bucket || 'cbt-media');
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // clipboard unavailable
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/supabase/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          project_url: projectUrl.trim(),
          storage_bucket: storageBucket.trim() || 'cbt-media',
          anon_key: anonKey.trim() || undefined,
          service_role_key: serviceRoleKey.trim() || undefined,
          auto_sync_enabled: status?.auto_sync_enabled ?? true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan pengaturan Supabase.' });
        return;
      }
      setStatus(data as SupabaseStatusResponse);
      setAnonKey('');
      setServiceRoleKey('');
      setFeedback({
        type: 'ok',
        text: 'Pengaturan koneksi Supabase berhasil disimpan secara aman ke server. Silakan klik "Tes Koneksi Database & Storage".',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/supabase/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Pengujian koneksi gagal.' });
        return;
      }
      const result = data.result as SupabaseTestResult;
      setTestResult(result);
      if (data.status) setStatus(data.status as SupabaseStatusResponse);
      setFeedback({
        type: result.ok ? 'ok' : 'err',
        text: result.message,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat menguji koneksi Supabase.' });
    } finally {
      setTesting(false);
    }
  };

  const handleSyncToSupabase = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/supabase/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (data.status) setStatus(data.status as SupabaseStatusResponse);
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyinkronkan 7 data ke Supabase.' });
        return;
      }
      const summary = data.summary as SupabaseSyncSummary;
      setFeedback({
        type: 'ok',
        text: summary.message ?? 'Sinkronisasi 7 tabel data ke Supabase berhasil.',
        details: summary.counts,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat menyinkronkan data.' });
    } finally {
      setSyncing(false);
    }
  };

  const handlePullFromSupabase = async () => {
    if (!window.confirm('Tarik seluruh data dari Supabase ke aplikasi? Data lokal akan diperbarui mengikuti data cloud Supabase.')) {
      return;
    }
    setPulling(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/supabase/pull', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (data.status) setStatus(data.status as SupabaseStatusResponse);
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menarik data dari Supabase.' });
        return;
      }
      const summary = data.summary as SupabasePullSummary;
      setFeedback({
        type: 'ok',
        text: summary.message ?? 'Data dari 7 tabel Supabase berhasil ditarik ke aplikasi.',
        details: summary.counts,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat menarik data dari Supabase.' });
    } finally {
      setPulling(false);
    }
  };

  const handleToggleAutoSync = async () => {
    setTogglingAutoSync(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/supabase/toggle-auto-sync', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as SupabaseStatusResponse;
        setStatus(data);
        setFeedback({
          type: 'ok',
          text: data.auto_sync_enabled
            ? 'Sinkronisasi otomatis (Dual-Write) telah DIAKTIFKAN. Setiap perubahan data di server langsung disimpan ke Supabase.'
            : 'Sinkronisasi otomatis dinonaktifkan sementara. Data hanya akan disinkronkan saat menekan tombol "Sinkronkan".',
        });
      }
    } finally {
      setTogglingAutoSync(false);
    }
  };

  const handleClearRuntimeKeys = async () => {
    setClearing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/supabase/session-keys', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as SupabaseStatusResponse;
        setStatus(data);
        setTestResult(null);
        setFeedback({
          type: 'ok',
          text: 'Kunci API sesi memori server telah dibersihkan.',
        });
      }
    } finally {
      setClearing(false);
    }
  };

  const formatDate = (iso: string | null | undefined): string => {
    if (!iso) return 'Belum pernah';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  if (loading && !status) {
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
        Memuat konfigurasi koneksi Supabase...
      </div>
    );
  }

  const hasRuntimeKeys =
    status?.anon_key_source === 'runtime' || status?.service_key_source === 'runtime';

  const tableReadyMap = new Map<string, boolean>();
  if (testResult) {
    for (const t of testResult.tables) {
      tableReadyMap.set(t.table, t.ready);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Plug className="w-4 h-4 text-emerald-400" />
            <span>Koneksi Database Supabase (PostgreSQL 16 &amp; Storage)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Menghubungkan 7 data inti ujian (profil lembaga, jadwal ujian, peserta, bank soal KaTeX, sesi ujian, jawaban siswa, dan rekap nilai) ke database Supabase secara real-time.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStatus()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Perbarui Status</span>
        </button>
      </div>

      {/* Status Summary Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-400">Status Koneksi Database</p>
          <p
            className={`font-display text-sm font-bold ${
              status?.last_status === 'connected'
                ? 'text-emerald-400'
                : status?.last_status === 'error'
                  ? 'text-amber-400'
                  : 'text-slate-200'
            }`}
          >
            {status?.last_status === 'connected'
              ? 'Terhubung (7/7 Tabel Siap)'
              : status?.last_status === 'error'
                ? 'Perlu Penyesuaian Skema / Kunci'
                : 'Belum Dikonfigurasi'}
          </p>
          <p className="text-[11px] text-slate-400 font-mono tabular-nums">
            Tes: {formatDate(status?.last_tested_at)}
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-400">Dual-Write Real-Time</p>
          <div className="flex items-center gap-2">
            <p
              className={`font-display text-sm font-bold ${
                status?.auto_sync_enabled ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {status?.auto_sync_enabled ? 'Aktif Otomatis' : 'Nonaktif (Manual)'}
            </p>
            <button
              type="button"
              disabled={togglingAutoSync}
              onClick={() => void handleToggleAutoSync()}
              className="text-slate-400 hover:text-white transition-colors"
              title="Klik untuk mengubah mode sinkronisasi otomatis"
            >
              {status?.auto_sync_enabled ? (
                <ToggleRight className="w-5 h-5 text-emerald-400" />
              ) : (
                <ToggleLeft className="w-5 h-5 text-slate-500" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            {status?.auto_sync_enabled ? 'Setiap ubahan langsung ke Supabase' : 'Gunakan tombol Push manual'}
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-400">Kredensial Server API</p>
          <p className="font-display text-sm font-bold text-white">
            {status?.env_configured
              ? 'Server Secrets (.env)'
              : status?.has_service_role_key || status?.has_anon_key
                ? 'Sesi Server'
                : 'Belum Disetel'}
          </p>
          <p className="text-[11px] text-slate-400">
            Anon: {status?.has_anon_key ? 'Aktif' : 'Kosong'} · Service Role:{' '}
            {status?.has_service_role_key ? 'Aktif' : 'Kosong'}
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 space-y-1">
          <p className="text-xs text-slate-400">Sinkron &amp; Storage Bucket</p>
          <p className="font-display text-sm font-bold text-blue-300 font-mono truncate">
            {status?.storage_bucket || 'cbt-media'}
          </p>
          <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
            Sync: {formatDate(status?.last_sync_at)}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-lg border text-xs space-y-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
              : 'bg-red-950/50 border-red-700/60 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            )}
            <span className="font-medium">{feedback.text}</span>
          </div>
          {feedback.details && (
            <div className="pt-2 border-t border-emerald-800/40 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400 block">Profil:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.institution} baris</span>
              </div>
              <div>
                <span className="text-slate-400 block">Ujian:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.exams} baris</span>
              </div>
              <div>
                <span className="text-slate-400 block">Peserta:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.participants} baris</span>
              </div>
              <div>
                <span className="text-slate-400 block">Soal:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.questions} baris</span>
              </div>
              <div>
                <span className="text-slate-400 block">Sesi:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.exam_sessions} baris</span>
              </div>
              <div>
                <span className="text-slate-400 block">Jawaban:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.student_answers} baris</span>
              </div>
              <div>
                <span className="text-slate-400 block">Rekap:</span>
                <span className="font-mono font-bold text-emerald-300">{feedback.details.exam_results} baris</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7 Core Tables Overview Card */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-400" />
              <span>Status Integrasi 7 Tabel Database Supabase</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Semua isian data terhubung langsung ke skema relasional PostgreSQL Supabase dengan perlindungan Foreign Key &amp; Row Level Security.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncing || !status?.project_url || !status?.has_service_role_key}
              onClick={() => void handleSyncToSupabase()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors"
              title="Kirim seluruh 7 data tabel dari aplikasi ke Supabase"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>{syncing ? 'Mengunggah...' : 'Sinkronkan Semua (Push)'}</span>
            </button>
            <button
              type="button"
              disabled={pulling || !status?.project_url || (!status?.has_service_role_key && !status?.has_anon_key)}
              onClick={() => void handlePullFromSupabase()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-blue-300 transition-colors border border-slate-700"
              title="Tarik data terbaru dari Supabase ke aplikasi"
            >
              <DownloadCloud className="w-3.5 h-3.5" />
              <span>{pulling ? 'Menarik...' : 'Tarik Data (Pull)'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {CORE_TABLES_INFO.map((info, idx) => {
            const Icon = info.icon;
            const count = status?.local_counts ? status.local_counts[info.key] : 0;
            const isReady = tableReadyMap.has(info.tableName)
              ? tableReadyMap.get(info.tableName)
              : status?.last_status === 'connected';

            return (
              <div
                key={info.tableName}
                className="p-3.5 rounded-lg bg-[#0B1120] border border-slate-800 hover:border-slate-700 transition-colors flex flex-col justify-between space-y-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-200">
                      <span className="text-blue-400 font-mono">{idx + 1}.</span>
                      <Icon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>{info.tableName}</span>
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        isReady
                          ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {isReady ? 'Terhubung' : 'Siap Sinkron'}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-100">{info.label}</p>
                  <p className="text-[11px] text-slate-400 leading-snug">{info.desc}</p>
                </div>
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Data Lokal:</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {count} {info.key === 'institution' ? 'profil' : 'baris'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Configuration Form */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h3 className="font-display text-sm font-bold text-white">
              Konfigurasi Endpoint &amp; Kunci API Supabase
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Hanya URL resmi <span className="font-mono text-slate-300">https://*.supabase.co</span> yang diizinkan. Kunci rahasia diproses di server saja dan disimpan secara terlindung.
            </p>
          </div>
          {hasRuntimeKeys && (
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClearRuntimeKeys()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-red-950/50 border border-slate-700 text-xs font-medium text-red-300 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{clearing ? 'Membersihkan...' : 'Bersihkan Kunci Sesi'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label htmlFor="sb_url" className="block text-xs font-medium text-slate-300 mb-1.5">
                Supabase Project URL {status?.url_source === 'env' ? '(Dikelola oleh Server Secrets)' : ''}
              </label>
              <input
                id="sb_url"
                type="url"
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                disabled={status?.url_source === 'env'}
                placeholder="https://abcdefghijklmno.supabase.co"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 disabled:opacity-60 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="sb_bucket" className="block text-xs font-medium text-slate-300 mb-1.5">
                Storage Bucket Gambar Soal
              </label>
              <input
                id="sb_bucket"
                type="text"
                value={storageBucket}
                onChange={(e) => setStorageBucket(e.target.value)}
                placeholder="cbt-media"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sb_anon" className="block text-xs font-medium text-slate-300 mb-1.5">
                Supabase Anon Public Key (Opsional · Pengujian REST API)
              </label>
              <div className="relative">
                <input
                  id="sb_anon"
                  type={showAnon ? 'text' : 'password'}
                  autoComplete="off"
                  value={anonKey}
                  onChange={(e) => setAnonKey(e.target.value)}
                  disabled={status?.anon_key_source === 'env'}
                  placeholder={
                    status?.anon_key_source === 'env'
                      ? 'Aktif melalui Server Secrets (SUPABASE_ANON_KEY)'
                      : status?.has_anon_key
                        ? 'Tersimpan di server — kosongkan jika tetap'
                        : 'Tempel Anon Key (eyJhbGciOi...)'
                  }
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 disabled:opacity-60 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAnon((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  aria-label="Tampilkan atau sembunyikan Anon Key"
                >
                  {showAnon ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sb_service" className="block text-xs font-medium text-slate-300 mb-1.5">
                Supabase Service Role Key (Wajib untuk 7 Tabel &amp; RLS)
              </label>
              <div className="relative">
                <input
                  id="sb_service"
                  type={showService ? 'text' : 'password'}
                  autoComplete="off"
                  value={serviceRoleKey}
                  onChange={(e) => setServiceRoleKey(e.target.value)}
                  disabled={status?.service_key_source === 'env'}
                  placeholder={
                    status?.service_key_source === 'env'
                      ? 'Aktif melalui Server Secrets (SUPABASE_SERVICE_ROLE_KEY)'
                      : status?.has_service_role_key
                        ? 'Tersimpan di server — kosongkan jika tetap'
                        : 'Tempel Service Role Key (eyJhbGciOi...)'
                  }
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 disabled:opacity-60 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowService((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  aria-label="Tampilkan atau sembunyikan Service Role Key"
                >
                  {showService ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#0B1120] border border-slate-800 text-xs text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-white">Keamanan &amp; Dual-Write Otomatis:</strong> Kunci Service Role disimpan di server backend untuk melakukan sinkronisasi data relasional secara penuh. Kunci ini tidak pernah dikirimkan ke peramban siswa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>

            <button
              type="button"
              disabled={testing || !status?.project_url}
              onClick={() => void handleTestConnection()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-100 whitespace-nowrap"
            >
              <Plug className="w-4 h-4 text-blue-400" />
              <span>{testing ? 'Menguji 7 Tabel...' : 'Tes Koneksi Database & Storage'}</span>
            </button>

            <button
              type="button"
              disabled={syncing || !status?.project_url || !status?.has_service_role_key}
              onClick={() => void handleSyncToSupabase()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{syncing ? 'Menyinkronkan 7 Tabel...' : 'Sinkronkan 7 Tabel (Push)'}</span>
            </button>

            <button
              type="button"
              disabled={pulling || !status?.project_url || (!status?.has_service_role_key && !status?.has_anon_key)}
              onClick={() => void handlePullFromSupabase()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-blue-300 whitespace-nowrap border border-slate-700"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>{pulling ? 'Menarik 7 Tabel...' : 'Tarik 7 Tabel (Pull)'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Live Table & Storage Diagnostic Results */}
      {testResult && (
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Hasil Verifikasi Skema 7 Tabel &amp; Storage Supabase</span>
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              Latensi: {testResult.latency_ms} ms
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-800 text-xs">
            <span className="inline-flex items-center gap-2 text-slate-200 font-medium">
              <HardDrive className="w-4 h-4 text-blue-400" />
              <span>Storage Bucket ({status?.storage_bucket || 'cbt-media'})</span>
            </span>
            <span
              className={
                testResult.storage_bucket_ready ? 'text-emerald-400 font-medium' : 'text-amber-300'
              }
            >
              {testResult.storage_detail}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Nama Tabel PostgreSQL</th>
                  <th className="py-2 pr-4 font-medium">Status Kesiapan</th>
                  <th className="py-2 font-medium">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {testResult.tables.map((t) => (
                  <tr key={t.table}>
                    <td className="py-2.5 pr-4 font-mono text-slate-200">public.{t.table}</td>
                    <td className="py-2.5 pr-4 font-semibold">
                      <span className={t.ready ? 'text-emerald-400' : 'text-red-400'}>
                        {t.ready ? 'Siap' : 'Belum Siap'}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-400">{t.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Step-by-Step Supabase Integration Guide */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="pb-3 border-b border-slate-800">
          <h3 className="font-display text-sm font-bold text-white">
            Panduan Konfigurasi &amp; Koneksi Langsung ke Supabase (7 Tahap)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Ikuti urutan langkah berikut agar seluruh 7 tabel ujian, keamanan RLS, dan penyimpanan gambar soal terhubung sempurna.
          </p>
        </div>

        <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-1.5">
            <h4 className="font-display text-xs font-bold text-white">
              01. Buat Project Baru di Dashboard Supabase
            </h4>
            <p className="text-slate-400">
              Masuk ke dashboard Supabase, klik <strong className="text-slate-200">New Project</strong>, pilih organisasi Anda, isi nama proyek (misalnya <span className="font-mono text-slate-200">cbt-madrasah-2026</span>), atur kata sandi database PostgreSQL yang kuat, dan pilih region terdekat (<strong className="text-slate-200">Southeast Asia / Singapore</strong>) untuk latensi terendah.
            </p>
          </div>

          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-xs font-bold text-white">
                02. Jalankan Skrip SQL DDL (7 Tabel Inti &amp; Row Level Security)
              </h4>
              <button
                type="button"
                onClick={() => void copyText('ddl', SUPABASE_DDL_SQL)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-blue-300 whitespace-nowrap"
              >
                {copiedId === 'ddl' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'ddl' ? 'SQL DDL Tersalin' : 'Salin SQL DDL Lengkap'}</span>
              </button>
            </div>
            <p className="text-slate-400">
              Buka menu <strong className="text-slate-200">SQL Editor → New Query</strong> di Supabase, tempel seluruh skrip SQL DDL (dari tombol di atas atau dari menu <strong className="text-slate-200">Arsitektur &amp; SQL</strong>), lalu klik <strong className="text-slate-200">Run</strong> untuk membuat 7 tabel inti (<span className="font-mono">institution_settings</span>, <span className="font-mono">exams</span>, <span className="font-mono">participants</span>, <span className="font-mono">questions</span>, <span className="font-mono">exam_sessions</span>, <span className="font-mono">student_answers</span>, dan <span className="font-mono">exam_results</span>) beserta indeks dan RLS.
            </p>
          </div>

          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-xs font-bold text-white">
                03. Buat Storage Bucket untuk Gambar Stimulus &amp; Foto Kartu Ujian
              </h4>
              <button
                type="button"
                onClick={() => void copyText('bucket', STORAGE_BUCKET_SQL)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-blue-300 whitespace-nowrap"
              >
                {copiedId === 'bucket' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'bucket' ? 'SQL Bucket Tersalin' : 'Salin SQL Bucket'}</span>
              </button>
            </div>
            <p className="text-slate-400">
              Buka menu <strong className="text-slate-200">Storage → New Bucket</strong>, beri nama <span className="font-mono text-slate-200">cbt-media</span> dan aktifkan opsi <strong className="text-slate-200">Public bucket</strong> (atau jalankan query singkat berikut di SQL Editor):
            </p>
            <pre className="p-3 rounded-md bg-[#111827] border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto">
              <code>{STORAGE_BUCKET_SQL}</code>
            </pre>
          </div>

          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-1.5">
            <h4 className="font-display text-xs font-bold text-white">
              04. Salin Project URL dan API Keys dari Supabase
            </h4>
            <p className="text-slate-400">
              Di Dashboard Supabase, buka <strong className="text-slate-200">Project Settings → API</strong> (atau <strong className="text-slate-200">API Keys</strong>). Salin tiga nilai berikut: <strong className="text-slate-200">Project URL</strong> (<span className="font-mono">https://&lt;ref&gt;.supabase.co</span>), <strong className="text-slate-200">anon / public key</strong>, dan <strong className="text-slate-200">service_role / secret key</strong> (khusus backend server, jangan pernah dibagikan ke browser siswa).
            </p>
          </div>

          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-xs font-bold text-white">
                05. Pasang Kredensial di Panel Admin atau Server Secrets (.env)
              </h4>
              <button
                type="button"
                onClick={() => void copyText('env', ENV_TEMPLATE)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-blue-300 whitespace-nowrap"
              >
                {copiedId === 'env' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === 'env' ? 'Format .env Tersalin' : 'Salin Format .env'}</span>
              </button>
            </div>
            <p className="text-slate-400">
              Untuk uji coba cepat, masukkan Project URL dan API Key langsung di form <strong className="text-slate-200">Konfigurasi Endpoint</strong> di atas lalu klik <strong className="text-slate-200">Simpan Pengaturan</strong>. Untuk penggunaan permanen/produksi, simpan ketiga variabel berikut di panel <strong className="text-slate-200">Settings → Secrets</strong> (tanpa awalan <span className="font-mono">VITE_</span>):
            </p>
            <pre className="p-3 rounded-md bg-[#111827] border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto">
              <code>{ENV_TEMPLATE}</code>
            </pre>
          </div>

          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-1.5">
            <h4 className="font-display text-xs font-bold text-white">
              06. Klik &ldquo;Tes Koneksi Database &amp; Storage&rdquo;
            </h4>
            <p className="text-slate-400">
              Tekan tombol pengujian di atas. Sistem akan memeriksa latensi server, status kesiapan seluruh 7 tabel (<span className="font-mono text-slate-200">institution_settings</span> sampai <span className="font-mono text-slate-200">exam_results</span>), dan keberadaan bucket <span className="font-mono text-slate-200">cbt-media</span>. Pastikan seluruh baris berstatus <strong className="text-emerald-400">Siap</strong>.
            </p>
          </div>

          <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 space-y-1.5">
            <h4 className="font-display text-xs font-bold text-white">
              07. Klik &ldquo;Sinkronkan 7 Tabel (Push)&rdquo; &amp; Verifikasi Data
            </h4>
            <p className="text-slate-400">
              Klik tombol hijau <strong className="text-emerald-300">Sinkronkan 7 Tabel (Push)</strong> untuk mengunggah profil sekolah, daftar ujian, peserta, bank soal 6 tipe, sesi ujian, jawaban siswa, dan rekap nilai ke PostgreSQL Supabase. Buka <strong className="text-slate-200">Table Editor</strong> di dashboard Supabase untuk memastikan seluruh data 7 tabel telah masuk.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
