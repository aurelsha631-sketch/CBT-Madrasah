import { useCallback, useEffect, useState } from 'react';
import type {
  ExamResult,
  PublicBootstrapResponse,
  StudentLoginSuccess,
} from './types/cbt';
import { StudentLoginPage } from './components/student/StudentLoginPage';
import { ExamWorkspace } from './components/student/ExamWorkspace';
import { ExamResultPage } from './components/student/ExamResultPage';
import { AdminLoginPage } from './components/admin/AdminLoginPage';
import { AdminLayout } from './components/admin/AdminLayout';

type AppView =
  | 'student_login'
  | 'student_exam'
  | 'student_result'
  | 'admin_login'
  | 'admin_dashboard';

export default function App() {
  const [view, setView] = useState<AppView>('student_login');
  const [bootstrap, setBootstrap] = useState<PublicBootstrapResponse | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  // Tokens and active sessions kept strictly in React memory (never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [studentSession, setStudentSession] = useState<StudentLoginSuccess | null>(null);
  const [examResult, setExamResult] = useState<ExamResult | null>(null);
  const [resetBanner, setResetBanner] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    setBootstrapError(null);
    try {
      const res = await fetch('/api/public/bootstrap');
      if (!res.ok) {
        throw new Error('Gagal memuat konfigurasi ujian.');
      }
      const data = (await res.json()) as PublicBootstrapResponse;
      setBootstrap(data);
    } catch {
      setBootstrapError('Server CBT belum merespons. Silakan muat ulang halaman.');
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const handleReturnToStudentLogin = useCallback(() => {
    setStudentSession(null);
    setExamResult(null);
    setView('student_login');
    void loadBootstrap();
  }, [loadBootstrap]);

  if (loadingBootstrap) {
    return (
      <div className="min-h-screen bg-[#0B1120] text-slate-300 flex items-center justify-center p-6">
        <p className="text-sm">Memuat sistem Computer Based Test...</p>
      </div>
    );
  }

  if (bootstrapError || !bootstrap) {
    return (
      <div className="min-h-screen bg-[#0B1120] text-slate-200 flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-sm text-red-300">{bootstrapError ?? 'Gagal memuat data awal.'}</p>
        <button
          type="button"
          onClick={() => {
            setLoadingBootstrap(true);
            void loadBootstrap();
          }}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (view === 'student_exam' && studentSession) {
    return (
      <ExamWorkspace
        sessionData={studentSession}
        onFinished={(result) => {
          setExamResult(result);
          setView('student_result');
        }}
        onSessionReset={() => {
          setResetBanner(
            'Sesi ujian Anda telah di-reset oleh proktor. Silakan login kembali untuk memulai ulang.',
          );
          handleReturnToStudentLogin();
        }}
      />
    );
  }

  if (view === 'student_result' && studentSession && examResult) {
    return (
      <ExamResultPage
        institution={studentSession.institution}
        participant={studentSession.participant}
        exam={studentSession.exam}
        result={examResult}
        onLogout={handleReturnToStudentLogin}
      />
    );
  }

  if (view === 'admin_login') {
    return (
      <AdminLoginPage
        institution={bootstrap.institution}
        onAuthenticated={(token) => {
          setAdminToken(token);
          setView('admin_dashboard');
        }}
        onBackToStudent={handleReturnToStudentLogin}
      />
    );
  }

  if (view === 'admin_dashboard' && adminToken) {
    return (
      <AdminLayout
        adminToken={adminToken}
        onLogout={() => {
          setAdminToken(null);
          setView('admin_login');
        }}
        onOpenStudentPortal={handleReturnToStudentLogin}
      />
    );
  }

  return (
    <>
      {resetBanner && (
        <div className="bg-amber-950/90 border-b border-amber-700 px-6 py-3 text-center text-xs text-amber-100 flex items-center justify-center gap-4">
          <span>{resetBanner}</span>
          <button
            type="button"
            onClick={() => setResetBanner(null)}
            className="underline font-semibold text-amber-200"
          >
            Tutup
          </button>
        </div>
      )}
      <StudentLoginPage
        bootstrap={bootstrap}
        onLoginSuccess={(payload) => {
          setResetBanner(null);
          setStudentSession(payload);
          setExamResult(null);
          setView('student_exam');
        }}
        onOpenAdmin={() => {
          if (adminToken) {
            setView('admin_dashboard');
          } else {
            setView('admin_login');
          }
        }}
      />
    </>
  );
}
