export type OptionKey = 'A' | 'B' | 'C' | 'D' | 'E';

export type QuestionType =
  | 'multiple_choice'
  | 'complex_multiple_choice'
  | 'matching'
  | 'true_false'
  | 'short_answer'
  | 'essay';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Pilihan Ganda',
  complex_multiple_choice: 'Pilihan Ganda Kompleks',
  matching: 'Menjodohkan',
  true_false: 'Benar / Salah',
  short_answer: 'Isian Singkat',
  essay: 'Uraian / Esai',
};

export type RandomizableQuestionType =
  | 'multiple_choice'
  | 'complex_multiple_choice'
  | 'matching'
  | 'true_false';

export interface RandomizeAnswersConfig {
  multiple_choice: boolean;
  complex_multiple_choice: boolean;
  matching: boolean;
  true_false: boolean;
}

export const DEFAULT_RANDOMIZE_ANSWERS: RandomizeAnswersConfig = {
  multiple_choice: false,
  complex_multiple_choice: false,
  matching: true,
  true_false: false,
};

export type PassingStatus = 'Lulus' | 'Belum Lulus' | 'Dicurigai Curang';

export interface MatchingPair {
  id: string;
  left_text: string;
  right_text: string;
}

export interface StudentMatchingPrompt {
  id: string;
  left_text: string;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  is_true: boolean;
}

export interface StudentTrueFalseStatement {
  id: string;
  text: string;
}

export const CLASS_LEVEL_PRESETS: string[] = [
  'Kelas 1',
  'Kelas 2',
  'Kelas 3',
  'Kelas 4',
  'Kelas 5',
  'Kelas 6',
  'Kelas 7',
  'Kelas 8',
  'Kelas 9',
  'Kelas 10',
  'Kelas 11',
  'Kelas 12',
];

const ROMAN_BY_GRADE: Record<string, string> = {
  '1': 'I',
  '2': 'II',
  '3': 'III',
  '4': 'IV',
  '5': 'V',
  '6': 'VI',
  '7': 'VII',
  '8': 'VIII',
  '9': 'IX',
  '10': 'X',
  '11': 'XI',
  '12': 'XII',
};

export function matchesClassLevel(participantClassName: string, selectedClass: string): boolean {
  const target = selectedClass.trim();
  if (!target) return true;
  const normalizedTarget = target.toLowerCase();
  const normalizedSource = participantClassName.trim().toLowerCase();
  if (normalizedSource.includes(normalizedTarget)) return true;

  const gradeMatch = /^kelas\s+(\d{1,2})$/i.exec(target);
  if (gradeMatch) {
    const num = gradeMatch[1];
    const roman = ROMAN_BY_GRADE[num];
    const numRegex = new RegExp(`(^|[^0-9])${num}([^0-9]|$)`, 'i');
    if (numRegex.test(participantClassName)) return true;
    if (roman) {
      const romanRegex = new RegExp(`(^|[^a-z])${roman}([^a-z]|$)`, 'i');
      if (romanRegex.test(participantClassName)) return true;
    }
  }
  return false;
}

export interface InstitutionSettings {
  id: string;
  school_name: string;
  logo_url: string;
  academic_year: string;
  exam_event_name: string;
  default_passing_score: number;
  cheat_audio_enabled?: boolean;
  cheat_audio_volume?: number;
  selected_class_level?: string;
}

export interface SupabasePublicSettings {
  project_url: string;
  storage_bucket: string;
  auto_sync_enabled?: boolean;
  last_tested_at: string | null;
  last_sync_at: string | null;
  last_pulled_at?: string | null;
  last_status: 'unconfigured' | 'connected' | 'error';
  last_message: string;
}

export interface SupabaseTableCounts {
  institution: number;
  exams: number;
  participants: number;
  questions: number;
  exam_sessions: number;
  student_answers: number;
  exam_results: number;
}

export interface SupabaseTableCheck {
  table: string;
  ready: boolean;
  detail: string;
}

export interface SupabaseTestResult {
  ok: boolean;
  latency_ms: number;
  message: string;
  tables: SupabaseTableCheck[];
  storage_bucket_ready: boolean;
  storage_detail: string;
  tested_at: string;
}

export interface SupabaseSyncSummary {
  ok: boolean;
  synced_at: string;
  counts: SupabaseTableCounts;
  message: string;
}

