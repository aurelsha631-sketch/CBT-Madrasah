import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { CBTDatabaseState } from './store.ts';
import {
  DEFAULT_RANDOMIZE_ANSWERS,
  type Exam,
  type ExamResult,
  type ExamSession,
  type InstitutionSettings,
  type OptionKey,
  type Participant,
  type PassingStatus,
  type Question,
  type QuestionType,
  type StudentAnswer,
  type SupabasePullSummary,
  type SupabaseStatusResponse,
  type SupabaseSyncSummary,
  type SupabaseTableCheck,
  type SupabaseTestResult,
} from '../src/types/cbt.ts';

const SUPABASE_HOST_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}\.supabase\.co$/;
const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CORE_TABLES = [
  'institution_settings',
  'exams',
  'participants',
  'questions',
  'exam_sessions',
  'student_answers',
  'exam_results',
] as const;

export type CoreTableName = (typeof CORE_TABLES)[number];

// Transient in-memory API keys configured by an authenticated Admin during a live session.
const runtimeMemoryKeys: {
  anonKey: string;
  serviceRoleKey: string;
} = {
  anonKey: '',
  serviceRoleKey: '',
};

export function validateSupabaseProjectUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port) return null;
  if (parsed.search || parsed.hash) return null;
  if (parsed.pathname && parsed.pathname !== '/') return null;

  const host = parsed.hostname.toLowerCase();
  if (!SUPABASE_HOST_PATTERN.test(host)) {
    return null;
  }
  return `https://${host}`;
}

export function validateStorageBucketName(rawBucket: string): string | null {
  const clean = rawBucket.trim().toLowerCase();
  if (!BUCKET_NAME_PATTERN.test(clean)) return null;
  return clean;
}

export function saveSupabaseEnvVars(opts: {
  projectUrl?: string;
  anonKey?: string;
  serviceRoleKey?: string;
}): void {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    let content = '';
    if (fs.existsSync(envPath)) {
      content = fs.readFileSync(envPath, 'utf8');
    } else {
      const examplePath = path.resolve(process.cwd(), '.env.example');
      if (fs.existsSync(examplePath)) {
        content = fs.readFileSync(examplePath, 'utf8');
      }
    }

    const setOrAppend = (key: string, val: string) => {
      const regex = new RegExp(`^${key}=.*$`, 'm');
      if (regex.test(content)) {
        content = content.replace(regex, `${key}=${val}`);
      } else {
        content = `${content.trim()}\n${key}=${val}\n`;
      }
      process.env[key] = val;
    };

    if (opts.projectUrl !== undefined && opts.projectUrl.trim()) {
      setOrAppend('SUPABASE_URL', opts.projectUrl.trim());
    }
    if (opts.anonKey !== undefined && opts.anonKey.trim()) {
      setOrAppend('SUPABASE_ANON_KEY', opts.anonKey.trim());
    }
    if (opts.serviceRoleKey !== undefined && opts.serviceRoleKey.trim()) {
      setOrAppend('SUPABASE_SERVICE_ROLE_KEY', opts.serviceRoleKey.trim());
    }

    fs.writeFileSync(envPath, content.trim() + '\n', 'utf8');
  } catch (err) {
    console.warn('[Supabase Env Warning] Gagal menyimpan ke file .env:', err);
  }
}

export function clearSupabaseEnvVars(): void {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      let content = fs.readFileSync(envPath, 'utf8');
      content = content.replace(/^SUPABASE_ANON_KEY=.*$/m, 'SUPABASE_ANON_KEY=');
      content = content.replace(/^SUPABASE_SERVICE_ROLE_KEY=.*$/m, 'SUPABASE_SERVICE_ROLE_KEY=');
      fs.writeFileSync(envPath, content.trim() + '\n', 'utf8');
    }
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  } catch (err) {
    console.warn('[Supabase Env Warning] Gagal membersihkan .env:', err);
  }
}

export function setRuntimeSupabaseKeys(opts: {
  anonKey?: string;
  serviceRoleKey?: string;
  persistToEnv?: boolean;
}): void {
  if (typeof opts.anonKey === 'string' && opts.anonKey.trim()) {
    runtimeMemoryKeys.anonKey = opts.anonKey.trim();
  }
  if (typeof opts.serviceRoleKey === 'string' && opts.serviceRoleKey.trim()) {
    runtimeMemoryKeys.serviceRoleKey = opts.serviceRoleKey.trim();
  }

  if (opts.persistToEnv) {
    saveSupabaseEnvVars({
      anonKey: opts.anonKey,
      serviceRoleKey: opts.serviceRoleKey,
    });
  }
}

