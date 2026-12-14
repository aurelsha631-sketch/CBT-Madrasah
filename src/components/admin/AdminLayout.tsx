import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Clock,
  CalendarClock,
  BookOpenText,
  CreditCard,
  BarChart3,
  RotateCcw,
  Database,
  LogOut,
  RefreshCw,
  ArrowLeft,
  Shuffle,
  Plug,
} from 'lucide-react';
import type { AdminOverviewResponse } from '../../types/cbt';
import { SafeImage } from '../cbt/SafeImage';
import { DashboardSettingsTab } from './DashboardSettingsTab';
import { ParticipantsTab } from './ParticipantsTab';
import { ScheduleDurationTab } from './ScheduleDurationTab';
import { ExamsTab } from './ExamsTab';
import { QuestionsTab } from './QuestionsTab';
import { ExamCardTab } from './ExamCardTab';
import { RandomizeAnswersTab } from './RandomizeAnswersTab';
import { ResultsTab } from './ResultsTab';
import { ResetTab } from './ResetTab';
import { SupabaseSettingsTab } from './SupabaseSettingsTab';
import { ArchitectureSqlTab } from './ArchitectureSqlTab';

type AdminTabId =
  | 'dashboard'
  | 'peserta'
  | 'jadwal'
  | 'ujian'
  | 'soal'
  | 'kartu'
  | 'acak'
  | 'nilai'
  | 'reset'
  | 'supabase'
  | 'arsitektur';

interface AdminLayoutProps {
  adminToken: string;
  onLogout: () => void;
  onOpenStudentPortal: () => void;
}

const NAV_ITEMS: Array<{ id: AdminTabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard & Profil', icon: LayoutDashboard },
  { id: 'peserta', label: 'Manajemen Peserta', icon: Users },
  { id: 'jadwal', label: 'Jadwal & Durasi Ujian', icon: Clock },
  { id: 'ujian', label: 'Daftar Ujian', icon: CalendarClock },
  { id: 'soal', label: 'Bank Soal (KaTeX)', icon: BookOpenText },
  { id: 'kartu', label: 'Cetak Kartu Ujian (ukuran ID CARD)', icon: CreditCard },
  { id: 'acak', label: 'Acak Jawaban', icon: Shuffle },
  { id: 'nilai', label: 'Rekap Nilai', icon: BarChart3 },
  { id: 'reset', label: 'Reset Peserta', icon: RotateCcw },
  { id: 'supabase', label: 'Koneksi Supabase', icon: Plug },
  { id: 'arsitektur', label: 'Arsitektur & SQL', icon: Database },
];

export function AdminLayout({
  adminToken,
  onLogout,
  onOpenStudentPortal,
}: AdminLayoutProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');
  const [questionExamId, setQuestionExamId] = useState<string | undefined>(undefined);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      if (!res.ok) {
        setError('Gagal memuat data dashboard proktor.');
        return;
      }
      const data = (await res.json()) as AdminOverviewResponse;
      setOverview(data);
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [adminToken, onLogout]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col lg:flex-row">
      {/* Left Sidebar (260px on Desktop) */}
      <aside className="no-print w-full lg:w-64 shrink-0 bg-[#0F172A] border-b lg:border-b-0 lg:border-r border-slate-800/90 flex flex-col">
        <div className="px-5 h-16 border-b border-slate-800/90 flex items-center gap-3">
          {overview && (
            <SafeImage
              src={overview.institution.logo_url}
              alt={overview.institution.school_name}
              className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
              fallbackLabel=""
            />
          )}
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white truncate">
              Panel Proktor CBT
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {overview?.institution.school_name ?? 'Memuat...'}
            </p>
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap lg:whitespace-normal text-left shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/90 hidden lg:flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onOpenStudentPortal}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Buka Portal Peserta</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-red-300 hover:bg-red-950/50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="no-print h-16 px-6 border-b border-slate-800/90 bg-[#0F172A]/80 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-400 hidden sm:inline">Administrator</span>
            <span className="text-slate-600 hidden sm:inline">/</span>
            <h1 className="font-display font-bold text-white truncate">
              {currentNav?.label ?? 'Dashboard'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-red-300 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="py-20 text-center text-sm text-slate-400">
              Memuat data panel proktor...
            </div>
          ) : error || !overview ? (
            <div className="p-6 rounded-xl bg-red-950/40 border border-red-800 text-sm text-red-200">
              {error ?? 'Gagal memuat data.'}
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardSettingsTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'peserta' && (
                <ParticipantsTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'jadwal' && (
                <ScheduleDurationTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'ujian' && (
                <ExamsTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                  onManageQuestions={(examId) => {
                    setQuestionExamId(examId);
                    setActiveTab('soal');
                  }}
                  onManageRandomize={(examId) => {
                    setQuestionExamId(examId);
                    setActiveTab('acak');
                  }}
                />
              )}
              {activeTab === 'soal' && (
                <QuestionsTab
                  overview={overview}
                  adminToken={adminToken}
                  initialExamId={questionExamId}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'kartu' && (
                <ExamCardTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'acak' && (
                <RandomizeAnswersTab
                  overview={overview}
                  adminToken={adminToken}
                  initialExamId={questionExamId}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'nilai' && (
                <ResultsTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'reset' && (
                <ResetTab
                  overview={overview}
                  adminToken={adminToken}
                  onRefresh={loadOverview}
                />
              )}
              {activeTab === 'supabase' && (
                <SupabaseSettingsTab adminToken={adminToken} />
              )}
              {activeTab === 'arsitektur' && <ArchitectureSqlTab />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
