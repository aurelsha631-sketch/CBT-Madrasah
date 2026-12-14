import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  getEnvAdminPin,
  hashPin,
  requireAdmin,
  requireStudent,
  signToken,
  verifyPinHash,
  verifyPlaintextPinConstantTime,
  type AuthenticatedRequest,
  type StudentTokenPayload,
} from './server/auth.ts';
import {
  computeEssayAutoScore,
  computeRemainingSeconds,
  finalizeSessionAndGrade,
  getStore,
  recalculateSessionResult,
  sanitizeImageUrl,
  saveStore,
  shuffleArray,
} from './server/store.ts';
import {
  autoDeleteExam,
  autoDeleteParticipant,
  autoDeleteQuestion,
  autoDeleteSession,
  autoSyncAnswers,
  autoSyncExam,
  autoSyncInstitution,
  autoSyncParticipants,
  autoSyncQuestions,
  autoSyncResult,
  autoSyncSession,
  clearRuntimeSupabaseKeys,
  getSupabasePublicStatus,
  pullFromSupabaseToLocalStore,
  saveSupabaseEnvVars,
  setRuntimeSupabaseKeys,
  syncLocalStoreToSupabase,
  testSupabaseConnection,
  validateStorageBucketName,
  validateSupabaseProjectUrl,
} from './server/supabase-client.ts';
import {
  DEFAULT_RANDOMIZE_ANSWERS,
  isQuestionAnswered,
  type AnswerPayload,
  type EnrichedExamResult,
  type EnrichedExamSession,
  type EssayReviewItem,
  type Exam,
  type OptionKey,
  type Participant,
  type Question,
  type QuestionType,
  type StudentAnswer,
  type StudentQuestion,
} from './src/types/cbt.ts';

const PORT = 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Format gambar tidak didukung. Gunakan PNG, JPG, WEBP, atau GIF (maks. 2MB).'));
    }
  },
});

const optionKeySchema = z.enum(['A', 'B', 'C', 'D', 'E']);
const questionTypeSchema = z.enum([
  'multiple_choice',
  'complex_multiple_choice',
  'matching',
  'true_false',
  'short_answer',
  'essay',
]);

const participantLookupSchema = z.object({
  exam_number: z.string().trim().min(1).max(60),
});

const studentLoginSchema = z.object({
  exam_number: z.string().trim().min(1).max(60),
  full_name: z.string().trim().min(1).max(120),
  exam_id: z.string().trim().min(1).max(100),
});

const lookupRateLimiter = new Map<string, { count: number; resetAt: number }>();
const LOOKUP_RATE_WINDOW_MS = 60_000;
const LOOKUP_RATE_MAX = 60;

function isLookupRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = lookupRateLimiter.get(ip);
  if (!entry || now > entry.resetAt) {
    lookupRateLimiter.set(ip, { count: 1, resetAt: now + LOOKUP_RATE_WINDOW_MS });
    if (lookupRateLimiter.size > 2000) {
      for (const [key, val] of lookupRateLimiter.entries()) {
        if (now > val.resetAt) lookupRateLimiter.delete(key);
      }
    }
    return false;
  }
  entry.count += 1;
  return entry.count > LOOKUP_RATE_MAX;
}

const answerSyncSchema = z.object({
  answers: z
    .array(
      z.object({
        question_id: z.string().trim().min(1).max(100),
        selected_option: optionKeySchema.nullable().optional().default(null),
        selected_options: z.array(optionKeySchema).max(5).optional(),
        matching_answers: z.record(z.string().max(100), z.string().max(1000)).optional(),
        true_false_answers: z.record(z.string().max(100), z.boolean()).optional(),
        text_answer: z.string().max(10000).optional(),
        is_doubtful: z.boolean(),
      }),
    )
    .min(1)
    .max(200),
});

const violationSchema = z.object({
  type: z.enum(['tab_switch', 'window_blur', 'fullscreen_exit', 'shortcut_blocked']),
  duration_seconds: z.number().min(0).max(36000),
  message: z.string().trim().min(1).max(300),
});

const pinSchema = z.object({
  pin: z.string().trim().min(4, 'PIN minimal 4 karakter').max(64),
});

const changePinSchema = z.object({
  current_pin: z.string().trim().min(1).max(64),
  new_pin: z.string().trim().min(4, 'PIN baru minimal 4 karakter').max(64),
});

const institutionUpdateSchema = z.object({
  school_name: z.string().trim().min(2).max(150),
  academic_year: z.string().trim().min(4).max(40),
  exam_event_name: z.string().trim().min(2).max(150),
  default_passing_score: z.number().min(0).max(100),
  logo_url: z.string().max(500).optional(),
});

const audioSettingsSchema = z.object({
  cheat_audio_enabled: z.boolean(),
  cheat_audio_volume: z.number().int().min(0).max(100),
});

const classLevelSchema = z.object({
  selected_class_level: z.string().trim().max(80),
});

const supabaseConfigSchema = z.object({
  project_url: z.string().trim().max(200),
  storage_bucket: z.string().trim().min(2).max(64).default('cbt-media'),
  anon_key: z.string().trim().max(1000).optional(),
  service_role_key: z.string().trim().max(1000).optional(),
  auto_sync_enabled: z.boolean().optional(),
});