export function clearRuntimeSupabaseKeys(): void {
  runtimeMemoryKeys.anonKey = '';
  runtimeMemoryKeys.serviceRoleKey = '';
  clearSupabaseEnvVars();
}

export function resolveEffectiveCredentials(store: CBTDatabaseState): {
  projectUrl: string;
  storageBucket: string;
  anonKey: string;
  serviceRoleKey: string;
  activeKey: string;
  urlSource: 'env' | 'admin' | 'none';
  anonSource: 'env' | 'runtime' | 'none';
  serviceSource: 'env' | 'runtime' | 'none';
} {
  const envUrlRaw = (process.env.SUPABASE_URL ?? '').trim();
  const envUrl = envUrlRaw ? validateSupabaseProjectUrl(envUrlRaw) ?? '' : '';
  const storedUrlRaw = (store.supabase_config?.project_url ?? '').trim();
  const storedUrl = storedUrlRaw ? validateSupabaseProjectUrl(storedUrlRaw) ?? '' : '';

  const projectUrl = envUrl || storedUrl;
  const urlSource = envUrl ? 'env' : storedUrl ? 'admin' : 'none';

  const envAnon = (process.env.SUPABASE_ANON_KEY ?? '').trim();
  const envService = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const anonKey = envAnon || runtimeMemoryKeys.anonKey;
  const serviceRoleKey = envService || runtimeMemoryKeys.serviceRoleKey;

  const anonSource = envAnon ? 'env' : runtimeMemoryKeys.anonKey ? 'runtime' : 'none';
  const serviceSource = envService
    ? 'env'
    : runtimeMemoryKeys.serviceRoleKey
      ? 'runtime'
      : 'none';

  const storageBucket =
    validateStorageBucketName(store.supabase_config?.storage_bucket ?? 'cbt-media') ?? 'cbt-media';

  return {
    projectUrl,
    storageBucket,
    anonKey,
    serviceRoleKey,
    activeKey: serviceRoleKey || anonKey,
    urlSource,
    anonSource,
    serviceSource,
  };
}

