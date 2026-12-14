export const SUPABASE_DDL_SQL = `-- ============================================================================
-- SKEMA DATABASE RELASIONAL CBT SEKOLAH / MADRASAH (PostgreSQL 16 / Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profil Satuan Pendidikan & Pengaturan Ujian
CREATE TABLE IF NOT EXISTS public.institution_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_name TEXT NOT NULL,
  logo_url TEXT,
  academic_year TEXT NOT NULL DEFAULT '2025/2026',
  exam_event_name TEXT NOT NULL DEFAULT 'Madrasah Competition OMI 2026',
  default_passing_score NUMERIC(5,2) NOT NULL DEFAULT 75.00,
  cheat_audio_enabled BOOLEAN NOT NULL DEFAULT true,
  cheat_audio_volume INTEGER NOT NULL DEFAULT 80 CHECK (cheat_audio_volume BETWEEN 0 AND 100),
  selected_class_level TEXT NOT NULL DEFAULT '',
  admin_pin_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Daftar Ujian / Mata Pelajaran
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  passing_score NUMERIC(5,2) NOT NULL DEFAULT 75.00,
  exam_date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_time_window TIME NOT NULL DEFAULT '08:00',
  end_time_window TIME NOT NULL DEFAULT '10:00',
  session_label TEXT NOT NULL DEFAULT 'Sesi 1 — Pagi',
  is_active BOOLEAN NOT NULL DEFAULT true,
  randomize_questions BOOLEAN NOT NULL DEFAULT false,
  randomize_answers JSONB NOT NULL DEFAULT '{"multiple_choice":false,"complex_multiple_choice":false,"matching":true,"true_false":false}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Daftar Peserta Ujian
CREATE TABLE IF NOT EXISTS public.participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  photo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_participants_exam_number
  ON public.participants (exam_number);

-- 4. Bank Soal (Mendukung 6 Tipe Soal, LaTeX/KaTeX & Gambar Stimulus / Opsi)
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_number INTEGER NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'multiple_choice' CHECK (
    question_type IN (
      'multiple_choice',
      'complex_multiple_choice',
      'matching',
      'true_false',
      'short_answer',
      'essay'
    )
  ),
  class_level TEXT NOT NULL DEFAULT '',
  question_text TEXT NOT NULL,
  image_url TEXT,
  option_a TEXT NOT NULL DEFAULT '',
  option_b TEXT NOT NULL DEFAULT '',
  option_c TEXT NOT NULL DEFAULT '',
  option_d TEXT NOT NULL DEFAULT '',
  option_e TEXT NOT NULL DEFAULT '',
  option_a_image TEXT,
  option_b_image TEXT,
  option_c_image TEXT,
  option_d_image TEXT,
  option_e_image TEXT,
  correct_answer CHAR(1) CHECK (correct_answer IN ('A','B','C','D','E')),
  question_config JSONB NOT NULL DEFAULT '{}'::jsonb, -- correct_answers[], matching_pairs[], true_false_statements[], accepted_answers[], essay_rubric, essay_keywords[]
  randomize_options BOOLEAN, -- NULL = ikuti pengaturan ujian, TRUE = selalu acak, FALSE = jangan acak
  score_weight NUMERIC(6,2) NOT NULL DEFAULT 10.00,
  UNIQUE (exam_id, question_number)
);

CREATE INDEX IF NOT EXISTS idx_questions_exam_id
  ON public.questions (exam_id, question_number);

-- 5. Sesi Ujian Peserta (Timer Server & Log Anti-Kecurangan)
CREATE TABLE IF NOT EXISTS public.exam_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_time TIMESTAMPTZ,
  remaining_seconds INTEGER NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  violations_count INTEGER NOT NULL DEFAULT 0,
  flagged_cheating BOOLEAN NOT NULL DEFAULT false,
  ip_address INET,
  UNIQUE (exam_id, participant_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_lookup
  ON public.exam_sessions (exam_id, participant_id, is_completed);

-- 6. Jawaban Siswa per Item (Auto-Save, Multi-Tipe & Koreksi Manual Esai)
CREATE TABLE IF NOT EXISTS public.student_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.exam_sessions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  selected_option CHAR(1) CHECK (selected_option IN ('A','B','C','D','E')),
  answer_payload JSONB NOT NULL DEFAULT '{}'::jsonb, -- selected_options[], matching_answers{}, true_false_answers{}, text_answer
  manual_score NUMERIC(6,2),
  proctor_note TEXT,
  is_doubtful BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_student_answers_session
  ON public.student_answers (session_id);

-- 7. Rekapitulasi Nilai Akhir
CREATE TABLE IF NOT EXISTS public.exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  total_correct INTEGER NOT NULL DEFAULT 0,
  total_wrong INTEGER NOT NULL DEFAULT 0,
  total_empty INTEGER NOT NULL DEFAULT 0,
  final_score NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  passing_status TEXT NOT NULL CHECK (passing_status IN ('Lulus', 'Belum Lulus', 'Dicurigai Curang')),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (exam_id, participant_id)
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) & STORAGE BUCKET POLICIES
-- ============================================================================
ALTER TABLE public.institution_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

-- Siswa hanya boleh membaca soal melalui Server Action / API yang menyaring kolom correct_answer.
-- Akses langsung ke tabel questions dan institution_settings.admin_pin_hash hanya untuk service_role/proktor.
CREATE POLICY "Public read active exams" ON public.exams
  FOR SELECT USING (is_active = true);

-- Storage Bucket untuk Gambar Stimulus & Opsi Soal:
-- INSERT INTO storage.buckets (id, name, public) VALUES ('cbt-media', 'cbt-media', true);
`;
