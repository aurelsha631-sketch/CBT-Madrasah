import { useMemo, useState } from 'react';
import { RotateCcw, Search, ShieldAlert, CheckCircle2, AlertCircle } from 'lucide-react';
import type { AdminOverviewResponse, EnrichedExamSession } from '../../types/cbt';

interface ResetTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
}

export function ResetTab({ overview, adminToken, onRefresh }: ResetTabProps) {
  const [search, setSearch] = useState('');
  const [confirmSession, setConfirmSession] = useState<EnrichedExamSession | null>(null);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return overview.sessions;
    return overview.sessions.filter(
      (s) =>
        s.exam_number.toLowerCase().includes(q) ||
        s.full_name.toLowerCase().includes(q) ||
        s.subject_name.toLowerCase().includes(q),
    );
  }, [overview.sessions, search]);

  const handleConfirmReset = async () => {
    if (!confirmSession) return;
    setResetting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/sessions/${confirmSession.id}/reset`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal me-reset sesi peserta.' });
        return;
      }
      const name = confirmSession.full_name;
      const subject = confirmSession.subject_name;
      setConfirmSession(null);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Status ujian ${name} pada mata pelajaran ${subject} berhasil di-reset. Peserta kini dapat login ulang.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-white">
            Monitoring Sesi &amp; Reset Peserta (Proktor)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Reset status peserta per mata pelajaran bila terjadi mati listrik, ganti perangkat, atau terkunci tidak sengaja.
          </p>
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari peserta atau mata pelajaran..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111827] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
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

      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4">Peserta</th>
                <th className="py-3 px-4">Mata Pelajaran</th>
                <th className="py-3 px-4">Status Sesi</th>
                <th className="py-3 px-4 text-right">Progres</th>
                <th className="py-3 px-4 text-right">Pelanggaran</th>
                <th className="py-3 px-4">Alamat IP</th>
                <th className="py-3 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                    Belum ada sesi ujian peserta yang tercatat.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-white">{s.full_name}</p>
                      <p className="font-mono text-xs text-blue-300 mt-0.5">{s.exam_number}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-200">{s.subject_name}</td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {s.flagged_cheating ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-red-400">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Terkunci — Dicurigai Curang
                        </span>
                      ) : s.is_completed ? (
                        <span className="font-semibold text-emerald-400">
                          Selesai (Nilai {s.final_score?.toFixed(1) ?? '-'})
                        </span>
                      ) : (
                        <span className="font-semibold text-blue-400">Sedang Mengerjakan</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                      {s.answered_count}/{s.total_questions}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={s.violations_count > 0 ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                        {s.violations_count}x
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {s.ip_address}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setConfirmSession(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-950/50 hover:bg-amber-900/60 border border-amber-700/60 text-xs font-semibold text-amber-200 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Ujian
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Reset Modal */}
      {confirmSession && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => !resetting && setConfirmSession(null)}
        >
          <div
            className="max-w-md w-full bg-[#111827] border border-amber-500/50 rounded-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Konfirmasi Reset Status Peserta
              </h3>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                Anda akan menghapus sesi, catatan pelanggaran, dan nilai{' '}
                <strong className="text-white">{confirmSession.full_name}</strong> ({confirmSession.exam_number}) pada mata pelajaran{' '}
                <strong className="text-blue-300">{confirmSession.subject_name}</strong> agar peserta dapat mengikuti ujian ulang.
              </p>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmSession(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleConfirmReset()}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white"
              >
                {resetting ? 'Mereset...' : 'Ya, Reset Peserta'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