export function getSupabasePublicStatus(store: CBTDatabaseState): SupabaseStatusResponse {
  const creds = resolveEffectiveCredentials(store);
  const cfg = store.supabase_config ?? {
    project_url: '',
    storage_bucket: 'cbt-media',
    auto_sync_enabled: true,
    last_tested_at: null,
    last_sync_at: null,
    last_pulled_at: null,
    last_status: 'unconfigured' as const,
    last_message: '',
  };

  return {
    project_url: creds.projectUrl,
    storage_bucket: creds.storageBucket,
    auto_sync_enabled: cfg.auto_sync_enabled !== false,
    url_source: creds.urlSource,
    anon_key_source: creds.anonSource,
    service_key_source: creds.serviceSource,
    has_anon_key: Boolean(creds.anonKey),
    has_service_role_key: Boolean(creds.serviceRoleKey),
    env_configured: Boolean(
      (process.env.SUPABASE_URL ?? '').trim() &&
        ((process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim() ||
          (process.env.SUPABASE_ANON_KEY ?? '').trim()),
    ),
    last_tested_at: cfg.last_tested_at,
    last_sync_at: cfg.last_sync_at,
    last_pulled_at: cfg.last_pulled_at ?? null,
    last_status: creds.projectUrl && creds.activeKey ? cfg.last_status : 'unconfigured',
    last_message: cfg.last_message,
    local_counts: {
      institution: store.institution ? 1 : 0,
      exams: store.exams.length,
      participants: store.participants.length,
      questions: store.questions.length,
      exam_sessions: store.exam_sessions.length,
      student_answers: store.student_answers.length,
      exam_results: store.exam_results.length,
    },
  };
}

export function toDeterministicUuid(rawId: string): string {
  if (UUID_PATTERN.test(rawId)) return rawId.toLowerCase();
  const hex = crypto.createHash('sha256').update(`cbt-madrasah:${rawId}`).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `a${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

function sanitizeInet(rawIp: string | null | undefined): string {
  if (!rawIp) return '127.0.0.1';
  const clean = rawIp.replace(/^::ffff:/, '').trim();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(clean) || clean === '::1') {
    return clean;
  }
  return '127.0.0.1';
}

async function safeSupabaseFetch(
  projectUrl: string,
  pathAndQuery: string,
  apiKey: string,
  init?: RequestInit,
): Promise<Response> {
  const safeBase = validateSupabaseProjectUrl(projectUrl);
  if (!safeBase) {
    throw new Error('URL Project Supabase tidak valid (harus https://<project-ref>.supabase.co).');
  }
  const targetUrl = new URL(pathAndQuery, `${safeBase}/`);
  if (targetUrl.origin !== safeBase) {
    throw new Error('Target endpoint Supabase tidak diizinkan.');
  }

  return fetch(targetUrl.toString(), {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
      ...(init?.headers ?? {}),
    },
  });
}

export async function testSupabaseConnection(
  store: CBTDatabaseState,
): Promise<SupabaseTestResult> {
  const creds = resolveEffectiveCredentials(store);
  const testedAt = new Date().toISOString();

  if (!creds.projectUrl) {
    return {
      ok: false,
      latency_ms: 0,
      message: 'Supabase Project URL belum diisi.',
      tables: [],
      storage_bucket_ready: false,
      storage_detail: 'Belum diperiksa',
      tested_at: testedAt,
    };
  }
  if (!creds.activeKey) {
    return {
      ok: false,
      latency_ms: 0,
      message: 'API Key Supabase (Service Role Key atau Anon Key) belum dikonfigurasi.',
      tables: [],
      storage_bucket_ready: false,
      storage_detail: 'Belum diperiksa',
      tested_at: testedAt,
    };
  }

  const startedAt = Date.now();
  const tables: SupabaseTableCheck[] = [];

  for (const table of CORE_TABLES) {
    try {
      const res = await safeSupabaseFetch(
        creds.projectUrl,
        `/rest/v1/${table}?select=id&limit=1`,
        creds.activeKey,
        { method: 'GET' },
      );
      if (res.ok) {
        tables.push({ table, ready: true, detail: 'Tabel siap & dapat diakses' });
      } else if (res.status === 401 || res.status === 403) {
        tables.push({
          table,
          ready: false,
          detail: 'Ditolak oleh RLS / API Key (gunakan Service Role Key untuk operasi penuh)',
        });
      } else if (res.status === 404) {
        tables.push({
          table,
          ready: false,
          detail: 'Tabel belum dibuat — jalankan skrip Supabase SQL DDL',
        });
      } else {
        tables.push({
          table,
          ready: false,
          detail: `Respon HTTP ${res.status}`,
        });
      }
    } catch {
      tables.push({
        table,
        ready: false,
        detail: 'Gagal menjangkau endpoint Supabase (timeout / jaringan)',
      });
    }
  }

  let storageReady = false;
  let storageDetail = 'Belum diperiksa';
  try {
    const bucketRes = await safeSupabaseFetch(
      creds.projectUrl,
      `/storage/v1/bucket/${encodeURIComponent(creds.storageBucket)}`,
      creds.activeKey,
      { method: 'GET' },
    );
    if (bucketRes.ok) {
      storageReady = true;
      storageDetail = `Bucket "${creds.storageBucket}" aktif dan siap digunakan`;
    } else if (bucketRes.status === 404) {
      storageDetail = `Bucket "${creds.storageBucket}" belum dibuat di Supabase Storage`;
    } else if (bucketRes.status === 401 || bucketRes.status === 403) {
      storageDetail = `Perlu Service Role Key untuk memeriksa metadata bucket "${creds.storageBucket}"`;
    } else {
      storageDetail = `Status bucket HTTP ${bucketRes.status}`;
    }
  } catch {
    storageDetail = 'Gagal memeriksa Supabase Storage Bucket';
  }

  const latencyMs = Date.now() - startedAt;
  const readyCount = tables.filter((t) => t.ready).length;
  const ok = readyCount === CORE_TABLES.length;

  const message = ok
    ? `Terhubung ke Supabase (7/7 tabel siap · ${latencyMs} ms).`
    : readyCount > 0
      ? `Koneksi berhasil, namun baru ${readyCount}/${CORE_TABLES.length} tabel yang siap. Jalankan Supabase SQL DDL lengkap.`
      : 'Gagal mengakses tabel Supabase. Periksa URL Project, Service Role Key, atau jalankan SQL DDL terlebih dahulu.';

  return {
    ok,
    latency_ms: latencyMs,
    message,
    tables,
    storage_bucket_ready: storageReady,
    storage_detail: storageDetail,
    tested_at: testedAt,
  };
}

async function upsertSupabaseTable(
  projectUrl: string,
  serviceKey: string,
  table: string,
  rows: Record<string, unknown>[],
  onConflict = 'id',
): Promise<number> {
  if (rows.length === 0) return 0;
  const CHUNK_SIZE = 100;
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const res = await safeSupabaseFetch(
      projectUrl,
      `/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`,
      serviceKey,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(chunk),
      },
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(
        `Gagal sinkron tabel "${table}" (HTTP ${res.status})${errText ? `: ${errText.slice(0, 160)}` : ''}`,
      );
    }
  }
  return rows.length;
}

async function deleteSupabaseRow(
  projectUrl: string,
  serviceKey: string,
  table: string,
  id: string,
): Promise<boolean> {
  const uuid = toDeterministicUuid(id);
  const res = await safeSupabaseFetch(
    projectUrl,
    `/rest/v1/${table}?id=eq.${encodeURIComponent(uuid)}`,
    serviceKey,
    { method: 'DELETE' },
  );
  return res.ok;
}

async function fetchSupabaseTable<T = Record<string, unknown>>(
  projectUrl: string,
  serviceKey: string,
  table: string,
): Promise<T[]> {
  const res = await safeSupabaseFetch(
    projectUrl,
    `/rest/v1/${table}?select=*&limit=5000`,
    serviceKey,
    { method: 'GET' },
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Gagal membaca tabel "${table}" dari Supabase (HTTP ${res.status})${errText ? `: ${errText.slice(0, 160)}` : ''}`,
    );
  }
  return (await res.json()) as T[];
}

