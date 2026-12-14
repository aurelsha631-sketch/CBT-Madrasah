import { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Search,
  ClipboardCheck,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import writeXlsxFile from 'write-excel-file/browser';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AdminOverviewResponse,
  EnrichedExamResult,
  EssayReviewItem,
} from '../../types/cbt';
import { MathRenderer } from '../cbt/MathRenderer';

interface ResultsTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
}

export function ResultsTab({ overview, adminToken, onRefresh }: ResultsTabProps) {
  const [selectedExamId, setSelectedExamId] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Proctor Essay Grading Modal State
  const [gradingTarget, setGradingTarget] = useState<EnrichedExamResult | null>(null);
  const [essayItems, setEssayItems] = useState<EssayReviewItem[]>([]);
  const [essayInputs, setEssayInputs] = useState<
    Record<string, { score: string; note: string }>
  >({});
  const [loadingEssays, setLoadingEssays] = useState(false);
  const [savingEssays, setSavingEssays] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.results.filter((r) => {
      if (selectedExamId !== 'ALL' && r.exam_id !== selectedExamId) return false;
      if (statusFilter !== 'ALL' && r.passing_status !== statusFilter) return false;
      if (
        q &&
        !r.exam_number.toLowerCase().includes(q) &&
        !r.full_name.toLowerCase().includes(q) &&
        !r.subject_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [overview.results, selectedExamId, statusFilter, search]);

  const openEssayGrading = async (result: EnrichedExamResult) => {
    setGradingTarget(result);
    setLoadingEssays(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/results/${result.session_id}/essays`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: 'Gagal memuat lembar jawaban esai.' });
        setGradingTarget(null);
        return;
      }
      const data = await res.json();
      const list = data.essays as EssayReviewItem[];
      setEssayItems(list);
      const map: Record<string, { score: string; note: string }> = {};
      for (const item of list) {
        map[item.question_id] = {
          score: String(item.manual_score !== null ? item.manual_score : item.auto_score),
          note: item.proctor_note ?? '',
        };
      }
      setEssayInputs(map);
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
      setGradingTarget(null);
    } finally {
      setLoadingEssays(false);
    }
  };

  const handleSaveEssayGrades = async () => {
    if (!gradingTarget || essayItems.length === 0) return;
    setSavingEssays(true);
    setFeedback(null);
    try {
      const grades = essayItems.map((item) => ({
        question_id: item.question_id,
        manual_score: Math.max(
          0,
          Math.min(item.score_weight, Number(essayInputs[item.question_id]?.score) || 0),
        ),
        proctor_note: essayInputs[item.question_id]?.note ?? '',
      }));

      const res = await fetch(`/api/admin/results/${gradingTarget.session_id}/essays`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ grades }),
      });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan koreksi esai.' });
        return;
      }
      const name = gradingTarget.full_name;
      setGradingTarget(null);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Nilai esai untuk ${name} berhasil disimpan dan skor akhir telah dihitung ulang.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat menyimpan koreksi esai.' });
    } finally {
      setSavingEssays(false);
    }
  };

  const handleExportExcel = async () => {
    const headerRow = [
      { value: 'No', fontWeight: 'bold' as const },
      { value: 'Nomor Peserta', fontWeight: 'bold' as const },
      { value: 'Nama Peserta', fontWeight: 'bold' as const },
      { value: 'Kelas / Asal', fontWeight: 'bold' as const },
      { value: 'Mata Pelajaran', fontWeight: 'bold' as const },
      { value: 'Benar', fontWeight: 'bold' as const },
      { value: 'Salah', fontWeight: 'bold' as const },
      { value: 'Kosong', fontWeight: 'bold' as const },
      { value: 'Total Soal', fontWeight: 'bold' as const },
      { value: 'Skor Akhir', fontWeight: 'bold' as const },
      { value: 'KKM', fontWeight: 'bold' as const },
      { value: 'Status', fontWeight: 'bold' as const },
      { value: 'Pelanggaran', fontWeight: 'bold' as const },
      { value: 'Waktu Selesai', fontWeight: 'bold' as const },
    ];
    const dataRows = filtered.map((r, i) => [
      { type: Number, value: i + 1 },
      { type: String, value: r.exam_number },
      { type: String, value: r.full_name },
      { type: String, value: r.class_name },
      { type: String, value: r.subject_name },
      { type: Number, value: r.total_correct },
      { type: Number, value: r.total_wrong },
      { type: Number, value: r.total_empty },
      { type: Number, value: r.total_questions },
      { type: Number, value: r.final_score },
      { type: Number, value: r.passing_score },
      { type: String, value: r.passing_status },
      { type: Number, value: r.violations_count },
      { type: String, value: new Date(r.completed_at).toLocaleString('id-ID') },
    ]);
    await writeXlsxFile([headerRow, ...dataRows], { sheet: 'Rekap_Nilai' }).toFile(
      `Rekap_Nilai_${overview.institution.exam_event_name.replace(/\s+/g, '_')}.xlsx`,
    );
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(`Rekapitulasi Nilai — ${overview.institution.exam_event_name}`, 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(
      `${overview.institution.school_name} | Tahun Pelajaran ${overview.institution.academic_year} | Dicetak: ${new Date().toLocaleString('id-ID')}`,
      14,
      21,
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'No',
          'No. Peserta',
          'Nama Peserta',
          'Mata Pelajaran',
          'B / S / K',
          'Nilai',
          'KKM',
          'Pelanggaran',
          'Status',
        ],
      ],
      body: filtered.map((r, i) => [
        i + 1,
        r.exam_number,
        r.full_name,
        r.subject_name,
        `${r.total_correct} / ${r.total_wrong} / ${r.total_empty}`,
        r.final_score.toFixed(2),
        r.passing_score,
        `${r.violations_count}x`,
        r.passing_status,
      ]),
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [15, 23, 42] },
    });

    doc.save(`Rekap_Nilai_${overview.institution.exam_event_name.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Compact Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Peserta</p>
          <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
            {overview.stats.total_participants}
          </p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Total Selesai</p>
          <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums mt-1">
            {overview.stats.total_completed}
          </p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Belum Ujian</p>
          <p className="font-mono text-2xl font-bold text-amber-400 tabular-nums mt-1">
            {overview.stats.total_not_started}
          </p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Rata-rata Nilai</p>
          <p className="font-mono text-2xl font-bold text-blue-400 tabular-nums mt-1">
            {overview.stats.average_score.toFixed(2)}
          </p>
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

      {/* Filters & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari peserta atau mapel..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111827] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">Semua Mata Pelajaran</option>
            {overview.exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.subject_name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">Semua Status</option>
            <option value="Lulus">Lulus</option>
            <option value="Belum Lulus">Belum Lulus</option>
            <option value="Dicurigai Curang">Dicurigai Curang</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Results Matrix Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4">No. Peserta</th>
                <th className="py-3 px-4">Nama Peserta</th>
                <th className="py-3 px-4">Mata Pelajaran</th>
                <th className="py-3 px-4 text-right">B / S / K</th>
                <th className="py-3 px-4 text-right">Nilai</th>
                <th className="py-3 px-4 text-right">Pelanggaran</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Esai / Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500 text-sm">
                    Belum ada rekap nilai sesuai filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-blue-300 whitespace-nowrap">
                      {r.exam_number}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-white">{r.full_name}</p>
                      <p className="text-xs text-slate-400">{r.class_name}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-200">{r.subject_name}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="text-emerald-400">{r.total_correct}</span>
                      <span className="text-slate-600"> / </span>
                      <span className="text-red-400">{r.total_wrong}</span>
                      <span className="text-slate-600"> / </span>
                      <span className="text-slate-400">{r.total_empty}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white tabular-nums">
                      {r.final_score.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={r.violations_count > 0 ? 'text-amber-400' : 'text-slate-500'}>
                        {r.violations_count}x
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          r.passing_status === 'Lulus'
                            ? 'text-emerald-400'
                            : r.passing_status === 'Dicurigai Curang'
                              ? 'text-red-400'
                              : 'text-amber-400'
                        }
                      >
                        {r.passing_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {r.has_essay ? (
                        <button
                          type="button"
                          onClick={() => void openEssayGrading(r)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                            r.essay_graded
                              ? 'bg-slate-900 border-slate-700 text-emerald-300 hover:bg-slate-800'
                              : 'bg-blue-600/20 border-blue-500/60 text-blue-200 hover:bg-blue-600/30'
                          }`}
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>{r.essay_graded ? 'Tinjau Esai' : 'Koreksi Esai'}</span>
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {new Date(r.completed_at).toLocaleDateString('id-ID')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Proctor Manual Essay Grading Modal */}
      {gradingTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => !savingEssays && setGradingTarget(null)}
        >
          <div
            className="max-w-3xl w-full max-h-[88vh] flex flex-col bg-[#111827] border border-slate-700 rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Koreksi Manual Uraian / Esai
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {gradingTarget.full_name} ({gradingTarget.exam_number}) · {gradingTarget.subject_name}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEssays}
                onClick={() => setGradingTarget(null)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {loadingEssays ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  Memuat jawaban uraian peserta...
                </p>
              ) : essayItems.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  Tidak ditemukan soal esai pada paket ujian ini.
                </p>
              ) : (
                essayItems.map((item) => {
                  const input = essayInputs[item.question_id] ?? { score: '0', note: '' };
                  return (
                    <div
                      key={item.question_id}
                      className="p-5 rounded-xl bg-[#0B1120] border border-slate-800 space-y-4"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-mono font-bold text-blue-400">
                          Soal #{item.question_number} · Esai
                        </span>
                        <span className="font-mono tabular-nums">
                          Bobot Maks: {item.score_weight} · Skor Otomatis Awal: {item.auto_score}
                        </span>
                      </div>

                      <div className="text-sm text-slate-200">
                        <MathRenderer content={item.question_text} />
                      </div>

                      {item.essay_rubric && (
                        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
                          <span className="font-semibold text-emerald-300">Rubrik Penilaian: </span>
                          {item.essay_rubric}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-slate-400">Jawaban Peserta:</p>
                        <div className="p-3.5 rounded-lg bg-[#111827] border border-slate-700 text-sm text-white whitespace-pre-wrap leading-relaxed">
                          {item.student_text.trim() ? (
                            item.student_text
                          ) : (
                            <span className="text-slate-500 italic">
                              (Peserta tidak mengisi jawaban esai ini)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                        <div className="sm:col-span-4">
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Skor Manual (0 – {item.score_weight})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={item.score_weight}
                            step="0.5"
                            value={input.score}
                            onChange={(e) =>
                              setEssayInputs((prev) => ({
                                ...prev,
                                [item.question_id]: { ...input, score: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-blue-600/70 text-sm font-mono font-bold text-white tabular-nums focus:outline-none focus:border-blue-400"
                          />
                        </div>
                        <div className="sm:col-span-8">
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Catatan Korektor (Opsional)
                          </label>
                          <input
                            type="text"
                            value={input.note}
                            onChange={(e) =>
                              setEssayInputs((prev) => ({
                                ...prev,
                                [item.question_id]: { ...input, note: e.target.value },
                              }))
                            }
                            placeholder="Contoh: Langkah tepat, kesimpulan lengkap"
                            className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={savingEssays}
                onClick={() => setGradingTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingEssays || essayItems.length === 0}
                onClick={() => void handleSaveEssayGrades()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                <Save className="w-4 h-4" />
                <span>{savingEssays ? 'Menyimpan...' : 'Simpan & Hitung Ulang Nilai'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
