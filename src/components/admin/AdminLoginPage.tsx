import { useEffect, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, ArrowLeft, KeyRound, AlertCircle } from 'lucide-react';
import type { InstitutionSettings } from '../../types/cbt';
import { SafeImage } from '../cbt/SafeImage';

interface AdminLoginPageProps {
  institution: InstitutionSettings;
  onAuthenticated: (token: string) => void;
  onBackToStudent: () => void;
}

export function AdminLoginPage({
  institution,
  onAuthenticated,
  onBackToStudent,
}: AdminLoginPageProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [envOverride, setEnvOverride] = useState(false);

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth/status')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setConfigured(Boolean(data.configured));
        setEnvOverride(Boolean(data.env_override));
      })
      .catch(() => {
        if (active) setError('Gagal memeriksa status autentikasi admin.');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (pin.trim().length < 4) {
      setError('PIN Admin minimal 4 karakter.');
      return;
    }

    if (!configured && pin.trim() !== confirmPin.trim()) {
      setError('Konfirmasi PIN tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = configured ? '/api/admin/auth/login' : '/api/admin/auth/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Autentikasi admin gagal.');
        return;
      }
      onAuthenticated(data.token as string);
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col">
      <header className="w-full border-b border-slate-800/90 bg-[#0F172A]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <SafeImage
              src={institution.logo_url}
              alt={institution.school_name}
              className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
              fallbackLabel=""
            />
            <span className="font-display font-bold text-sm sm:text-base text-white truncate">
              {institution.exam_event_name}
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToStudent}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Portal Peserta
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111827] border border-slate-800 rounded-xl p-6 sm:p-8">
          {statusLoading ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Memeriksa konfigurasi keamanan server...
            </div>
          ) : (
            <>
              <div className="flex items-start gap-4 mb-6 pb-5 border-b border-slate-800">
                <div className="w-11 h-11 rounded-lg bg-blue-600/15 border border-blue-500/40 flex items-center justify-center shrink-0">
                  {configured ? (
                    <Lock className="w-5 h-5 text-blue-400" />
                  ) : (
                    <KeyRound className="w-5 h-5 text-emerald-400" />
                  )}
                </div>
                <div>
                  <h1 className="font-display text-lg font-bold text-white">
                    {configured
                      ? 'Login Administrator & Proktor'
                      : 'Aktivasi PIN Admin Pertama Kali'}
                  </h1>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {configured
                      ? 'Masukkan PIN proktor untuk mengelola peserta, bank soal, jadwal, dan rekap nilai.'
                      : 'Belum ada PIN Admin tersimpan. Buat PIN baru Anda sekarang untuk mengunci akses Panel Proktor.'}
                  </p>
                </div>
              </div>

              {!configured && (
                <div className="mb-5 p-3.5 rounded-lg bg-emerald-950/35 border border-emerald-700/50 flex items-start gap-2.5 text-xs text-emerald-200 leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    PIN akan dienkripsi menggunakan hash scrypt di sisi server. Pengaturan ini hanya dapat dilakukan satu kali.
                  </span>
                </div>
              )}

              {envOverride && (
                <div className="mb-5 p-3.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300">
                  PIN Admin dikelola melalui konfigurasi secret server (<span className="font-mono">ADMIN_PIN</span>).
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="admin_pin" className="block text-sm font-medium text-slate-200 mb-2">
                    {configured ? 'PIN / Password Admin' : 'Buat PIN Admin Baru (min. 4 karakter)'}
                  </label>
                  <input
                    id="admin_pin"
                    type="password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Masukkan PIN rahasia"
                    autoFocus
                    className="w-full px-4 py-3 rounded-lg bg-[#0B1120] border border-slate-700 text-slate-100 font-mono text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                  />
                </div>

                {!configured && (
                  <div>
                    <label
                      htmlFor="confirm_admin_pin"
                      className="block text-sm font-medium text-slate-200 mb-2"
                    >
                      Konfirmasi PIN Admin
                    </label>
                    <input
                      id="confirm_admin_pin"
                      type="password"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="Ulangi PIN baru"
                      className="w-full px-4 py-3 rounded-lg bg-[#0B1120] border border-slate-700 text-slate-100 font-mono text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                    />
                  </div>
                )}

                {error && (
                  <div className="p-3 rounded-lg bg-red-950/50 border border-red-700/60 flex items-center gap-2 text-xs text-red-200">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
                >
                  {submitting
                    ? 'Memproses...'
                    : configured
                      ? 'Masuk Dashboard Proktor'
                      : 'Simpan PIN & Masuk Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