export function formatInstitutionRow(
  institution: InstitutionSettings,
  adminPinHash?: string | null,
): Record<string, unknown> {
  return {
    id: toDeterministicUuid(institution.id || 'inst-default'),
    school_name: institution.school_name,
    logo_url: institution.logo_url ?? null,
    academic_year: institution.academic_year,
    exam_event_name: institution.exam_event_name,
    default_passing_score: institution.default_passing_score,
    cheat_audio_enabled: institution.cheat_audio_enabled ?? true,
    cheat_audio_volume: institution.cheat_audio_volume ?? 80,
    selected_class_level: institution.selected_class_level ?? '',
    admin_pin_hash: adminPinHash ?? 'managed-by-server-env',
    updated_at: new Date().toISOString(),
  };
}

export function formatExamRow(e: Exam): Record<string, unknown> {
  return {
    id: toDeterministicUuid(e.id),
    title: e.title,
    subject_name: e.subject_name,
    duration_minutes: e.duration_minutes,
    passing_score: e.passing_score,
    exam_date: e.exam_date,
    start_time_window: e.start_time_window ?? '08:00',
    end_time_window: e.end_time_window ?? '10:00',
    session_label: e.session_label ?? 'Sesi 1 — Pagi',
    is_active: Boolean(e.is_active),
    randomize_questions: Boolean(e.randomize_questions),
    randomize_answers: e.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS,
    created_at: e.created_at || new Date().toISOString(),
  };
}

export function formatParticipantRow(p: Participant): Record<string, unknown> {
  return {
    id: toDeterministicUuid(p.id),
    exam_number: p.exam_number,
    full_name: p.full_name,
    class_name: p.class_name,
    photo_url: p.photo_url ?? null,
    is_active: Boolean(p.is_active),
    created_at: p.created_at || new Date().toISOString(),
  };
}

export function formatQuestionRow(q: Question): Record<string, unknown> {
  return {
    id: toDeterministicUuid(q.id),
    exam_id: toDeterministicUuid(q.exam_id),
    question_number: q.question_number,
    question_type: q.question_type ?? 'multiple_choice',
    class_level: q.class_level ?? '',
    question_text: q.question_text,
    image_url: q.image_url ?? null,
    option_a: q.option_a ?? '',
    option_b: q.option_b ?? '',
    option_c: q.option_c ?? '',
    option_d: q.option_d ?? '',
    option_e: q.option_e ?? '',
    option_a_image: q.option_a_image ?? null,
    option_b_image: q.option_b_image ?? null,
    option_c_image: q.option_c_image ?? null,
    option_d_image: q.option_d_image ?? null,
    option_e_image: q.option_e_image ?? null,
    correct_answer:
      q.correct_answer && ['A', 'B', 'C', 'D', 'E'].includes(q.correct_answer)
        ? q.correct_answer
        : null,
    question_config: {
      correct_answers: q.correct_answers ?? [],
      matching_pairs: q.matching_pairs ?? [],
      true_false_statements: q.true_false_statements ?? [],
      accepted_answers: q.accepted_answers ?? [],
      essay_rubric: q.essay_rubric ?? '',
      essay_keywords: q.essay_keywords ?? [],
    },
    randomize_options: q.randomize_options ?? null,
    score_weight: q.score_weight > 0 ? q.score_weight : 10,
  };
}

