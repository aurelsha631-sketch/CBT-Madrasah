import { useMemo, useState, type FormEvent } from 'react';
import {
  UserPlus,
  Upload,
  Download,
  Search,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import type { AdminOverviewResponse, Participant } from '../../types/cbt';

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"' && normalized[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

interface ParticipantsTabProps {
  overview: AdminOverviewResponse;
  adminToken: string;
  onRefresh: () => Promise<void>;
}

export function ParticipantsTab({ overview, adminToken, onRefresh }: ParticipantsTabProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [examNumber, setExamNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const completedByParticipant = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of overview.results) {
      map.set(r.participant_id, (map.get(r.participant_id) ?? 0) + 1);
    }
    return map;
  }, [overview.results]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return overview.participants;
    return overview.participants.filter(
      (p) =>
        p.exam_number.toLowerCase().includes(q) ||
        p.full_name.toLowerCase().includes(q) ||
        p.class_name.toLowerCase().includes(q),
    );
  }, [overview.participants, search]);

  const openAddModal = () => {
    setEditing(null);
    setExamNumber('');
    setFullName('');
    setClassName('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (p: Participant) => {
    setEditing(p);
    setExamNumber(p.exam_number);
    setFullName(p.full_name);
    setClassName(p.class_name);
    setIsActive(p.is_active);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const url = editing
        ? `/api/admin/participants/${editing.id}`
        : '/api/admin/participants';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          exam_number: examNumber.trim(),
          full_name: fullName.trim(),
          class_name: className.trim(),
          is_active: isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menyimpan peserta.' });
        return;
      }
      setModalOpen(false);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: editing ? 'Data peserta berhasil diperbarui.' : 'Peserta baru berhasil ditambahkan.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Participant) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/participants/${p.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error ?? 'Gagal menghapus peserta.' });
        return;
      }
      await onRefresh();
      setFeedback({ type: 'ok', text: `Peserta ${p.full_name} berhasil dihapus.` });
    } catch {
      setFeedback({ type: 'err', text: 'Kesalahan jaringan saat menghapus peserta.' });
    }
  };

  const handleDownloadTemplate = async () => {
    const rows = [
      [
        { value: 'Nomor Peserta', fontWeight: 'bold' as const },
        { value: 'Nama Lengkap', fontWeight: 'bold' as const },
        { value: 'Kelas / Asal Madrasah', fontWeight: 'bold' as const },
      ],
      [
        { type: String, value: 'OMI-2026-101' },
        { type: String, value: 'Budi Santoso' },
        { type: String, value: 'XII IPA 1 — MAN 1 Nusantara' },
      ],
      [
        { type: String, value: 'OMI-2026-102' },
        { type: String, value: 'Dewi Kartika Sari' },
        { type: String, value: 'XII IPA 2 — MAN 1 Nusantara' },
      ],
    ];
    await writeXlsxFile(rows, { sheet: 'Template_Peserta' }).toFile(
      'Template_Import_Peserta_CBT.xlsx',
    );
  };

  const handleImportFile = async (file: File) => {
    setFeedback(null);
    try {
      let matrix: string[][] = [];
      if (file.name.toLowerCase().endsWith('.csv')) {
        const text = await file.text();
        matrix = parseCsvRows(text);
      } else {
        const sheetRows = await readSheet(file);
        matrix = sheetRows.map((row) =>
          row.map((cell) => (cell === null || cell === undefined ? '' : String(cell).trim())),
        );
      }

      if (matrix.length < 2) {
        setFeedback({
          type: 'err',
          text: 'File kosong atau hanya berisi header. Gunakan template Excel/CSV yang tersedia.',
        });
        return;
      }

      const headers = matrix[0].map((h) => h.toLowerCase().trim());
      const numIdx = headers.findIndex((h) =>
        ['nomor peserta', 'nomor_peserta', 'exam_number', 'no peserta'].includes(h),
      );
      const nameIdx = headers.findIndex((h) =>
        ['nama lengkap', 'nama_lengkap', 'full_name', 'nama'].includes(h),
      );
      const classIdx = headers.findIndex((h) =>
        ['kelas / asal madrasah', 'kelas', 'class_name', 'asal'].includes(h),
      );

      const effectiveNumIdx = numIdx >= 0 ? numIdx : 0;
      const effectiveNameIdx = nameIdx >= 0 ? nameIdx : 1;
      const effectiveClassIdx = classIdx >= 0 ? classIdx : 2;

      const mapped = matrix
        .slice(1)
        .map((row) => ({
          exam_number: (row[effectiveNumIdx] ?? '').trim(),
          full_name: (row[effectiveNameIdx] ?? '').trim(),
          class_name: (row[effectiveClassIdx] ?? '').trim() || 'Umum',
          is_active: true,
        }))
        .filter((r) => r.exam_number.length >= 2 && r.full_name.length >= 2);

      if (mapped.length === 0) {
        setFeedback({
          type: 'err',
          text: 'Tidak ditemukan baris valid. Gunakan kolom: Nomor Peserta, Nama Lengkap, Kelas / Asal Madrasah.',
        });
        return;
      }

      const res = await fetch('/api/admin/participants/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ participants: mapped }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error ?? 'Impor massal gagal.' });
        return;
      }
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Impor selesai: ${data.added} peserta ditambahkan, ${data.skipped} duplikat dilewati.`,
      });
    } catch {
      setFeedback({ type: 'err', text: 'Gagal membaca file Excel/CSV. Pastikan format benar.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor peserta, nama, atau kelas..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#111827] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Template Excel
          </button>

          <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer transition-colors whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Import Excel / CSV
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportFile(f);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Tambah Peserta
          </button>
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

      {/* High-Density Data Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4">Nomor Peserta</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">Kelas / Asal Madrasah</th>
                <th className="py-3 px-4">Status Akun</th>
                <th className="py-3 px-4 text-right">Ujian Selesai</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                    Tidak ada peserta yang cocok dengan pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const doneCount = completedByParticipant.get(p.id) ?? 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-900/50 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-blue-300 whitespace-nowrap">
                        {p.exam_number}
                      </td>
                      <td className="py-3 px-4 font-medium text-white">{p.full_name}</td>
                      <td className="py-3 px-4 text-slate-300 text-xs">{p.class_name}</td>
                      <td className="py-3 px-4 text-xs">
                        <span className={p.is_active ? 'text-emerald-400' : 'text-slate-500'}>
                          {p.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-200">
                        {doneCount} mapel
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                            aria-label={`Edit ${p.full_name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(p)}
                            className="p-1.5 rounded-md hover:bg-red-950/60 text-slate-400 hover:text-red-400 transition-colors"
                            aria-label={`Hapus ${p.full_name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Participant Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-w-md w-full bg-[#111827] border border-slate-700 rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <h3 className="font-display text-base font-bold text-white">
                {editing ? 'Edit Data Peserta' : 'Tambah Peserta Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nomor Peserta
                </label>
                <input
                  type="text"
                  required
                  value={examNumber}
                  onChange={(e) => setExamNumber(e.target.value)}
                  placeholder="OMI-2026-009"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap sesuai kartu ujian"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Kelas / Asal Madrasah
                </label>
                <input
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="XII IPA 1 — MAN 1 Nusantara"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B1120] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                <span>Status Peserta Aktif (diizinkan login ujian)</span>
              </label>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
