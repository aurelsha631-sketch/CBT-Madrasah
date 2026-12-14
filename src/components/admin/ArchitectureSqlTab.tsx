import { useState } from 'react';
import { Copy, Check, Download, Database, ShieldCheck, FileText } from 'lucide-react';
import { SUPABASE_DDL_SQL } from '../../lib/supabase-schema-sql';
import { PRD_MARKDOWN, PRD_SECTIONS } from '../../lib/prd-document';

type ArchitectureSubMenu = 'sql' | 'prd';

export function ArchitectureSqlTab() {
  const [activeSubMenu, setActiveSubMenu] = useState<ArchitectureSubMenu>('sql');
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedPrd, setCopiedPrd] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_DDL_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // clipboard fallback ignored
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([SUPABASE_DDL_SQL], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cbt_madrasah_supabase_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyPrd = async () => {
    try {
      await navigator.clipboard.writeText(PRD_MARKDOWN);
      setCopiedPrd(true);
      setTimeout(() => setCopiedPrd(false), 2500);
    } catch {
      // clipboard fallback ignored
    }
  };

  const handleDownloadPrd = () => {
    const blob = new Blob([PRD_MARKDOWN], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'PRD_CBT_Sekolah_Madrasah.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-blue-400">
            <ShieldCheck className="w-4 h-4" />
            <h3 className="text-sm font-semibold text-white">Protokol Anti-Kecurangan</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Fullscreen API enforcement, deteksi visibilitychange/blur ≥ 5 detik, toleransi maksimal 2 peringatan (pelanggaran ke-3 force submit otomatis), serta pemblokiran klik kanan, salin-tempel, dan pintasan DevTools.
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400">
            <Database className="w-4 h-4" />
            <h3 className="text-sm font-semibold text-white">Ketahanan Jaringan &amp; Offline</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Auto-save lokal instan per butir soal ke memori peramban disertai sinkronisasi asinkron (debounced sync) ke server serta rekonsiliasi waktu server berkala tiap 30 detik.
          </p>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-amber-400">
            <ShieldCheck className="w-4 h-4" />
            <h3 className="text-sm font-semibold text-white">Isolasi Kunci Jawaban</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Kolom correct_answer dan kunci tipe soal lainnya tidak pernah dikirim ke klien siswa. Penilaian berbobot (0–100) serta acak jawaban dilakukan sepenuhnya di server menggunakan token Bearer bertanda tangan HMAC.
          </p>
        </div>
      </div>

      <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-white">
              {activeSubMenu === 'sql'
                ? 'Cetak Biru Skema Database Relasional (PostgreSQL 16 / Supabase DDL)'
                : 'Product Requirements Document (PRD) — Aplikasi Web CBT Sekolah/Madrasah'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {activeSubMenu === 'sql'
                ? '7 tabel inti beserta indeks konkurensi, konfigurasi 6 tipe soal, acak jawaban, dan kebijakan Row Level Security (RLS).'
                : 'Spesifikasi arsitektur sistem, protokol anti-kecurangan, alur peserta, serta manajemen proktor.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sub Menu "Supabase SQL DDL" & "Dokumen PRD" di sebelah kiri "Salin SQL" */}
            <div
              role="tablist"
              aria-label="Sub Menu Arsitektur & Dokumen"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B1120] border border-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSubMenu === 'sql'}
                onClick={() => setActiveSubMenu('sql')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSubMenu === 'sql'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Supabase SQL DDL</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSubMenu === 'prd'}
                onClick={() => setActiveSubMenu('prd')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSubMenu === 'prd'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Dokumen PRD</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              {copiedSql ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedSql ? 'Tersalin' : 'Salin SQL'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh .SQL</span>
            </button>
          </div>
        </div>

        {activeSubMenu === 'sql' ? (
          <pre className="p-5 overflow-x-auto text-xs font-mono text-slate-300 bg-[#0B1120] leading-relaxed max-h-[560px]">
            <code>{SUPABASE_DDL_SQL}</code>
          </pre>
        ) : (
          <div className="p-6 bg-[#0B1120] space-y-5 max-h-[640px] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <p className="font-mono text-[11px] text-blue-400">
                  DOKUMEN SPESIFIKASI PRODUK · VERSI 2.0
                </p>
                <h4 className="font-display text-base font-bold text-white mt-0.5">
                  Product Requirements Document (PRD) — CBT Sekolah / Madrasah
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPrd()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
                >
                  {copiedPrd ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedPrd ? 'PRD Tersalin' : 'Salin PRD'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPrd}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PRD (.md)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PRD_SECTIONS.map((sec) => (
                <article
                  key={sec.id}
                  className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-blue-400 bg-blue-950/50 border border-blue-800/60 px-2 py-0.5 rounded">
                      {sec.code}
                    </span>
                    <h5 className="font-display text-sm font-bold text-white">{sec.title}</h5>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{sec.summary}</p>
                  <ul className="space-y-2 pt-1 border-t border-slate-800/80">
                    {sec.items.map((item, idx) => (
                      <li key={idx} className="text-xs text-slate-400 leading-relaxed flex gap-2">
                        <span className="text-blue-400 font-mono shrink-0">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