export function formatSessionRow(s: ExamSession): Record<string, unknown> {
  return {
    id: toDeterministicUuid(s.id),
    exam_id: toDeterministicUuid(s.exam_id),
    participant_id: toDeterministicUuid(s.participant_id),
    start_time: s.start_time,
    end_time: s.end_time ?? null,
    remaining_seconds: s.remaining_seconds,
    is_completed: Boolean(s.is_completed),
    violations_count: s.violations_count ?? 0,
    flagged_cheating: Boolean(s.flagged_cheating),
    ip_address: sanitizeInet(s.ip_address),
  };
}

export function formatAnswerRow(a: StudentAnswer): Record<string, unknown> {
  return {
    id: toDeterministicUuid(a.id || `${a.session_id}:${a.question_id}`),
    session_id: toDeterministicUuid(a.session_id),
    question_id: toDeterministicUuid(a.question_id),
    selected_option:
      a.selected_option && ['A', 'B', 'C', 'D', 'E'].includes(a.selected_option)
        ? a.selected_option
        : null,
    answer_payload: {
      selected_options: a.selected_options ?? [],
      matching_answers: a.matching_answers ?? {},
      true_false_answers: a.true_false_answers ?? {},
      text_answer: a.text_answer ?? '',
    },
    manual_score:
      typeof a.manual_score === 'number' && !Number.isNaN(a.manual_score) ? a.manual_score : null,
    proctor_note: a.proctor_note ?? '',
    is_doubtful: Boolean(a.is_doubtful),
    updated_at: a.updated_at || new Date().toISOString(),
  };
}

export function formatResultRow(r: ExamResult): Record<string, unknown> {
  return {
    id: toDeterministicUuid(r.id),
    exam_id: toDeterministicUuid(r.exam_id),
    participant_id: toDeterministicUuid(r.participant_id),
    total_correct: r.total_correct ?? 0,
    total_wrong: r.total_wrong ?? 0,
    total_empty: r.total_empty ?? 0,
    final_score: r.final_score ?? 0,
    passing_status: r.passing_status ?? 'Belum Lulus',
    completed_at: r.completed_at || new Date().toISOString(),
  };
}

/**
 * PUSH: Sinkronkan seluruh 7 data tabel dari memori aplikasi ke Supabase secara utuh.
 */
export async function syncLocalStoreToSupabase(
  store: CBTDatabaseState,
): Promise<SupabaseSyncSummary> {
  const creds = resolveEffectiveCredentials(store);
  if (!creds.projectUrl) {
    throw new Error('Supabase Project URL belum dikonfigurasi.');
  }
  if (!creds.serviceRoleKey) {
    throw new Error(
      'Sinkronisasi 7 tabel Supabase membutuhkan SUPABASE_SERVICE_ROLE_KEY (Server Secrets atau sesi admin) untuk melewati otorisasi Row Level Security (RLS).',
    );
  }

  // 1. institution_settings
  const instRow = formatInstitutionRow(store.institution, store.admin_pin_hash);

  // 2. exams
  const examRows = store.exams.map(formatExamRow);

  // 3. participants
  const participantRows = store.participants.map(formatParticipantRow);

  // 4. questions
  const questionRows = store.questions.map(formatQuestionRow);

  // 5. exam_sessions
  const sessionRows = store.exam_sessions.map(formatSessionRow);

  // 6. student_answers (defensive filtering for FK integrity)
  const validSessionUuids = new Set(sessionRows.map((s) => s.id as string));
  const validQuestionUuids = new Set(questionRows.map((q) => q.id as string));
  const answerRows = store.student_answers
    .map(formatAnswerRow)
    .filter(
      (a) =>
        validSessionUuids.has(a.session_id as string) &&
        validQuestionUuids.has(a.question_id as string),
    );

  // 7. exam_results (defensive filtering for FK integrity)
  const validExamUuids = new Set(examRows.map((e) => e.id as string));
  const validParticipantUuids = new Set(participantRows.map((p) => p.id as string));
  const resultRows = store.exam_results
    .map(formatResultRow)
    .filter(
      (r) =>
        validExamUuids.has(r.exam_id as string) &&
        validParticipantUuids.has(r.participant_id as string),
    );

  // Eksekusi upsert berurutan sesuai relasi Foreign Key
  const instCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'institution_settings',
    [instRow],
  );
  const examCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'exams',
    examRows,
  );
  const partCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'participants',
    participantRows,
  );
  const qCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'questions',
    questionRows,
  );
  const sessCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'exam_sessions',
    sessionRows,
  );
  const ansCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'student_answers',
    answerRows,
  );
  const resCount = await upsertSupabaseTable(
    creds.projectUrl,
    creds.serviceRoleKey,
    'exam_results',
    resultRows,
  );

  const syncedAt = new Date().toISOString();
  return {
    ok: true,
    synced_at: syncedAt,
    counts: {
      institution: instCount,
      exams: examCount,
      participants: partCount,
      questions: qCount,
      exam_sessions: sessCount,
      student_answers: ansCount,
      exam_results: resCount,
    },
    message: `Berhasil menyinkronkan 7 tabel data (${examCount} ujian, ${partCount} peserta, ${qCount} soal, ${sessCount} sesi, ${ansCount} jawaban, dan ${resCount} rekap nilai) ke Supabase.`,
  };
}