const participantSchema = z.object({
  exam_number: z.string().trim().min(2).max(60),
  full_name: z.string().trim().min(2).max(120),
  class_name: z.string().trim().min(1).max(100),
  photo_url: z.string().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

const participantPhotoSchema = z.object({
  photo_url: z.string().max(500).nullable(),
});

const bulkParticipantSchema = z.object({
  participants: z.array(participantSchema).min(1).max(500),
});

const randomizeAnswersSchema = z.object({
  multiple_choice: z.boolean(),
  complex_multiple_choice: z.boolean(),
  matching: z.boolean(),
  true_false: z.boolean(),
});

const timeWindowSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam harus HH:MM (contoh: 08:00)');

const examSchema = z.object({
  title: z.string().trim().min(2).max(180),
  subject_name: z.string().trim().min(2).max(100),
  duration_minutes: z.number().int().min(5).max(360),
  passing_score: z.number().min(0).max(100),
  exam_date: z.string().trim().min(4).max(30),
  start_time_window: timeWindowSchema.optional(),
  end_time_window: timeWindowSchema.optional(),
  session_label: z.string().trim().max(60).optional(),
  is_active: z.boolean(),
  randomize_questions: z.boolean(),
  randomize_answers: randomizeAnswersSchema.optional().default(DEFAULT_RANDOMIZE_ANSWERS),
});

const examScheduleUpdateSchema = z.object({
  exam_date: z.string().trim().min(4).max(30),
  start_time_window: timeWindowSchema,
  end_time_window: timeWindowSchema,
  session_label: z.string().trim().min(1).max(60),
  duration_minutes: z.number().int().min(5).max(360),
  is_active: z.boolean(),
});

const examRandomizeUpdateSchema = z.object({
  randomize_answers: randomizeAnswersSchema,
  randomize_questions: z.boolean().optional(),
});

const questionRandomizeOverrideSchema = z.object({
  randomize_options: z.boolean().nullable(),
});

const questionSchema = z
  .object({
    question_number: z.number().int().min(1).max(500),
    question_type: questionTypeSchema.default('multiple_choice'),
    class_level: z.string().trim().max(80).optional().default(''),
    question_text: z.string().trim().min(1).max(8000),
    image_url: z.string().max(500).nullable().optional(),
    option_a: z.string().trim().max(2000).optional().default(''),
    option_b: z.string().trim().max(2000).optional().default(''),
    option_c: z.string().trim().max(2000).optional().default(''),
    option_d: z.string().trim().max(2000).optional().default(''),
    option_e: z.string().trim().max(2000).optional().default(''),
    option_a_image: z.string().max(500).nullable().optional(),
    option_b_image: z.string().max(500).nullable().optional(),
    option_c_image: z.string().max(500).nullable().optional(),
    option_d_image: z.string().max(500).nullable().optional(),
    option_e_image: z.string().max(500).nullable().optional(),
    correct_answer: optionKeySchema.optional().default('A'),
    correct_answers: z.array(optionKeySchema).max(5).optional(),
    matching_pairs: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          left_text: z.string().trim().min(1).max(1000),
          right_text: z.string().trim().min(1).max(1000),
        }),
      )
      .max(15)
      .optional(),
    true_false_statements: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          text: z.string().trim().min(1).max(1500),
          is_true: z.boolean(),
        }),
      )
      .max(15)
      .optional(),
    accepted_answers: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
    essay_rubric: z.string().trim().max(4000).optional(),
    essay_keywords: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    randomize_options: z.boolean().nullable().optional(),
    score_weight: z.number().min(1).max(1000),
  })
  .superRefine((val, ctx) => {
    if (val.question_type === 'multiple_choice' || val.question_type === 'complex_multiple_choice') {
      if (!val.option_a || !val.option_b) {
        ctx.addIssue({
          code: 'custom',
          message: 'Minimal opsi A dan B harus diisi untuk soal pilihan ganda.',
        });
      }
      if (
        val.question_type === 'complex_multiple_choice' &&
        (!val.correct_answers || val.correct_answers.length === 0)
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Pilih minimal satu kunci jawaban benar pada Pilihan Ganda Kompleks.',
        });
      }
    } else if (val.question_type === 'matching') {
      if (!val.matching_pairs || val.matching_pairs.length < 2) {
        ctx.addIssue({
          code: 'custom',
          message: 'Soal menjodohkan minimal memiliki 2 pasangan.',
        });
      }
    } else if (val.question_type === 'true_false') {
      if (!val.true_false_statements || val.true_false_statements.length < 1) {
        ctx.addIssue({
          code: 'custom',
          message: 'Soal Benar/Salah minimal memiliki 1 pernyataan.',
        });
      }
    } else if (val.question_type === 'short_answer') {
      if (!val.accepted_answers || val.accepted_answers.length < 1) {
        ctx.addIssue({
          code: 'custom',
          message: 'Isian singkat wajib memiliki minimal 1 kunci jawaban yang diterima.',
        });
      }
    }
  });

const essayGradeSchema = z.object({
  grades: z
    .array(
      z.object({
        question_id: z.string().trim().min(1).max(100),
        manual_score: z.number().min(0).max(1000),
        proctor_note: z.string().max(1000).optional().default(''),
      }),
    )
    .min(1)
    .max(50),
});

const ALL_OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];

function deterministicShuffle<T>(
  items: T[],
  seed: string,
  keyFn: (item: T, idx: number) => string,
): T[] {
  if (items.length <= 1) return [...items];
  const scored = items.map((item, idx) => ({
    item,
    origIdx: idx,
    hash: crypto.createHash('sha256').update(`${seed}:${idx}:${keyFn(item, idx)}`).digest('hex'),
  }));
  scored.sort((a, b) => a.hash.localeCompare(b.hash));
  // Ensure deterministic non-identity order when >= 2 items so enabled shuffle visibly reorders
  const isIdentity = scored.every((s, idx) => s.origIdx === idx);
  if (isIdentity && scored.length >= 2) {
    const first = scored.shift()!;
    scored.push(first);
  }
  return scored.map((s) => s.item);
}

function shouldRandomizeQuestionAnswers(q: Question, exam: Exam): boolean {
  const type = q.question_type ?? 'multiple_choice';
  if (
    type !== 'multiple_choice' &&
    type !== 'complex_multiple_choice' &&
    type !== 'matching' &&
    type !== 'true_false'
  ) {
    return false;
  }
  if (typeof q.randomize_options === 'boolean') {
    return q.randomize_options;
  }
  const cfg = exam.randomize_answers ?? DEFAULT_RANDOMIZE_ANSWERS;
  return Boolean(cfg[type]);
}

function getPopulatedOptionKeys(q: Question): OptionKey[] {
  return ALL_OPTION_KEYS.filter((k) => {
    const textKey = `option_${k.toLowerCase()}` as
      | 'option_a'
      | 'option_b'
      | 'option_c'
      | 'option_d'
      | 'option_e';
    const imgKey = `option_${k.toLowerCase()}_image` as
      | 'option_a_image'
      | 'option_b_image'
      | 'option_c_image'
      | 'option_d_image'
      | 'option_e_image';
    return Boolean((q[textKey] ?? '').trim() || q[imgKey]);
  });
}