export interface SupabasePullSummary {
  ok: boolean;
  pulled_at: string;
  counts: SupabaseTableCounts;
  message: string;
}

export interface SupabaseStatusResponse {
  project_url: string;
  storage_bucket: string;
  auto_sync_enabled: boolean;
  url_source: 'env' | 'admin' | 'none';
  anon_key_source: 'env' | 'runtime' | 'none';
  service_key_source: 'env' | 'runtime' | 'none';
  has_anon_key: boolean;
  has_service_role_key: boolean;
  env_configured: boolean;
  last_tested_at: string | null;
  last_sync_at: string | null;
  last_pulled_at: string | null;
  last_status: 'unconfigured' | 'connected' | 'error';
  last_message: string;
  local_counts: SupabaseTableCounts;
}

export interface Exam {
  id: string;
  title: string;
  subject_name: string;
  duration_minutes: number;
  passing_score: number;
  exam_date: string;
  start_time_window?: string;
  end_time_window?: string;
  session_label?: string;
  is_active: boolean;
  randomize_questions: boolean;
  randomize_answers: RandomizeAnswersConfig;
  created_at: string;
  question_count?: number;
  question_type_counts?: Partial<Record<QuestionType, number>>;
}

export interface Participant {
  id: string;
  exam_number: string;
  full_name: string;
  class_name: string;
  photo_url?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Question {
  id: string;
  exam_id: string;
  question_number: number;
  question_type: QuestionType;
  class_level?: string;
  question_text: string;
  image_url: string | null;
  // Used by multiple_choice & complex_multiple_choice
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  option_a_image: string | null;
  option_b_image: string | null;
  option_c_image: string | null;
  option_d_image: string | null;
  option_e_image: string | null;
  correct_answer: OptionKey;
  correct_answers?: OptionKey[];
  // Used by matching
  matching_pairs?: MatchingPair[];
  // Used by true_false
  true_false_statements?: TrueFalseStatement[];
  // Used by short_answer
  accepted_answers?: string[];
  // Used by essay
  essay_rubric?: string;
  essay_keywords?: string[];
  // Optional per-question answer randomization override (null/undefined = follow exam config)
  randomize_options?: boolean | null;
  score_weight: number;
}

export interface StudentQuestion {
  id: string;
  exam_id: string;
  question_number: number;
  question_type: QuestionType;
  class_level?: string;
  question_text: string;
  image_url: string | null;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  option_e: string;
  option_a_image: string | null;
  option_b_image: string | null;
  option_c_image: string | null;
  option_d_image: string | null;
  option_e_image: string | null;
  option_order?: OptionKey[];
  is_answer_randomized?: boolean;
  matching_prompts?: StudentMatchingPrompt[];
  matching_right_options?: string[];
  true_false_statements?: StudentTrueFalseStatement[];
  score_weight: number;
}

export interface ViolationLog {
  timestamp: string;
  type: 'tab_switch' | 'window_blur' | 'fullscreen_exit' | 'shortcut_blocked';
  duration_seconds: number;
  message: string;
}

export interface ExamSession {
  id: string;
  exam_id: string;
  participant_id: string;
  start_time: string;
  end_time: string | null;
  remaining_seconds: number;
  is_completed: boolean;
  violations_count: number;
  violation_logs: ViolationLog[];
  flagged_cheating: boolean;
  question_order: string[];
  ip_address: string;
}

export interface AnswerPayload {
  selected_option: OptionKey | null;
  selected_options?: OptionKey[];
  matching_answers?: Record<string, string>;
  true_false_answers?: Record<string, boolean>;
  text_answer?: string;
  is_doubtful: boolean;
  updated_at?: string;
}

export interface StudentAnswer {
  id: string;
  session_id: string;
  question_id: string;
  selected_option: OptionKey | null;
  selected_options?: OptionKey[];
  matching_answers?: Record<string, string>;
  true_false_answers?: Record<string, boolean>;
  text_answer?: string;
  manual_score?: number | null;
  proctor_note?: string;
  is_doubtful: boolean;
  updated_at: string;
}

export interface ExamResult {
  id: string;
  session_id: string;
  exam_id: string;
  participant_id: string;
  total_questions: number;
  total_correct: number;
  total_wrong: number;
  total_empty: number;
  final_score: number;
  passing_score: number;
  passing_status: PassingStatus;
  violations_count: number;
  has_essay?: boolean;
  essay_graded?: boolean;
  completed_at: string;
}

export interface EnrichedExamResult extends ExamResult {
  exam_number: string;
  full_name: string;
  class_name: string;
  exam_title: string;
  subject_name: string;
}

export interface EnrichedExamSession extends ExamSession {
  exam_number: string;
  full_name: string;
  class_name: string;
  exam_title: string;
  subject_name: string;
  answered_count: number;
  total_questions: number;
  final_score?: number;
  passing_status?: PassingStatus;
}

export interface EssayReviewItem {
  question_id: string;
  question_number: number;
  question_text: string;
  score_weight: number;
  essay_rubric: string;
  essay_keywords: string[];
  student_text: string;
  auto_score: number;
  manual_score: number | null;
  proctor_note: string;
}

export interface PublicBootstrapResponse {
  institution: InstitutionSettings;
  exams: Exam[];
}

export type ParticipantLookupResponse =
  | {
      found: true;
      exam_number: string;
      full_name: string;
      class_name: string;
    }
  | {
      found: false;
      message: string;
    };

export interface StudentLoginSuccess {
  token: string;
  institution: InstitutionSettings;
  participant: Participant;
  exam: Exam;
  session: ExamSession;
  questions: StudentQuestion[];
  answers: Record<string, AnswerPayload & { updated_at: string }>;
  server_time: string;
}

export interface AdminOverviewResponse {
  institution: InstitutionSettings;
  stats: {
    total_participants: number;
    total_completed: number;
    total_not_started: number;
    total_in_progress: number;
    average_score: number;
    pass_rate: number;
    flagged_count: number;
  };
  exams: Exam[];
  participants: Participant[];
  results: EnrichedExamResult[];
  sessions: EnrichedExamSession[];
  env_pin_override: boolean;
}

export function isQuestionAnswered(
  q: { question_type?: QuestionType; matching_prompts?: StudentMatchingPrompt[]; true_false_statements?: StudentTrueFalseStatement[] },
  ans: AnswerPayload | undefined,
): boolean {
  if (!ans) return false;
  const type = q.question_type ?? 'multiple_choice';
  switch (type) {
    case 'multiple_choice':
      return Boolean(ans.selected_option);
    case 'complex_multiple_choice':
      return Array.isArray(ans.selected_options) && ans.selected_options.length > 0;
    case 'matching': {
      const map = ans.matching_answers ?? {};
      return Object.values(map).some((v) => typeof v === 'string' && v.trim().length > 0);
    }
    case 'true_false': {
      const map = ans.true_false_answers ?? {};
      return Object.values(map).some((v) => typeof v === 'boolean');
    }
    case 'short_answer':
    case 'essay':
      return typeof ans.text_answer === 'string' && ans.text_answer.trim().length > 0;
  }
}

export function getNavigatorBadge(
  q: StudentQuestion,
  ans: AnswerPayload | undefined,
): string | null {
  if (!ans) return null;
  const type = q.question_type ?? 'multiple_choice';
  switch (type) {
    case 'multiple_choice': {
      if (!ans.selected_option) return null;
      if (q.option_order && q.option_order.length > 0) {
        const displayIdx = q.option_order.indexOf(ans.selected_option);
        const displayLabels: OptionKey[] = ['A', 'B', 'C', 'D', 'E'];
        return displayIdx >= 0 ? (displayLabels[displayIdx] ?? ans.selected_option) : ans.selected_option;
      }
      return ans.selected_option;
    }
    case 'complex_multiple_choice': {
      const len = ans.selected_options?.length ?? 0;
      return len > 0 ? `${len}✓` : null;
    }
    case 'matching': {
      const total = q.matching_prompts?.length ?? 0;
      const done = Object.values(ans.matching_answers ?? {}).filter((v) => v && v.trim().length > 0).length;
      return done > 0 ? `${done}/${total}` : null;
    }
    case 'true_false': {
      const total = q.true_false_statements?.length ?? 0;
      const done = Object.values(ans.true_false_answers ?? {}).filter((v) => typeof v === 'boolean').length;
      return done > 0 ? `${done}/${total}` : null;
    }
    case 'short_answer':
      return ans.text_answer && ans.text_answer.trim().length > 0 ? 'ISI' : null;
    case 'essay':
      return ans.text_answer && ans.text_answer.trim().length > 0 ? 'ESAI' : null;
  }
}