/**
 * PULL: Tarik seluruh data dari 7 tabel Supabase dan perbarui memori lokal aplikasi.
 */
export async function pullFromSupabaseToLocalStore(
  store: CBTDatabaseState,
): Promise<SupabasePullSummary> {
  const creds = resolveEffectiveCredentials(store);
  if (!creds.projectUrl) {
    throw new Error('Supabase Project URL belum dikonfigurasi.');
  }
  const key = creds.serviceRoleKey || creds.anonKey;
  if (!key) {
    throw new Error('API Key Supabase belum dikonfigurasi untuk menarik data.');
  }

  // 1. institution_settings
  const instRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'institution_settings',
  );
  if (instRows.length > 0) {
    const r = instRows[0];
    store.institution = {
      id: String(r.id || store.institution.id),
      school_name: String(r.school_name || store.institution.school_name),
      logo_url: typeof r.logo_url === 'string' ? r.logo_url : store.institution.logo_url,
      academic_year: String(r.academic_year || store.institution.academic_year),
      exam_event_name: String(r.exam_event_name || store.institution.exam_event_name),
      default_passing_score:
        typeof r.default_passing_score === 'number'
          ? r.default_passing_score
          : Number(r.default_passing_score) || 75,
      cheat_audio_enabled:
        typeof r.cheat_audio_enabled === 'boolean'
          ? r.cheat_audio_enabled
          : store.institution.cheat_audio_enabled ?? true,
      cheat_audio_volume:
        typeof r.cheat_audio_volume === 'number'
          ? r.cheat_audio_volume
          : Number(r.cheat_audio_volume) || 80,
      selected_class_level:
        typeof r.selected_class_level === 'string'
          ? r.selected_class_level
          : store.institution.selected_class_level ?? '',
    };
  }

  // 2. exams
  const examRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'exams',
  );
  if (examRows.length > 0) {
    store.exams = examRows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      subject_name: String(r.subject_name),
      duration_minutes: Number(r.duration_minutes) || 60,
      passing_score: Number(r.passing_score) || 75,
      exam_date: String(r.exam_date || new Date().toISOString().split('T')[0]),
      start_time_window: typeof r.start_time_window === 'string' ? r.start_time_window : '08:00',
      end_time_window: typeof r.end_time_window === 'string' ? r.end_time_window : '10:00',
      session_label: typeof r.session_label === 'string' ? r.session_label : 'Sesi 1 — Pagi',
      is_active: Boolean(r.is_active),
      randomize_questions: Boolean(r.randomize_questions),
      randomize_answers:
        typeof r.randomize_answers === 'object' && r.randomize_answers !== null
          ? (r.randomize_answers as Exam['randomize_answers'])
          : DEFAULT_RANDOMIZE_ANSWERS,
      created_at: String(r.created_at || new Date().toISOString()),
    }));
  }

  // 3. participants
  const partRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'participants',
  );
  if (partRows.length > 0) {
    store.participants = partRows.map((r) => ({
      id: String(r.id),
      exam_number: String(r.exam_number),
      full_name: String(r.full_name),
      class_name: String(r.class_name),
      photo_url: typeof r.photo_url === 'string' ? r.photo_url : null,
      is_active: Boolean(r.is_active),
      created_at: String(r.created_at || new Date().toISOString()),
    }));
  }

  // 4. questions
  const qRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'questions',
  );
  if (qRows.length > 0) {
    store.questions = qRows.map((r) => {
      const cfg = (typeof r.question_config === 'object' && r.question_config !== null
        ? r.question_config
        : {}) as Record<string, unknown>;

      return {
        id: String(r.id),
        exam_id: String(r.exam_id),
        question_number: Number(r.question_number) || 1,
        question_type: (r.question_type as QuestionType) || 'multiple_choice',
        class_level: typeof r.class_level === 'string' ? r.class_level : '',
        question_text: String(r.question_text || ''),
        image_url: typeof r.image_url === 'string' ? r.image_url : null,
        option_a: String(r.option_a ?? ''),
        option_b: String(r.option_b ?? ''),
        option_c: String(r.option_c ?? ''),
        option_d: String(r.option_d ?? ''),
        option_e: String(r.option_e ?? ''),
        option_a_image: typeof r.option_a_image === 'string' ? r.option_a_image : null,
        option_b_image: typeof r.option_b_image === 'string' ? r.option_b_image : null,
        option_c_image: typeof r.option_c_image === 'string' ? r.option_c_image : null,
        option_d_image: typeof r.option_d_image === 'string' ? r.option_d_image : null,
        option_e_image: typeof r.option_e_image === 'string' ? r.option_e_image : null,
        correct_answer: (r.correct_answer as OptionKey) || 'A',
        correct_answers: Array.isArray(cfg.correct_answers)
          ? (cfg.correct_answers as OptionKey[])
          : undefined,
        matching_pairs: Array.isArray(cfg.matching_pairs)
          ? (cfg.matching_pairs as Question['matching_pairs'])
          : undefined,
        true_false_statements: Array.isArray(cfg.true_false_statements)
          ? (cfg.true_false_statements as Question['true_false_statements'])
          : undefined,
        accepted_answers: Array.isArray(cfg.accepted_answers)
          ? (cfg.accepted_answers as string[])
          : undefined,
        essay_rubric: typeof cfg.essay_rubric === 'string' ? cfg.essay_rubric : undefined,
        essay_keywords: Array.isArray(cfg.essay_keywords) ? (cfg.essay_keywords as string[]) : undefined,
        randomize_options:
          typeof r.randomize_options === 'boolean' ? r.randomize_options : null,
        score_weight: Number(r.score_weight) || 10,
      };
    });
  }

  // 5. exam_sessions
  const sessRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'exam_sessions',
  );
  if (sessRows.length > 0) {
    store.exam_sessions = sessRows.map((r) => ({
      id: String(r.id),
      exam_id: String(r.exam_id),
      participant_id: String(r.participant_id),
      start_time: String(r.start_time || new Date().toISOString()),
      end_time: typeof r.end_time === 'string' ? r.end_time : null,
      remaining_seconds: Number(r.remaining_seconds) || 0,
      is_completed: Boolean(r.is_completed),
      violations_count: Number(r.violations_count) || 0,
      violation_logs: [],
      flagged_cheating: Boolean(r.flagged_cheating),
      question_order: [],
      ip_address: typeof r.ip_address === 'string' ? r.ip_address : '127.0.0.1',
    }));
  }

  // 6. student_answers
  const ansRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'student_answers',
  );
  if (ansRows.length > 0) {
    store.student_answers = ansRows.map((r) => {
      const payload = (typeof r.answer_payload === 'object' && r.answer_payload !== null
        ? r.answer_payload
        : {}) as Record<string, unknown>;

      return {
        id: String(r.id),
        session_id: String(r.session_id),
        question_id: String(r.question_id),
        selected_option: (r.selected_option as OptionKey) || null,
        selected_options: Array.isArray(payload.selected_options)
          ? (payload.selected_options as OptionKey[])
          : undefined,
        matching_answers:
          typeof payload.matching_answers === 'object' && payload.matching_answers !== null
            ? (payload.matching_answers as Record<string, string>)
            : undefined,
        true_false_answers:
          typeof payload.true_false_answers === 'object' && payload.true_false_answers !== null
            ? (payload.true_false_answers as Record<string, boolean>)
            : undefined,
        text_answer: typeof payload.text_answer === 'string' ? payload.text_answer : undefined,
        manual_score: typeof r.manual_score === 'number' ? r.manual_score : null,
        proctor_note: typeof r.proctor_note === 'string' ? r.proctor_note : '',
        is_doubtful: Boolean(r.is_doubtful),
        updated_at: String(r.updated_at || new Date().toISOString()),
      };
    });
  }

  // 7. exam_results
  const resRows = await fetchSupabaseTable<Record<string, unknown>>(
    creds.projectUrl,
    key,
    'exam_results',
  );
  if (resRows.length > 0) {
    store.exam_results = resRows.map((r) => ({
      id: String(r.id),
      session_id: String(r.session_id || r.id),
      exam_id: String(r.exam_id),
      participant_id: String(r.participant_id),
      total_questions: 0,
      total_correct: Number(r.total_correct) || 0,
      total_wrong: Number(r.total_wrong) || 0,
      total_empty: Number(r.total_empty) || 0,
      final_score: Number(r.final_score) || 0,
      passing_score: 75,
      passing_status: (r.passing_status as PassingStatus) || 'Belum Lulus',
      violations_count: 0,
      completed_at: String(r.completed_at || new Date().toISOString()),
    }));
  }

  const pulledAt = new Date().toISOString();
  return {
    ok: true,
    pulled_at: pulledAt,
    counts: {
      institution: instRows.length,
      exams: examRows.length,
      participants: partRows.length,
      questions: qRows.length,
      exam_sessions: sessRows.length,
      student_answers: ansRows.length,
      exam_results: resRows.length,
    },
    message: `Berhasil menarik ${examRows.length} ujian, ${partRows.length} peserta, ${qRows.length} soal, dan ${resRows.length} rekap nilai dari Supabase.`,
  };
}

