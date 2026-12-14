import { CheckCircle2, XCircle, ShieldAlert, Printer, Download, LogOut } from 'lucide-react';
import { jsPDF } from 'jspdf';
import type { Exam, ExamResult, InstitutionSettings, Participant } from '../../types/cbt';
import { SafeImage } from '../cbt/SafeImage';

interface ExamResultPageProps {
  institution: InstitutionSettings;
  participant: Participant;
  exam: Exam;
  result: ExamResult;
  onLogout: () => void;
}

export function ExamResultPage({
  institution,
  participant,
  exam,
  result,
  onLogout,
}: ExamResultPageProps) {
  const isPassed = result.passing_status === 'Lulus';
  const isCheating = result.passing_status === 'Dicurigai Curang';

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 38, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text(institution.exam_event_name, 18, 17);
    doc.setFontSize(10);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${institution.school_name} — Tahun Pelajaran ${institution.academic_year}`,
      18,
      25,
    );
    doc.text('BUKTI HASIL UJIAN BERBASIS KOMPUTER (CBT)', 18, 32);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    const rows: Array<[string, string]> = [
      ['Nomor Peserta', participant.exam_number],
      ['Nama Lengkap', participant.full_name],
      ['Kelas / Asal', participant.class_name],
      ['Mata Pelajaran', exam.subject_name],
      ['Judul Ujian', exam.title],
      ['Waktu Selesai', new Date(result.completed_at).toLocaleString('id-ID')],
      ['Total Soal', String(result.total_questions)],
      ['Jawaban Benar', String(result.total_correct)],
      ['Jawaban Salah', String(result.total_wrong)],
      ['Tidak Dijawab (Kosong)', String(result.total_empty)],
      ['KKM Mata Pelajaran', String(result.passing_score)],
      ['Catatan Pelanggaran', `${result.violations_count} kali`],
      ['Nilai Akhir', `${result.final_score.toFixed(2)} / 100`],
      ['Status Kelulusan', result.passing_status],
    ];

    let y = 52;
    for (const [label, value] of rows) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(label, 18, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`:  ${value}`, 75, y);
      doc.setDrawColor(226, 232, 240);
      doc.line(18, y + 3, 192, y + 3);
      y += 10;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Dokumen ini dihasilkan secara otomatis oleh sistem CBT resmi dan sah tanpa tanda tangan basah.',
      18,
      y + 12,
    );

    doc.save(`Bukti-Nilai-${participant.exam_number}-${exam.subject_name.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full bg-[#111827] border border-slate-800 rounded-xl overflow-hidden print-card">
        {/* Top Institutional Banner */}
        <div className="px-6 sm:px-8 py-6 bg-[#0F172A] border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <SafeImage
              src={institution.logo_url}
              alt={institution.school_name}
              className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
              fallbackLabel="Logo"
            />
            <div>
              <p className="text-xs font-medium text-blue-400">
                {institution.exam_event_name}
              </p>
              <h1 className="font-display text-lg font-bold text-white">
                Bukti Hasil Ujian Peserta
              </h1>
              <p className="text-xs text-slate-400">
                {institution.school_name} · {institution.academic_year}
              </p>
            </div>
          </div>
        </div>

        {/* Score Hero & Status */}
        <div className="px-6 sm:px-8 py-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-slate-800">
            <div>
              <p className="text-xs text-slate-400">Nilai Akhir (Skala 0–100)</p>
              <p className="font-mono text-5xl font-bold tracking-tight text-white tabular-nums mt-1">
                {result.final_score.toFixed(2)}
              </p>
              <p className="text-xs text-slate-400 mt-2 font-mono tabular-nums">
                KKM Mata Pelajaran: {result.passing_score}
              </p>
            </div>

            <div
              className={`px-5 py-4 rounded-xl border flex items-center gap-3.5 ${
                isCheating
                  ? 'bg-red-950/50 border-red-600/60 text-red-200'
                  : isPassed
                    ? 'bg-emerald-950/40 border-emerald-600/60 text-emerald-200'
                    : 'bg-amber-950/40 border-amber-600/60 text-amber-200'
              }`}
            >
              {isCheating ? (
                <ShieldAlert className="w-7 h-7 text-red-400 shrink-0" />
              ) : isPassed ? (
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-7 h-7 text-amber-400 shrink-0" />
              )}
              <div>
                <p className="text-xs opacity-80">Status Kelulusan</p>
                <p className="text-base font-bold">{result.passing_status}</p>
              </div>
            </div>
          </div>

          {isCheating && (
            <div className="p-4 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200 leading-relaxed">
              Ujian diakhiri secara otomatis oleh protokol keamanan karena mencapai batas 3 kali pelanggaran integritas. Hubungi proktor bila terjadi kendala teknis.
            </div>
          )}

          {result.has_essay && !result.essay_graded && (
            <div className="p-4 rounded-lg bg-blue-950/40 border border-blue-800/70 text-xs text-blue-200 leading-relaxed">
              Paket ujian ini memuat soal <strong>Uraian / Esai</strong>. Nilai yang ditampilkan saat ini bersifat sementara dan dapat diperbarui setelah guru/proktor menyelesaikan koreksi esai secara manual.
            </div>
          )}

          {/* Participant & Subject Details */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-slate-400">Nama Peserta</dt>
              <dd className="font-semibold text-white mt-0.5">{participant.full_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Nomor Peserta</dt>
              <dd className="font-mono font-semibold text-white mt-0.5">
                {participant.exam_number}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Mata Pelajaran</dt>
              <dd className="font-semibold text-blue-300 mt-0.5">{exam.subject_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Waktu Selesai</dt>
              <dd className="font-mono text-xs text-slate-200 mt-1 tabular-nums">
                {new Date(result.completed_at).toLocaleString('id-ID')}
              </dd>
            </div>
          </dl>

          {/* Breakdown Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 text-center">
              <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                {result.total_correct}
              </p>
              <p className="text-xs text-slate-400 mt-1">Benar</p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 text-center">
              <p className="font-mono text-2xl font-bold text-red-400 tabular-nums">
                {result.total_wrong}
              </p>
              <p className="text-xs text-slate-400 mt-1">Salah</p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 text-center">
              <p className="font-mono text-2xl font-bold text-slate-300 tabular-nums">
                {result.total_empty}
              </p>
              <p className="text-xs text-slate-400 mt-1">Kosong</p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B1120] border border-slate-800 text-center">
              <p className="font-mono text-2xl font-bold text-blue-400 tabular-nums">
                {result.total_questions}
              </p>
              <p className="text-xs text-slate-400 mt-1">Total Soal</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800 no-print">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Unduh Bukti PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Cetak
              </button>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sm font-medium text-slate-300 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