function toStudentQuestion(q: Question, sessionSeed: string, exam: Exam): StudentQuestion {
  const type = q.question_type ?? 'multiple_choice';
  const shouldShuffle = shouldRandomizeQuestionAnswers(q, exam);
  const base: StudentQuestion = {
    id: q.id,
    exam_id: q.exam_id,
    question_number: q.question_number,
    question_type: type,
    question_text: q.question_text,
    image_url: q.image_url,
    option_a: q.option_a,
    option_b: q.option_b,
    option_c: q.option_c,
    option_d: q.option_d,
    option_e: q.option_e,
    option_a_image: q.option_a_image,
    option_b_image: q.option_b_image,
    option_c_image: q.option_c_image,
    option_d_image: q.option_d_image,
    option_e_image: q.option_e_image,
    is_answer_randomized: shouldShuffle,
    score_weight: q.score_weight,
  };

  if (type === 'multiple_choice' || type === 'complex_multiple_choice') {
    const populated = getPopulatedOptionKeys(q);
    base.option_order =
      shouldShuffle && populated.length >= 2
        ? deterministicShuffle(populated, `${sessionSeed}:opts:${q.id}`, (k) => k)
        : populated;
  }

  if (type === 'matching' && q.matching_pairs) {
    base.matching_prompts = q.matching_pairs.map((p) => ({
      id: p.id,
      left_text: p.left_text,
    }));
    const uniqueRight = Array.from(new Set(q.matching_pairs.map((p) => p.right_text)));
    base.matching_right_options =
      shouldShuffle && uniqueRight.length >= 2
        ? deterministicShuffle(uniqueRight, `${sessionSeed}:match:${q.id}`, (s) => s)
        : uniqueRight;
  }

  if (type === 'true_false' && q.true_false_statements) {
    const statements = q.true_false_statements.map((st) => ({
      id: st.id,
      text: st.text,
    }));
    base.true_false_statements =
      shouldShuffle && statements.length >= 2
        ? deterministicShuffle(statements, `${sessionSeed}:tf:${q.id}`, (st) => st.id)
        : statements;
  }

  return base;
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? '127.0.0.1';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Safely serve uploaded images with strict path confinement
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Nama file tidak valid' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Akses ditolak' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Gambar tidak ditemukan' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // --- PUBLIC ROUTES ---
  app.get('/api/public/bootstrap', (_req, res) => {
    const store = getStore();
    const exams = store.exams
      .filter((e) => e.is_active)
      .map((e) => ({
        ...e,
        question_count: store.questions.filter((q) => q.exam_id === e.id).length,
      }));

    res.json({
      institution: store.institution,
      exams,
    });
  });

  app.post('/api/public/participant-lookup', (req, res) => {
    const clientIp = getClientIp(req);
    if (isLookupRateLimited(clientIp)) {
      res.status(429).json({
        found: false,
        message: 'Terlalu banyak permintaan pengecekan. Mohon tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    const parsed = participantLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        found: false,
        message: 'Data Nomor Ujian Tidak Terdaftar',
      });
      return;
    }

    const normalizedNum = parsed.data.exam_number.trim().toLowerCase();
    const store = getStore();
    const participant = store.participants.find(
      (p) => p.is_active && p.exam_number.trim().toLowerCase() === normalizedNum,
    );

    if (!participant) {
      res.json({
        found: false,
        message: 'Data Nomor Ujian Tidak Terdaftar',
      });
      return;
    }

    res.json({
      found: true,
      exam_number: participant.exam_number,
      full_name: participant.full_name,
      class_name: participant.class_name,
    });
  });

  // --- STUDENT EXAM ROUTES ---
  app.post('/api/student/login', (req, res) => {
    const parsed = studentLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'VALIDATION_ERROR',
        title: 'Input tidak lengkap',
        message: 'Harap lengkapi Nomor Peserta Ujian dan pilih Mata Pelajaran ujian.',
      });
      return;
    }

    const { exam_number, full_name, exam_id } = parsed.data;
    const store = getStore();

    const exam = store.exams.find((e) => e.id === exam_id && e.is_active);
    if (!exam) {
      res.status(404).json({
        code: 'EXAM_NOT_FOUND',
        title: 'Ujian tidak tersedia',
        message: 'Mata pelajaran ujian yang dipilih sedang tidak aktif atau tidak ditemukan.',
      });
      return;
    }

    const normalizedNum = exam_number.trim().toLowerCase();
    const normalizedName = full_name.trim().toLowerCase().replace(/\s+/g, ' ');
    const participantByNumber = store.participants.find(
      (p) => p.is_active && p.exam_number.trim().toLowerCase() === normalizedNum,
    );

    if (!participantByNumber) {
      res.status(404).json({
        code: 'NOT_FOUND',
        title: 'Nomor Ujian Tidak Terdaftar',
        message: 'Data Nomor Ujian Tidak Terdaftar',
      });
      return;
    }

    const participant =
      participantByNumber.full_name.trim().toLowerCase().replace(/\s+/g, ' ') === normalizedName
        ? participantByNumber
        : undefined;

    if (!participant) {
      res.status(404).json({
        code: 'NOT_FOUND',
        title: 'Data tidak ditemukan',
        message: 'Nomor Peserta dan Nama Lengkap tidak sesuai dengan data di Database.',
      });
      return;
    }

    const examQuestions = store.questions
      .filter((q) => q.exam_id === exam.id)
      .sort((a, b) => a.question_number - b.question_number);

    if (examQuestions.length === 0) {
      res.status(400).json({
        code: 'NO_QUESTIONS',
        title: 'Bank soal kosong',
        message: 'Belum ada butir soal pada mata pelajaran ini. Hubungi proktor.',
      });
      return;
    }

    let session = store.exam_sessions.find(
      (s) => s.exam_id === exam.id && s.participant_id === participant.id,
    );

    if (session) {
      const remaining = computeRemainingSeconds(session, exam);
      if (session.is_completed || remaining <= 0) {
        if (!session.is_completed) {
          finalizeSessionAndGrade(store, session, exam, session.flagged_cheating);
        }
        res.status(409).json({
          code: 'ALREADY_COMPLETED',
          title: 'Sudah Ujian',
          message: 'Maaf Anda sudah mengikuti ujian ini. Jika ingin mengulang, silakan hubungi admin',
        });
        return;
      }
      session.remaining_seconds = remaining;
      session.ip_address = getClientIp(req);
      saveStore();
      autoSyncSession(store, session);
    } else {
      const orderedIds = exam.randomize_questions
        ? shuffleArray(examQuestions.map((q) => q.id))
        : examQuestions.map((q) => q.id);

      session = {
        id: `sess-${crypto.randomUUID()}`,
        exam_id: exam.id,
        participant_id: participant.id,
        start_time: new Date().toISOString(),
        end_time: null,
        remaining_seconds: exam.duration_minutes * 60,
        is_completed: false,
        violations_count: 0,
        violation_logs: [],
        flagged_cheating: false,
        question_order: orderedIds,
        ip_address: getClientIp(req),
      };
      store.exam_sessions.push(session);
      saveStore();
      autoSyncSession(store, session);
    }

    const questionById = new Map(examQuestions.map((q) => [q.id, q]));
    const orderedQuestions: StudentQuestion[] = [];
    for (const qid of session.question_order) {
      const found = questionById.get(qid);
      if (found) orderedQuestions.push(toStudentQuestion(found, session.id, exam));
    }
    for (const q of examQuestions) {
      if (!session.question_order.includes(q.id)) {
        orderedQuestions.push(toStudentQuestion(q, session.id, exam));
      }
    }

    const answersMap: Record<string, AnswerPayload & { updated_at: string }> = {};
    for (const ans of store.student_answers) {
      if (ans.session_id === session.id) {
        answersMap[ans.question_id] = {
          selected_option: ans.selected_option,
          selected_options: ans.selected_options,
          matching_answers: ans.matching_answers,
          true_false_answers: ans.true_false_answers,
          text_answer: ans.text_answer,
          is_doubtful: ans.is_doubtful,
          updated_at: ans.updated_at,
        };
      }
    }

    const token = signToken(
      {
        role: 'student',
        sessionId: session.id,
        participantId: participant.id,
        examId: exam.id,
      },
      exam.duration_minutes * 60 + 3600,
    );

    res.json({
      token,
      institution: store.institution,
      participant,
      exam,
      session,
      questions: orderedQuestions,
      answers: answersMap,
      server_time: new Date().toISOString(),
    });
  });

  app.get('/api/student/session', requireStudent, (req: AuthenticatedRequest, res) => {
    const auth = req.auth as StudentTokenPayload;
    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === auth.sessionId);
    const exam = store.exams.find((e) => e.id === auth.examId);
    if (!session || !exam) {
      res.status(404).json({ error: 'Sesi ujian telah di-reset atau tidak ditemukan.' });
      return;
    }

    const remaining = computeRemainingSeconds(session, exam);
    session.remaining_seconds = remaining;

    if (remaining <= 0 && !session.is_completed) {
      const result = finalizeSessionAndGrade(store, session, exam, session.flagged_cheating);
      res.json({
        session,
        remaining_seconds: 0,
        auto_submitted: true,
        result,
        server_time: new Date().toISOString(),
      });
      return;
    }

    res.json({
      session,
      remaining_seconds: remaining,
      auto_submitted: false,
      server_time: new Date().toISOString(),
    });
  });

  function upsertStudentAnswers(
    sessionId: string,
    examId: string,
    items: z.infer<typeof answerSyncSchema>['answers'],
  ): { now: string; modified: StudentAnswer[] } {
    const store = getStore();
    const validQuestionIds = new Set(
      store.questions.filter((q) => q.exam_id === examId).map((q) => q.id),
    );
    const now = new Date().toISOString();
    const modified: StudentAnswer[] = [];

    for (const item of items) {
      if (!validQuestionIds.has(item.question_id)) continue;
      const existing = store.student_answers.find(
        (a) => a.session_id === sessionId && a.question_id === item.question_id,
      );
      if (existing) {
        existing.selected_option = item.selected_option ?? null;
        existing.selected_options = item.selected_options;
        existing.matching_answers = item.matching_answers;
        existing.true_false_answers = item.true_false_answers;
        existing.text_answer = item.text_answer;
        existing.is_doubtful = item.is_doubtful;
        existing.updated_at = now;
        modified.push(existing);
      } else {
        const created: StudentAnswer = {
          id: `ans-${crypto.randomUUID()}`,
          session_id: sessionId,
          question_id: item.question_id,
          selected_option: item.selected_option ?? null,
          selected_options: item.selected_options,
          matching_answers: item.matching_answers,
          true_false_answers: item.true_false_answers,
          text_answer: item.text_answer,
          is_doubtful: item.is_doubtful,
          updated_at: now,
        };
        store.student_answers.push(created);
        modified.push(created);
      }
    }
    return { now, modified };
  }

  app.post('/api/student/answers', requireStudent, (req: AuthenticatedRequest, res) => {
    const auth = req.auth as StudentTokenPayload;
    const parsed = answerSyncSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload jawaban tidak valid.' });
      return;
    }

    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === auth.sessionId);
    const exam = store.exams.find((e) => e.id === auth.examId);
    if (!session || !exam) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    if (session.is_completed) {
      res.status(409).json({ error: 'Ujian sudah dikunci dan dikirim.' });
      return;
    }

    const remaining = computeRemainingSeconds(session, exam);
    if (remaining <= 0) {
      const result = finalizeSessionAndGrade(store, session, exam, session.flagged_cheating);
      res.status(409).json({ error: 'Waktu ujian telah habis.', auto_submitted: true, result });
      return;
    }

    const { now, modified } = upsertStudentAnswers(session.id, exam.id, parsed.data.answers);
    session.remaining_seconds = remaining;
    saveStore();
    autoSyncAnswers(store, modified);
    autoSyncSession(store, session);

    res.json({
      synced: true,
      synced_at: now,
      remaining_seconds: remaining,
    });
  });

  app.post('/api/student/violation', requireStudent, (req: AuthenticatedRequest, res) => {
    const auth = req.auth as StudentTokenPayload;
    const parsed = violationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload pelanggaran tidak valid.' });
      return;
    }

    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === auth.sessionId);
    const exam = store.exams.find((e) => e.id === auth.examId);
    if (!session || !exam) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }

    if (session.is_completed) {
      const existingResult = store.exam_results.find((r) => r.session_id === session.id);
      res.json({
        violations_count: session.violations_count,
        disqualified: session.flagged_cheating,
        result: existingResult ?? null,
      });
      return;
    }

    session.violations_count += 1;
    session.violation_logs.push({
      timestamp: new Date().toISOString(),
      type: parsed.data.type,
      duration_seconds: parsed.data.duration_seconds,
      message: parsed.data.message,
    });

    if (session.violations_count >= 3) {
      const result = finalizeSessionAndGrade(store, session, exam, true);
      saveStore();
      autoSyncSession(store, session);
      autoSyncResult(store, result);
      res.json({
        violations_count: session.violations_count,
        disqualified: true,
        result,
      });
      return;
    }

    saveStore();
    autoSyncSession(store, session);
    res.json({
      violations_count: session.violations_count,
      disqualified: false,
      result: null,
    });
  });

  app.post('/api/student/submit', requireStudent, (req: AuthenticatedRequest, res) => {
    const auth = req.auth as StudentTokenPayload;
    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === auth.sessionId);
    const exam = store.exams.find((e) => e.id === auth.examId);
    const participant = store.participants.find((p) => p.id === auth.participantId);

    if (!session || !exam || !participant) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }

    if (req.body && Array.isArray(req.body.answers) && req.body.answers.length > 0 && !session.is_completed) {
      const parsed = answerSyncSchema.safeParse({ answers: req.body.answers });
      if (parsed.success) {
        const { modified } = upsertStudentAnswers(session.id, exam.id, parsed.data.answers);
        autoSyncAnswers(store, modified);
      }
    }

    const forceFlagged = Boolean(req.body?.force_cheating) || session.flagged_cheating;
    const result = finalizeSessionAndGrade(store, session, exam, forceFlagged);
    saveStore();
    autoSyncSession(store, session);
    autoSyncResult(store, result);

    res.json({
      result,
      exam,
      participant,
      institution: store.institution,
    });
  });

  // --- ADMIN AUTH ROUTES ---
  app.get('/api/admin/auth/status', (_req, res) => {
    const store = getStore();
    const envPin = getEnvAdminPin();
    res.json({
      configured: Boolean(envPin || store.admin_pin_hash),
      env_override: Boolean(envPin),
    });
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    const store = getStore();
    const envPin = getEnvAdminPin();
    if (envPin || store.admin_pin_hash) {
      res.status(409).json({
        error: 'PIN Admin sudah dikonfigurasi. Silakan masuk menggunakan PIN yang berlaku.',
      });
      return;
    }
    const parsed = pinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'PIN minimal 4 karakter.' });
      return;
    }

    store.admin_pin_hash = hashPin(parsed.data.pin);
    saveStore();
    const token = signToken({ role: 'admin' });
    res.json({ token, claimed: true });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const store = getStore();
    const envPin = getEnvAdminPin();
    if (!envPin && !store.admin_pin_hash) {
      res.status(409).json({ error: 'PIN Admin belum diaktifkan. Silakan atur PIN pertama kali.' });
      return;
    }
    const parsed = pinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Masukkan PIN Admin yang valid.' });
      return;
    }

    const valid = envPin
      ? verifyPlaintextPinConstantTime(parsed.data.pin, envPin)
      : verifyPinHash(parsed.data.pin, store.admin_pin_hash!);

    if (!valid) {
      res.status(401).json({ error: 'PIN Admin salah. Periksa kembali kredensial Anda.' });
      return;
    }

    const token = signToken({ role: 'admin' });
    res.json({ token });
  });

  // --- PROTECTED ADMIN ROUTES ---
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const store = getStore();
    const examMap = new Map(store.exams.map((e) => [e.id, e]));
    const participantMap = new Map(store.participants.map((p) => [p.id, p]));
    const questionById = new Map(store.questions.map((q) => [q.id, q]));

    const examsWithCount = store.exams.map((e) => {
      const examQs = store.questions.filter((q) => q.exam_id === e.id);
      const typeCounts: Partial<Record<QuestionType, number>> = {};
      for (const q of examQs) {
        const t = q.question_type ?? 'multiple_choice';
        typeCounts[t] = (typeCounts[t] ?? 0) + 1;
      }
      return {
        ...e,
        randomize_answers: e.randomize_answers ?? { ...DEFAULT_RANDOMIZE_ANSWERS },
        question_count: examQs.length,
        question_type_counts: typeCounts,
      };
    });

    const enrichedResults: EnrichedExamResult[] = store.exam_results
      .map((r) => {
        const p = participantMap.get(r.participant_id);
        const e = examMap.get(r.exam_id);
        const hasEssay =
          r.has_essay ??
          store.questions.some(
            (q) => q.exam_id === r.exam_id && (q.question_type ?? 'multiple_choice') === 'essay',
          );
        return {
          ...r,
          has_essay: hasEssay,
          exam_number: p?.exam_number ?? '-',
          full_name: p?.full_name ?? 'Peserta Dihapus',
          class_name: p?.class_name ?? '-',
          exam_title: e?.title ?? '-',
          subject_name: e?.subject_name ?? '-',
        };
      })
      .sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime());

    const resultBySession = new Map(store.exam_results.map((r) => [r.session_id, r]));

    const enrichedSessions: EnrichedExamSession[] = store.exam_sessions
      .map((s) => {
        const p = participantMap.get(s.participant_id);
        const e = examMap.get(s.exam_id);
        const resItem = resultBySession.get(s.id);
        const answeredCount = store.student_answers.filter((a) => {
          if (a.session_id !== s.id) return false;
          const q = questionById.get(a.question_id);
          return q ? isQuestionAnswered(q, a) : Boolean(a.selected_option);
        }).length;
        const totalQuestions = store.questions.filter((q) => q.exam_id === s.exam_id).length;
        return {
          ...s,
          remaining_seconds: e ? computeRemainingSeconds(s, e) : s.remaining_seconds,
          exam_number: p?.exam_number ?? '-',
          full_name: p?.full_name ?? 'Peserta Dihapus',
          class_name: p?.class_name ?? '-',
          exam_title: e?.title ?? '-',
          subject_name: e?.subject_name ?? '-',
          answered_count: answeredCount,
          total_questions: totalQuestions,
          final_score: resItem?.final_score,
          passing_status: resItem?.passing_status,
        };
      })
      .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

    const completedParticipantIds = new Set(store.exam_results.map((r) => r.participant_id));
    const inProgressSessions = store.exam_sessions.filter((s) => !s.is_completed);
    const totalParticipants = store.participants.length;
    const totalCompleted = store.exam_results.length;
    const totalNotStarted = Math.max(0, totalParticipants - completedParticipantIds.size);
    const avgScore =
      totalCompleted > 0
        ? Math.round(
            (store.exam_results.reduce((acc, r) => acc + r.final_score, 0) / totalCompleted) * 100,
          ) / 100
        : 0;
    const passedCount = store.exam_results.filter((r) => r.passing_status === 'Lulus').length;
    const passRate = totalCompleted > 0 ? Math.round((passedCount / totalCompleted) * 100) : 0;
    const flaggedCount = store.exam_results.filter(
      (r) => r.passing_status === 'Dicurigai Curang',
    ).length;

    res.json({
      institution: store.institution,
      stats: {
        total_participants: totalParticipants,
        total_completed: totalCompleted,
        total_not_started: totalNotStarted,
        total_in_progress: inProgressSessions.length,
        average_score: avgScore,
        pass_rate: passRate,
        flagged_count: flaggedCount,
      },
      exams: examsWithCount,
      participants: store.participants,
      results: enrichedResults,
      sessions: enrichedSessions,
      env_pin_override: Boolean(getEnvAdminPin()),
    });
  });

  // --- ADMIN ESSAY GRADING ROUTES ---
  app.get('/api/admin/results/:sessionId/essays', requireAdmin, (req, res) => {
    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    const essayQuestions = store.questions
      .filter((q) => q.exam_id === session.exam_id && (q.question_type ?? 'multiple_choice') === 'essay')
      .sort((a, b) => a.question_number - b.question_number);

    const items: EssayReviewItem[] = essayQuestions.map((q) => {
      const ans = store.student_answers.find(
        (a) => a.session_id === session.id && a.question_id === q.id,
      );
      const studentText = ans?.text_answer ?? '';
      return {
        question_id: q.id,
        question_number: q.question_number,
        question_text: q.question_text,
        score_weight: q.score_weight,
        essay_rubric: q.essay_rubric ?? '',
        essay_keywords: q.essay_keywords ?? [],
        student_text: studentText,
        auto_score: computeEssayAutoScore(q, studentText),
        manual_score: ans?.manual_score ?? null,
        proctor_note: ans?.proctor_note ?? '',
      };
    });

    res.json({ essays: items });
  });

  app.put('/api/admin/results/:sessionId/essays', requireAdmin, (req, res) => {
    const parsed = essayGradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data nilai esai tidak valid.' });
      return;
    }
    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    const exam = store.exams.find((e) => e.id === session.exam_id);
    if (!exam) {
      res.status(404).json({ error: 'Data ujian tidak ditemukan.' });
      return;
    }

    const now = new Date().toISOString();
    for (const g of parsed.data.grades) {
      const q = store.questions.find(
        (item) =>
          item.id === g.question_id &&
          item.exam_id === exam.id &&
          (item.question_type ?? 'multiple_choice') === 'essay',
      );
      if (!q) continue;
      const clampedScore = Math.max(0, Math.min(q.score_weight, g.manual_score));
      const existing = store.student_answers.find(
        (a) => a.session_id === session.id && a.question_id === q.id,
      );
      if (existing) {
        existing.manual_score = clampedScore;
        existing.proctor_note = g.proctor_note;
        existing.updated_at = now;
      } else {
        store.student_answers.push({
          id: `ans-${crypto.randomUUID()}`,
          session_id: session.id,
          question_id: q.id,
          selected_option: null,
          text_answer: '',
          manual_score: clampedScore,
          proctor_note: g.proctor_note,
          is_doubtful: false,
          updated_at: now,
        });
      }
    }

      const updatedResult = recalculateSessionResult(store, session, exam, session.flagged_cheating);
      saveStore();
      autoSyncAnswers(
        store,
        store.student_answers.filter((a) => a.session_id === session.id),
      );
      autoSyncResult(store, updatedResult);
      res.json({ result: updatedResult });
    });

  app.put('/api/admin/institution', requireAdmin, (req, res) => {
    const parsed = institutionUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data profil lembaga tidak valid.' });
      return;
    }
    const store = getStore();
    store.institution = {
      ...store.institution,
      school_name: parsed.data.school_name,
      academic_year: parsed.data.academic_year,
      exam_event_name: parsed.data.exam_event_name,
      default_passing_score: parsed.data.default_passing_score,
      logo_url:
        parsed.data.logo_url !== undefined
          ? sanitizeImageUrl(parsed.data.logo_url) ?? store.institution.logo_url
          : store.institution.logo_url,
    };
    saveStore();
    autoSyncInstitution(store);
    res.json({ institution: store.institution });
  });

  app.put('/api/admin/audio-settings', requireAdmin, (req, res) => {
    const parsed = audioSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pengaturan audio kecurangan tidak valid.' });
      return;
    }
    const store = getStore();
    store.institution.cheat_audio_enabled = parsed.data.cheat_audio_enabled;
    store.institution.cheat_audio_volume = parsed.data.cheat_audio_volume;
    saveStore();
    autoSyncInstitution(store);
    res.json({
      cheat_audio_enabled: store.institution.cheat_audio_enabled,
      cheat_audio_volume: store.institution.cheat_audio_volume,
    });
  });

  app.put('/api/admin/class-level', requireAdmin, (req, res) => {
    const parsed = classLevelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pilihan kelas tidak valid.' });
      return;
    }
    const store = getStore();
    store.institution.selected_class_level = parsed.data.selected_class_level;
    saveStore();
    autoSyncInstitution(store);
    res.json({
      selected_class_level: store.institution.selected_class_level,
    });
  });

  // --- SUPABASE INTEGRATION & CONNECTION ROUTES ---
  app.get('/api/admin/supabase/status', requireAdmin, (_req, res) => {
    const store = getStore();
    res.json(getSupabasePublicStatus(store));
  });

  app.put('/api/admin/supabase/config', requireAdmin, (req, res) => {
    const parsed = supabaseConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Format pengaturan koneksi Supabase tidak valid.' });
      return;
    }

    const safeUrl = validateSupabaseProjectUrl(parsed.data.project_url);
    if (safeUrl === null) {
      res.status(400).json({
        error:
          'URL Project Supabase harus berupa alamat HTTPS resmi Supabase (contoh: https://abcdefghijkl.supabase.co).',
      });
      return;
    }

    const safeBucket = validateStorageBucketName(parsed.data.storage_bucket);
    if (!safeBucket) {
      res.status(400).json({
        error: 'Nama Storage Bucket hanya boleh huruf kecil, angka, tanda hubung (-), atau garis bawah (_).',
      });
      return;
    }

    const store = getStore();
    store.supabase_config = {
      project_url: safeUrl,
      storage_bucket: safeBucket,
      auto_sync_enabled: parsed.data.auto_sync_enabled !== false,
      last_tested_at: store.supabase_config?.last_tested_at ?? null,
      last_sync_at: store.supabase_config?.last_sync_at ?? null,
      last_pulled_at: store.supabase_config?.last_pulled_at ?? null,
      last_status: safeUrl ? store.supabase_config?.last_status ?? 'unconfigured' : 'unconfigured',
      last_message: safeUrl ? store.supabase_config?.last_message ?? '' : '',
    };

    setRuntimeSupabaseKeys({
      anonKey: parsed.data.anon_key ? parsed.data.anon_key : undefined,
      serviceRoleKey: parsed.data.service_role_key ? parsed.data.service_role_key : undefined,
      persistToEnv: true,
    });

    saveStore();
    res.json(getSupabasePublicStatus(store));
  });

  app.put('/api/admin/supabase/toggle-auto-sync', requireAdmin, (_req, res) => {
    const store = getStore();
    if (!store.supabase_config) {
      store.supabase_config = {
        project_url: '',
        storage_bucket: 'cbt-media',
        auto_sync_enabled: true,
        last_tested_at: null,
        last_sync_at: null,
        last_pulled_at: null,
        last_status: 'unconfigured',
        last_message: '',
      };
    }
    const current = store.supabase_config.auto_sync_enabled !== false;
    store.supabase_config.auto_sync_enabled = !current;
    saveStore();
    res.json(getSupabasePublicStatus(store));
  });

  app.delete('/api/admin/supabase/session-keys', requireAdmin, (_req, res) => {
    clearRuntimeSupabaseKeys();
    const store = getStore();
    if (store.supabase_config) {
      store.supabase_config.last_status = 'unconfigured';
      store.supabase_config.last_message = 'Kunci sesi memori telah dibersihkan.';
      saveStore();
    }
    res.json(getSupabasePublicStatus(store));
  });

  app.post('/api/admin/supabase/test', requireAdmin, async (_req, res) => {
    const store = getStore();
    const result = await testSupabaseConnection(store);
    store.supabase_config = {
      project_url: store.supabase_config?.project_url ?? '',
      storage_bucket: store.supabase_config?.storage_bucket ?? 'cbt-media',
      auto_sync_enabled: store.supabase_config?.auto_sync_enabled ?? true,
      last_tested_at: result.tested_at,
      last_sync_at: store.supabase_config?.last_sync_at ?? null,
      last_pulled_at: store.supabase_config?.last_pulled_at ?? null,
      last_status: result.ok ? 'connected' : 'error',
      last_message: result.message,
    };
    saveStore();
    res.json({
      result,
      status: getSupabasePublicStatus(store),
    });
  });

  app.post('/api/admin/supabase/sync', requireAdmin, async (_req, res) => {
    const store = getStore();
    try {
      const summary = await syncLocalStoreToSupabase(store);
      store.supabase_config = {
        project_url: store.supabase_config?.project_url ?? '',
        storage_bucket: store.supabase_config?.storage_bucket ?? 'cbt-media',
        auto_sync_enabled: store.supabase_config?.auto_sync_enabled ?? true,
        last_tested_at: store.supabase_config?.last_tested_at ?? summary.synced_at,
        last_sync_at: summary.synced_at,
        last_pulled_at: store.supabase_config?.last_pulled_at ?? null,
        last_status: 'connected',
        last_message: summary.message,
      };
      saveStore();
      res.json({
        summary,
        status: getSupabasePublicStatus(store),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Supabase.';
      if (store.supabase_config) {
        store.supabase_config.last_status = 'error';
        store.supabase_config.last_message = msg;
        saveStore();
      }
      res.status(400).json({ error: msg, status: getSupabasePublicStatus(store) });
    }
  });

  app.post('/api/admin/supabase/pull', requireAdmin, async (_req, res) => {
    const store = getStore();
    try {
      const summary = await pullFromSupabaseToLocalStore(store);
      if (store.supabase_config) {
        store.supabase_config.last_pulled_at = summary.pulled_at;
        store.supabase_config.last_message = summary.message;
      }
      saveStore();
      res.json({
        summary,
        status: getSupabasePublicStatus(store),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menarik data dari Supabase.';
      res.status(400).json({ error: msg, status: getSupabasePublicStatus(store) });
    }
  });

  app.put('/api/admin/pin', requireAdmin, (req, res) => {
    const envPin = getEnvAdminPin();
    if (envPin) {
      res.status(400).json({
        error:
          'PIN Admin saat ini dikunci oleh environment variable ADMIN_PIN. Ubah melalui panel Secrets untuk menggantinya.',
      });
      return;
    }
    const parsed = changePinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Input PIN tidak valid.' });
      return;
    }
    const store = getStore();
    if (!store.admin_pin_hash || !verifyPinHash(parsed.data.current_pin, store.admin_pin_hash)) {
      res.status(401).json({ error: 'PIN saat ini tidak sesuai.' });
      return;
    }
    store.admin_pin_hash = hashPin(parsed.data.new_pin);
    saveStore();
    res.json({ updated: true });
  });

  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Gagal mengunggah gambar.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'File gambar belum dipilih.' });
        return;
      }
      const ext = ALLOWED_IMAGE_MIMES[req.file.mimetype];
      if (!ext) {
        res.status(400).json({ error: 'Tipe file tidak diizinkan.' });
        return;
      }
      const filename = `${crypto.randomUUID()}${ext}`;
      const target = path.resolve(UPLOADS_DIR, filename);
      if (!target.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Path penyimpanan tidak valid.' });
        return;
      }
      fs.writeFileSync(target, req.file.buffer);
      res.json({ url: `/api/uploads/${filename}` });
    });
  });

  // --- PARTICIPANTS CRUD & BULK IMPORT ---
  app.post('/api/admin/participants', requireAdmin, (req, res) => {
    const parsed = participantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data peserta tidak lengkap atau tidak valid.' });
      return;
    }
    const store = getStore();
    const dup = store.participants.find(
      (p) => p.exam_number.toLowerCase() === parsed.data.exam_number.toLowerCase(),
    );
    if (dup) {
      res.status(409).json({ error: `Nomor Peserta ${parsed.data.exam_number} sudah terdaftar.` });
      return;
    }
    const created = {
      id: `part-${crypto.randomUUID()}`,
      exam_number: parsed.data.exam_number,
      full_name: parsed.data.full_name,
      class_name: parsed.data.class_name,
      is_active: parsed.data.is_active ?? true,
      created_at: new Date().toISOString(),
    };
    store.participants.unshift(created);
    saveStore();
    autoSyncParticipants(store, [created]);
    res.status(201).json({ participant: created });
  });

  app.post('/api/admin/participants/bulk', requireAdmin, (req, res) => {
    const parsed = bulkParticipantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Format baris peserta impor tidak valid.' });
      return;
    }
    const store = getStore();
    const existingNums = new Set(store.participants.map((p) => p.exam_number.toLowerCase()));
    let added = 0;
    let skipped = 0;
    const now = new Date().toISOString();
    const newlyAdded: Participant[] = [];

    for (const row of parsed.data.participants) {
      const key = row.exam_number.toLowerCase();
      if (existingNums.has(key)) {
        skipped += 1;
        continue;
      }
      existingNums.add(key);
      const partItem: Participant = {
        id: `part-${crypto.randomUUID()}`,
        exam_number: row.exam_number,
        full_name: row.full_name,
        class_name: row.class_name,
        is_active: row.is_active ?? true,
        created_at: now,
      };
      store.participants.unshift(partItem);
      newlyAdded.push(partItem);
      added += 1;
    }

    saveStore();
    autoSyncParticipants(store, newlyAdded);
    res.json({ added, skipped, total: store.participants.length });
  });

  app.put('/api/admin/participants/:id', requireAdmin, (req, res) => {
    const parsed = participantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data peserta tidak valid.' });
      return;
    }
    const store = getStore();
    const target = store.participants.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Peserta tidak ditemukan.' });
      return;
    }
    const dup = store.participants.find(
      (p) =>
        p.id !== target.id &&
        p.exam_number.toLowerCase() === parsed.data.exam_number.toLowerCase(),
    );
    if (dup) {
      res.status(409).json({ error: 'Nomor Peserta sudah digunakan oleh peserta lain.' });
      return;
    }
    target.exam_number = parsed.data.exam_number;
    target.full_name = parsed.data.full_name;
    target.class_name = parsed.data.class_name;
    if (parsed.data.photo_url !== undefined) {
      target.photo_url = sanitizeImageUrl(parsed.data.photo_url);
    }
    if (parsed.data.is_active !== undefined) target.is_active = parsed.data.is_active;
    saveStore();
    autoSyncParticipants(store, [target]);
    res.json({ participant: target });
  });

  app.patch('/api/admin/participants/:id/photo', requireAdmin, (req, res) => {
    const parsed = participantPhotoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'URL foto siswa tidak valid.' });
      return;
    }
    const store = getStore();
    const target = store.participants.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Peserta tidak ditemukan.' });
      return;
    }
    target.photo_url = sanitizeImageUrl(parsed.data.photo_url);
    saveStore();
    autoSyncParticipants(store, [target]);
    res.json({ participant: target });
  });

  app.delete('/api/admin/participants/:id', requireAdmin, (req, res) => {
    const store = getStore();
    const idx = store.participants.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Peserta tidak ditemukan.' });
      return;
    }
    const [removed] = store.participants.splice(idx, 1);
    const removedSessionIds = new Set(
      store.exam_sessions.filter((s) => s.participant_id === removed.id).map((s) => s.id),
    );
    store.exam_sessions = store.exam_sessions.filter((s) => s.participant_id !== removed.id);
    store.student_answers = store.student_answers.filter((a) => !removedSessionIds.has(a.session_id));
    store.exam_results = store.exam_results.filter((r) => r.participant_id !== removed.id);
    saveStore();
    autoDeleteParticipant(store, removed.id);
    res.json({ deleted: true });
  });

  // --- EXAMS CRUD ---
  app.post('/api/admin/exams', requireAdmin, (req, res) => {
    const parsed = examSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data jadwal ujian tidak valid.' });
      return;
    }
    const store = getStore();
    const created = {
      id: `exam-${crypto.randomUUID()}`,
      ...parsed.data,
      start_time_window: parsed.data.start_time_window ?? '08:00',
      end_time_window: parsed.data.end_time_window ?? '10:00',
      session_label: parsed.data.session_label || 'Sesi 1 — Pagi',
      created_at: new Date().toISOString(),
    };
    store.exams.unshift(created);
    saveStore();
    autoSyncExam(store, created);
    res.status(201).json({ exam: { ...created, question_count: 0 } });
  });

  app.put('/api/admin/exams/:id', requireAdmin, (req, res) => {
    const parsed = examSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data jadwal ujian tidak valid.' });
      return;
    }
    const store = getStore();
    const target = store.exams.find((e) => e.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Ujian tidak ditemukan.' });
      return;
    }
    const { start_time_window, end_time_window, session_label, ...core } = parsed.data;
    Object.assign(target, core);
    if (start_time_window !== undefined) target.start_time_window = start_time_window;
    if (end_time_window !== undefined) target.end_time_window = end_time_window;
    if (session_label !== undefined) target.session_label = session_label;
    saveStore();
    autoSyncExam(store, target);
    res.json({ exam: target });
  });

  app.put('/api/admin/exams/:id/randomize-answers', requireAdmin, (req, res) => {
    const parsed = examRandomizeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Konfigurasi acak jawaban tidak valid.' });
      return;
    }
    const store = getStore();
    const target = store.exams.find((e) => e.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Ujian tidak ditemukan.' });
      return;
    }
    target.randomize_answers = parsed.data.randomize_answers;
    if (typeof parsed.data.randomize_questions === 'boolean') {
      target.randomize_questions = parsed.data.randomize_questions;
    }
    saveStore();
    autoSyncExam(store, target);
    res.json({ exam: target });
  });

  app.patch('/api/admin/exams/:id/schedule', requireAdmin, (req, res) => {
    const parsed = examScheduleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Data jadwal & durasi ujian tidak valid.',
      });
      return;
    }
    const store = getStore();
    const target = store.exams.find((e) => e.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Ujian tidak ditemukan.' });
      return;
    }
    target.exam_date = parsed.data.exam_date;
    target.start_time_window = parsed.data.start_time_window;
    target.end_time_window = parsed.data.end_time_window;
    target.session_label = parsed.data.session_label;
    target.duration_minutes = parsed.data.duration_minutes;
    target.is_active = parsed.data.is_active;
    saveStore();
    autoSyncExam(store, target);
    res.json({ exam: target });
  });

  app.delete('/api/admin/exams/:id', requireAdmin, (req, res) => {
    const store = getStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ujian tidak ditemukan.' });
      return;
    }
    const [removed] = store.exams.splice(idx, 1);
    const removedSessionIds = new Set(
      store.exam_sessions.filter((s) => s.exam_id === removed.id).map((s) => s.id),
    );
    store.questions = store.questions.filter((q) => q.exam_id !== removed.id);
    store.exam_sessions = store.exam_sessions.filter((s) => s.exam_id !== removed.id);
    store.student_answers = store.student_answers.filter((a) => !removedSessionIds.has(a.session_id));
    store.exam_results = store.exam_results.filter((r) => r.exam_id !== removed.id);
    saveStore();
    autoDeleteExam(store, removed.id);
    res.json({ deleted: true });
  });

  // --- QUESTIONS BANK CRUD ---
  app.get('/api/admin/exams/:examId/questions', requireAdmin, (req, res) => {
    const store = getStore();
    const questions = store.questions
      .filter((q) => q.exam_id === req.params.examId)
      .sort((a, b) => a.question_number - b.question_number);
    res.json({ questions });
  });

  app.post('/api/admin/exams/:examId/questions', requireAdmin, (req, res) => {
    const parsed = questionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Format soal tidak lengkap atau tidak valid.',
      });
      return;
    }
    const store = getStore();
    const exam = store.exams.find((e) => e.id === req.params.examId);
    if (!exam) {
      res.status(404).json({ error: 'Mata pelajaran ujian tidak ditemukan.' });
      return;
    }

    const d = parsed.data;
    const created: Question = {
      id: `q-${crypto.randomUUID()}`,
      exam_id: exam.id,
      question_number: d.question_number,
      question_type: d.question_type,
      class_level: d.class_level || '',
      question_text: d.question_text,
      image_url: sanitizeImageUrl(d.image_url),
      option_a: d.option_a,
      option_b: d.option_b,
      option_c: d.option_c,
      option_d: d.option_d,
      option_e: d.option_e ?? '',
      option_a_image: sanitizeImageUrl(d.option_a_image),
      option_b_image: sanitizeImageUrl(d.option_b_image),
      option_c_image: sanitizeImageUrl(d.option_c_image),
      option_d_image: sanitizeImageUrl(d.option_d_image),
      option_e_image: sanitizeImageUrl(d.option_e_image),
      correct_answer: d.correct_answer,
      correct_answers: d.correct_answers,
      matching_pairs: d.matching_pairs,
      true_false_statements: d.true_false_statements,
      accepted_answers: d.accepted_answers,
      essay_rubric: d.essay_rubric,
      essay_keywords: d.essay_keywords,
      randomize_options: d.randomize_options ?? null,
      score_weight: d.score_weight,
    };
    store.questions.push(created);
    saveStore();
    autoSyncQuestions(store, [created]);
    res.status(201).json({ question: created });
  });

  app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
    const parsed = questionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Format soal tidak valid.',
      });
      return;
    }
    const store = getStore();
    const target = store.questions.find((q) => q.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Soal tidak ditemukan.' });
      return;
    }
    const d = parsed.data;
    target.question_number = d.question_number;
    target.question_type = d.question_type;
    target.class_level = d.class_level || '';
    target.question_text = d.question_text;
    target.image_url = sanitizeImageUrl(d.image_url);
    target.option_a = d.option_a;
    target.option_b = d.option_b;
    target.option_c = d.option_c;
    target.option_d = d.option_d;
    target.option_e = d.option_e ?? '';
    target.option_a_image = sanitizeImageUrl(d.option_a_image);
    target.option_b_image = sanitizeImageUrl(d.option_b_image);
    target.option_c_image = sanitizeImageUrl(d.option_c_image);
    target.option_d_image = sanitizeImageUrl(d.option_d_image);
    target.option_e_image = sanitizeImageUrl(d.option_e_image);
    target.correct_answer = d.correct_answer;
    target.correct_answers = d.correct_answers;
    target.matching_pairs = d.matching_pairs;
    target.true_false_statements = d.true_false_statements;
    target.accepted_answers = d.accepted_answers;
    target.essay_rubric = d.essay_rubric;
    target.essay_keywords = d.essay_keywords;
    target.randomize_options = d.randomize_options ?? null;
    target.score_weight = d.score_weight;
    saveStore();
    autoSyncQuestions(store, [target]);
    res.json({ question: target });
  });

  app.patch('/api/admin/questions/:id/randomize', requireAdmin, (req, res) => {
    const parsed = questionRandomizeOverrideSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pengaturan acak soal tidak valid.' });
      return;
    }
    const store = getStore();
    const target = store.questions.find((q) => q.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Soal tidak ditemukan.' });
      return;
    }
    target.randomize_options = parsed.data.randomize_options;
    saveStore();
    autoSyncQuestions(store, [target]);
    res.json({ question: target });
  });

  app.delete('/api/admin/questions/:id', requireAdmin, (req, res) => {
    const store = getStore();
    const idx = store.questions.findIndex((q) => q.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Soal tidak ditemukan.' });
      return;
    }
    const [removed] = store.questions.splice(idx, 1);
    store.student_answers = store.student_answers.filter((a) => a.question_id !== removed.id);
    saveStore();
    autoDeleteQuestion(store, removed.id);
    res.json({ deleted: true });
  });

  // --- PROCTOR RESET PARTICIPANT SESSION ---
  app.post('/api/admin/sessions/:sessionId/reset', requireAdmin, (req, res) => {
    const store = getStore();
    const session = store.exam_sessions.find((s) => s.id === req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    store.exam_sessions = store.exam_sessions.filter((s) => s.id !== session.id);
    store.student_answers = store.student_answers.filter((a) => a.session_id !== session.id);
    store.exam_results = store.exam_results.filter((r) => r.session_id !== session.id);
    saveStore();
    autoDeleteSession(store, session.id);
    res.json({ reset: true });
  });

  // --- VITE / STATIC FRONTEND SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CBT Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CBT server:', err);
  process.exit(1);
});