// ============================================================================
// DUAL-WRITE REAL-TIME AUTO-SYNC HELPERS
// Menjamin setiap operasi tambah/ubah/hapus data di server disinkronkan ke Supabase
// ============================================================================

export function queueAutoSyncToSupabase(
  store: CBTDatabaseState,
  taskName: string,
  taskFn: (creds: { projectUrl: string; serviceRoleKey: string }) => Promise<unknown>,
): void {
  if (store.supabase_config?.auto_sync_enabled === false) return;
  const creds = resolveEffectiveCredentials(store);
  if (!creds.projectUrl || !creds.serviceRoleKey) return;

  setImmediate(async () => {
    try {
      await taskFn({ projectUrl: creds.projectUrl, serviceRoleKey: creds.serviceRoleKey });
    } catch (err) {
      console.warn(
        `[Supabase Auto-Sync] Warning on ${taskName}:`,
        err instanceof Error ? err.message : err,
      );
    }
  });
}

export function autoSyncInstitution(store: CBTDatabaseState): void {
  queueAutoSyncToSupabase(store, 'sync-institution', async (c) => {
    const row = formatInstitutionRow(store.institution, store.admin_pin_hash);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'institution_settings', [row]);
  });
}

export function autoSyncExam(store: CBTDatabaseState, exam: Exam): void {
  queueAutoSyncToSupabase(store, `sync-exam-${exam.id}`, async (c) => {
    const row = formatExamRow(exam);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'exams', [row]);
  });
}

export function autoDeleteExam(store: CBTDatabaseState, examId: string): void {
  queueAutoSyncToSupabase(store, `delete-exam-${examId}`, async (c) => {
    await deleteSupabaseRow(c.projectUrl, c.serviceRoleKey, 'exams', examId);
  });
}

export function autoSyncParticipants(store: CBTDatabaseState, participants: Participant[]): void {
  if (participants.length === 0) return;
  queueAutoSyncToSupabase(store, `sync-participants-${participants.length}`, async (c) => {
    const rows = participants.map(formatParticipantRow);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'participants', rows);
  });
}

export function autoDeleteParticipant(store: CBTDatabaseState, participantId: string): void {
  queueAutoSyncToSupabase(store, `delete-participant-${participantId}`, async (c) => {
    await deleteSupabaseRow(c.projectUrl, c.serviceRoleKey, 'participants', participantId);
  });
}

export function autoSyncQuestions(store: CBTDatabaseState, questions: Question[]): void {
  if (questions.length === 0) return;
  queueAutoSyncToSupabase(store, `sync-questions-${questions.length}`, async (c) => {
    const rows = questions.map(formatQuestionRow);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'questions', rows);
  });
}

export function autoDeleteQuestion(store: CBTDatabaseState, questionId: string): void {
  queueAutoSyncToSupabase(store, `delete-question-${questionId}`, async (c) => {
    await deleteSupabaseRow(c.projectUrl, c.serviceRoleKey, 'questions', questionId);
  });
}

export function autoSyncSession(store: CBTDatabaseState, session: ExamSession): void {
  queueAutoSyncToSupabase(store, `sync-session-${session.id}`, async (c) => {
    const row = formatSessionRow(session);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'exam_sessions', [row]);
  });
}

export function autoDeleteSession(store: CBTDatabaseState, sessionId: string): void {
  queueAutoSyncToSupabase(store, `delete-session-${sessionId}`, async (c) => {
    await deleteSupabaseRow(c.projectUrl, c.serviceRoleKey, 'exam_sessions', sessionId);
  });
}

export function autoSyncAnswers(store: CBTDatabaseState, answers: StudentAnswer[]): void {
  if (answers.length === 0) return;
  queueAutoSyncToSupabase(store, `sync-answers-${answers.length}`, async (c) => {
    const rows = answers.map(formatAnswerRow);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'student_answers', rows);
  });
}

export function autoSyncResult(store: CBTDatabaseState, result: ExamResult): void {
  queueAutoSyncToSupabase(store, `sync-result-${result.id}`, async (c) => {
    const row = formatResultRow(result);
    await upsertSupabaseTable(c.projectUrl, c.serviceRoleKey, 'exam_results', [row]);
  });
}
