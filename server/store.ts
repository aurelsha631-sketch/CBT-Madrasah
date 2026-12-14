import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
  type StudentAnswer,
  type SupabasePublicSettings,
} from '../src/types/cbt.ts';

export interface CBTDatabaseState {
  institution: InstitutionSettings;
  admin_pin_hash: string | null;
  supabase_config?: SupabasePublicSettings;
  exams: Exam[];
  participants: Participant[];
  questions: Question[];
  exam_sessions: ExamSession[];
  student_answers: StudentAnswer[];
  exam_results: ExamResult[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'cbt-store.json');

function createMultiTypeShowcaseQuestions(examMathId: string, examIpaId: string): Question[] {
  return [
    // 1. Pilihan Ganda Kompleks (Matematika)
    {
      id: 'q-math-complex-1',
      exam_id: examMathId,
      question_number: 7,
      question_type: 'complex_multiple_choice',
      question_text:
        'Diketahui fungsi kuadrat $f(x) = x^2 - 6x + 8$. Pilihlah **semua pernyataan yang benar** mengenai grafik fungsi tersebut (jawaban benar lebih dari satu):',
      image_url: null,
      option_a: 'Grafik memotong sumbu-$x$ di titik $(2, 0)$ dan $(4, 0)$',
      option_b: 'Sumbu simetri grafik berada pada garis $x = 6$',
      option_c: 'Titik puncak (minimum) grafik adalah $(3, -1)$',
      option_d: 'Grafik memotong sumbu-$y$ di titik $(0, 8)$',
      option_e: 'Grafik terbuka ke bawah karena $a < 0$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      correct_answers: ['A', 'C', 'D'],
      score_weight: 15,
    },
    // 2. Menjodohkan (Matematika)
    {
      id: 'q-math-match-1',
      exam_id: examMathId,
      question_number: 8,
      question_type: 'matching',
      question_text:
        'Pasangkan setiap bentuk ekspresi matematika di kolom kiri dengan nilai atau hasil penyederhanaannya yang tepat di kolom kanan:',
      image_url: null,
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_e: '',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      matching_pairs: [
        { id: 'mp-1', left_text: '$\\log_{2}(32)$', right_text: '$5$' },
        { id: 'mp-2', left_text: '$\\frac{d}{dx}(x^3)$', right_text: '$3x^2$' },
        { id: 'mp-3', left_text: '$\\sin(30^\\circ) + \\cos(60^\\circ)$', right_text: '$1$' },
        { id: 'mp-4', left_text: '$\\sqrt{144} - 5$', right_text: '$7$' },
      ],
      score_weight: 20,
    },
    // 3. Benar / Salah (Matematika)
    {
      id: 'q-math-tf-1',
      exam_id: examMathId,
      question_number: 9,
      question_type: 'true_false',
      question_text:
        'Tentukan apakah masing-masing pernyataan matematika berikut **Benar** atau **Salah**:',
      image_url: null,
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_e: '',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      true_false_statements: [
        {
          id: 'tf-1',
          text: 'Bilangan prima genap satu-satunya adalah $2$.',
          is_true: true,
        },
        {
          id: 'tf-2',
          text: 'Untuk semua bilangan real $x$, berlaku $(x + 2)^2 = x^2 + 4$.',
          is_true: false,
        },
        {
          id: 'tf-3',
          text: 'Jumlah besar sudut dalam segitiga pada bidang datar adalah $180^\\circ$.',
          is_true: true,
        },
      ],
      score_weight: 15,
    },
    // 4. Isian Singkat (Matematika)
    {
      id: 'q-math-short-1',
      exam_id: examMathId,
      question_number: 10,
      question_type: 'short_answer',
      question_text:
        'Sebuah kubus memiliki panjang rusuk $s = 5\\text{ cm}$. Berapakah volume kubus tersebut dalam satuan $\\text{cm}^3$? (Tuliskan angkanya saja)',
      image_url: null,
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_e: '',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      accepted_answers: ['125', '125 cm3', '125 cm^3'],
      score_weight: 15,
    },
    // 5. Uraian / Esai (Matematika)
    {
      id: 'q-math-essay-1',
      exam_id: examMathId,
      question_number: 11,
      question_type: 'essay',
      question_text:
        'Jelaskan langkah-langkah menentukan nilai diskriminan $D = b^2 - 4ac$ dari persamaan kuadrat $x^2 - 4x + 4 = 0$, serta jelaskan arti nilai diskriminan tersebut terhadap jenis akar-akar persamaannya.',
      image_url: null,
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_e: '',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      essay_rubric:
        'Skor penuh jika menyebutkan koefisien a=1, b=-4, c=4; menghitung D = (-4)^2 - 4(1)(4) = 16 - 16 = 0; dan menyimpulkan persamaan memiliki dua akar real yang kembar/sama (x = 2).',
      essay_keywords: ['diskriminan', '0', 'kembar', 'real', 'sama'],
      score_weight: 20,
    },
    // Tambahan variasi tipe soal pada IPA Terpadu
    {
      id: 'q-ipa-tf-1',
      exam_id: examIpaId,
      question_number: 6,
      question_type: 'true_false',
      question_text:
        'Tentukan kebenaran pernyataan mengenai hukum fisika dan biologi sel berikut ini:',
      image_url: null,
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_e: '',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      true_false_statements: [
        {
          id: 'ipa-tf-1',
          text: 'Hukum II Newton menyatakan bahwa percepatan benda berbanding lurus dengan gaya total ($F = m \\cdot a$).',
          is_true: true,
        },
        {
          id: 'ipa-tf-2',
          text: 'Sel hewan memiliki dinding sel kaku dari selulosa seperti sel tumbuhan.',
          is_true: false,
        },
        {
          id: 'ipa-tf-3',
          text: 'Mitokondria berfungsi sebagai tempat berlangsungnya respirasi seluler penghasil ATP.',
          is_true: true,
        },
      ],
      score_weight: 20,
    },
  ];
}

function createSeedState(): CBTDatabaseState {
  const now = new Date().toISOString();
  const examMathId = 'exam-matematika-terintegrasi';
  const examIpaId = 'exam-ipa-terpadu';
  const examKimiaId = 'exam-kimia-sains';

  const participants: Participant[] = [
    {
      id: 'part-001',
      exam_number: 'OMI-2026-001',
      full_name: 'Ahmad Fauzan Hakim',
      class_name: 'XII IPA 1 — MAN 1 Nusantara',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-002',
      exam_number: 'OMI-2026-002',
      full_name: 'Siti Aisyah Rahmawati',
      class_name: 'XII IPA 1 — MAN 1 Nusantara',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-003',
      exam_number: 'OMI-2026-003',
      full_name: 'Muhammad Rizky Pratama',
      class_name: 'XII IPA 2 — MAN 1 Nusantara',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-004',
      exam_number: 'OMI-2026-004',
      full_name: 'Nabila Azzahra Putri',
      class_name: 'XI IPA 1 — MAN 2 Cendekia',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-005',
      exam_number: 'OMI-2026-005',
      full_name: 'Dimas Aditya Nugroho',
      class_name: 'XI IPA 2 — MAN 2 Cendekia',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-006',
      exam_number: 'OMI-2026-006',
      full_name: 'Zahra Khairunnisa',
      class_name: 'XII IPA 1 — MAS Al-Azhar',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-007',
      exam_number: 'OMI-2026-007',
      full_name: 'Farhan Maulana Yusuf',
      class_name: 'XII IPA 3 — MAN 1 Nusantara',
      is_active: true,
      created_at: now,
    },
    {
      id: 'part-008',
      exam_number: 'OMI-2026-008',
      full_name: 'Alya Salsabila Putri',
      class_name: 'XI IPA 1 — MAS Darul Ulum',
      is_active: true,
      created_at: now,
    },
  ];

  const exams: Exam[] = [
    {
      id: examMathId,
      title: 'Babak Penyisihan — Matematika Terintegrasi',
      subject_name: 'Matematika Terintegrasi',
      duration_minutes: 60,
      passing_score: 75,
      exam_date: '2026-12-13',
      start_time_window: '07:30',
      end_time_window: '09:30',
      session_label: 'Sesi 1 — Pagi',
      is_active: true,
      randomize_questions: false,
      randomize_answers: {
        multiple_choice: true,
        complex_multiple_choice: true,
        matching: true,
        true_false: true,
      },
      created_at: now,
    },
    {
      id: examIpaId,
      title: 'Babak Penyisihan — IPA Terpadu (Fisika & Biologi)',
      subject_name: 'IPA Terpadu',
      duration_minutes: 45,
      passing_score: 70,
      exam_date: '2026-12-13',
      start_time_window: '10:00',
      end_time_window: '11:30',
      session_label: 'Sesi 2 — Menjelang Siang',
      is_active: true,
      randomize_questions: false,
      randomize_answers: {
        multiple_choice: false,
        complex_multiple_choice: false,
        matching: true,
        true_false: true,
      },
      created_at: now,
    },
    {
      id: examKimiaId,
      title: 'Tryout Nasional — Kimia & Sains Dasar',
      subject_name: 'Kimia Terintegrasi',
      duration_minutes: 45,
      passing_score: 70,
      exam_date: '2026-12-14',
      start_time_window: '08:00',
      end_time_window: '10:00',
      session_label: 'Sesi 1 — Hari Kedua',
      is_active: true,
      randomize_questions: true,
      randomize_answers: {
        multiple_choice: true,
        complex_multiple_choice: true,
        matching: true,
        true_false: true,
      },
      created_at: now,
    },
  ];

  const questions: Question[] = [
    // --- MATEMATIKA TERINTEGRASI ---
    {
      id: 'q-math-1',
      exam_id: examMathId,
      question_number: 1,
      question_type: 'multiple_choice',
      question_text:
        'Diketahui persamaan kuadrat $2x^2 - 7x + 3 = 0$ memiliki akar-akar real $x_1$ dan $x_2$ dengan $x_1 > x_2$. Dengan menggunakan rumus kuadratik $$x_{1,2} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$ tentukan nilai dari $2x_1 + 4x_2$.',
      image_url: null,
      option_a: '$6$',
      option_b: '$8$',
      option_c: '$10$',
      option_d: '$12$',
      option_e: '$14$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'B',
      score_weight: 15,
    },
    {
      id: 'q-math-2',
      exam_id: examMathId,
      question_number: 2,
      question_type: 'multiple_choice',
      question_text:
        'Perhatikan ilustrasi bangun ruang kubus $ABCD.EFGH$ dengan panjang rusuk $s = 6\\text{ cm}$ beserta limas segiempat beraturan yang berada di dalamnya. Jika titik puncak limas tepat berada di pusat bidang atas $EFGH$, maka perbandingan volume limas terhadap volume kubus adalah ...',
      image_url: '/src/assets/images/stimulus_geometry_solid_1797156168584.jpg',
      option_a: '$1 : 2$',
      option_b: '$1 : 3$',
      option_c: '$1 : 4$',
      option_d: '$2 : 3$',
      option_e: '$1 : 6$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'B',
      score_weight: 20,
    },
    {
      id: 'q-math-3',
      exam_id: examMathId,
      question_number: 3,
      question_type: 'multiple_choice',
      question_text:
        'Hitung nilai integral tentu berikut ini: $$\\int_{0}^{2} (3x^2 - 4x + 5)\\,dx$$',
      image_url: null,
      option_a: '$8$',
      option_b: '$10$',
      option_c: '$12$',
      option_d: '$14$',
      option_e: '$16$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'B',
      score_weight: 15,
    },
    {
      id: 'q-math-4',
      exam_id: examMathId,
      question_number: 4,
      question_type: 'multiple_choice',
      question_text:
        'Dalam sebuah kegiatan infak madrasah, jumlah dana yang terkumpul setiap pekan membentuk barisan aritmetika dengan suku pertama $U_1 = 150.000$ dan beda $b = 25.000$. Menggunakan rumus jumlah deret $S_n = \\frac{n}{2}(2a + (n-1)b)$, berapakah total dana yang terkumpul hingga pekan ke-8?',
      image_url: null,
      option_a: '$\\text{Rp }1.750.000$',
      option_b: '$\\text{Rp }1.800.000$',
      option_c: '$\\text{Rp }1.900.000$',
      option_d: '$\\text{Rp }1.950.000$',
      option_e: '$\\text{Rp }2.100.000$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'C',
      score_weight: 20,
    },
    {
      id: 'q-math-5',
      exam_id: examMathId,
      question_number: 5,
      question_type: 'multiple_choice',
      question_text:
        'Jika $\\sin \\alpha = \\frac{3}{5}$ untuk sudut lancip $0^\\circ < \\alpha < 90^\\circ$, maka nilai dari $\\cos 2\\alpha = \\cos^2 \\alpha - \\sin^2 \\alpha$ adalah ...',
      image_url: null,
      option_a: '$\\frac{7}{25}$',
      option_b: '$\\frac{9}{25}$',
      option_c: '$\\frac{16}{25}$',
      option_d: '$\\frac{24}{25}$',
      option_e: '$-\\frac{7}{25}$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      score_weight: 15,
    },
    {
      id: 'q-math-6',
      exam_id: examMathId,
      question_number: 6,
      question_type: 'multiple_choice',
      question_text:
        'Nilai limit fungsi trigonometri berikut $$\\lim_{x \\to 0} \\frac{\\sin 6x + \\tan 2x}{4x}$$ adalah ...',
      image_url: null,
      option_a: '$1$',
      option_b: '$\\frac{3}{2}$',
      option_c: '$2$',
      option_d: '$\\frac{5}{2}$',
      option_e: '$4$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'C',
      score_weight: 15,
    },

    // --- IPA TERPADU (FISIKA & BIOLOGI) ---
    {
      id: 'q-ipa-1',
      exam_id: examIpaId,
      question_number: 1,
      question_type: 'multiple_choice',
      question_text:
        'Perhatikan diagram dispersi cahaya putih melalui prisma kaca sama sisi di bawah ini. Berdasarkan Hukum Snellius $n_1 \\sin \\theta_1 = n_2 \\sin \\theta_2$, mengapa cahaya ungu (violet) mengalami deviasi paling besar dibandingkan cahaya merah?',
      image_url: '/src/assets/images/stimulus_physics_optics_1797156161231.jpg',
      option_a: 'Cahaya ungu memiliki panjang gelombang paling besar sehingga indeks bias kaca paling kecil',
      option_b: 'Cahaya ungu memiliki frekuensi paling tinggi sehingga indeks bias kaca terhadapnya paling besar',
      option_c: 'Cahaya merah merambat lebih lambat di dalam kaca dibandingkan cahaya ungu',
      option_d: 'Sudut puncak prisma hanya membiaskan spektrum berenergi rendah',
      option_e: 'Kecepatan cahaya merah dan ungu di dalam prisma selalu identik',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'B',
      score_weight: 20,
    },
    {
      id: 'q-ipa-2',
      exam_id: examIpaId,
      question_number: 2,
      question_type: 'multiple_choice',
      question_text:
        'Amati penampang melintang sel tumbuhan eukariotik berikut. Organel berwarna hijau dengan tumpukan membran tilakoid (grana) yang berperan langsung dalam reaksi fotosintesis $$6\\text{CO}_2 + 6\\text{H}_2\\text{O} \\xrightarrow{\\text{cahaya}} \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$$ adalah ...',
      image_url: '/src/assets/images/stimulus_biology_cell_1797156166286.jpg',
      option_a: 'Mitokondria',
      option_b: 'Badan Golgi',
      option_c: 'Kloroplas',
      option_d: 'Retikulum Endoplasma Kasar',
      option_e: 'Vakuola Sentral',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'C',
      score_weight: 20,
    },
    {
      id: 'q-ipa-3',
      exam_id: examIpaId,
      question_number: 3,
      question_type: 'multiple_choice',
      question_text:
        'Dalam reaksi fisi nuklir, terdapat defek massa sebesar $\\Delta m = 2 \\times 10^{-3}\\text{ kg}$. Menggunakan persamaan kesetaraan massa-energi Einstein $E = \\Delta m \\cdot c^2$ dengan $c = 3 \\times 10^8\\text{ m/s}$, berapakah energi yang dilepaskan?',
      image_url: null,
      option_a: '$1,8 \\times 10^{14}\\text{ J}$',
      option_b: '$6,0 \\times 10^{13}\\text{ J}$',
      option_c: '$9,0 \\times 10^{13}\\text{ J}$',
      option_d: '$1,8 \\times 10^{15}\\text{ J}$',
      option_e: '$3,6 \\times 10^{14}\\text{ J}$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      score_weight: 20,
    },
    {
      id: 'q-ipa-4',
      exam_id: examIpaId,
      question_number: 4,
      question_type: 'multiple_choice',
      question_text:
        'Sebuah rangkaian listrik terdiri atas tiga resistor identik $R = 6\\,\\Omega$ yang disusun paralel, kemudian dihubungkan dengan sumber tegangan $V = 12\\text{ V}$. Berapakah kuat arus total $I = \\frac{V}{R_{\\text{total}}}$ yang mengalir dari sumber?',
      image_url: null,
      option_a: '$2\\text{ A}$',
      option_b: '$4\\text{ A}$',
      option_c: '$6\\text{ A}$',
      option_d: '$9\\text{ A}$',
      option_e: '$12\\text{ A}$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'C',
      score_weight: 20,
    },
    {
      id: 'q-ipa-5',
      exam_id: examIpaId,
      question_number: 5,
      question_type: 'multiple_choice',
      question_text:
        'Pada sistem peredaran darah manusia, pembuluh darah yang membawa darah kaya oksigen ($\\text{O}_2$) dari paru-paru kembali menuju serambi kiri (atrium sinistra) jantung adalah ...',
      image_url: null,
      option_a: 'Arteri pulmonalis',
      option_b: 'Vena pulmonalis',
      option_c: 'Vena kava superior',
      option_d: 'Aorta dorsalis',
      option_e: 'Arteri koronaria',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'B',
      score_weight: 20,
    },

    // --- KIMIA TERINTEGRASI ---
    {
      id: 'q-kim-1',
      exam_id: examKimiaId,
      question_number: 1,
      question_type: 'multiple_choice',
      question_text:
        'Sebanyak $0,01\\text{ M}$ larutan asam kuat $\\text{HCl}$ dilarutkan sempurna dalam air. Menggunakan definisi $\\text{pH} = -\\log[\\text{H}^+]$, tentukan nilai pH larutan tersebut.',
      image_url: null,
      option_a: '$1$',
      option_b: '$2$',
      option_c: '$3$',
      option_d: '$12$',
      option_e: '$13$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'B',
      score_weight: 25,
    },
    {
      id: 'q-kim-2',
      exam_id: examKimiaId,
      question_number: 2,
      question_type: 'multiple_choice',
      question_text:
        'Pada reaksi kesetimbangan homogen: $$\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g) \\quad \\Delta H = -92\\text{ kJ}$$ Menurut asas Le Chatelier, jika suhu sistem diturunkan pada tekanan tetap, maka kesetimbangan akan bergeser ke arah ...',
      image_url: null,
      option_a: 'Kanan (eksoterm), konsentrasi $\\text{NH}_3$ bertambah',
      option_b: 'Kiri (endoterm), konsentrasi $\\text{NH}_3$ berkurang',
      option_c: 'Tidak bergeser karena katalis belum ditambahkan',
      option_d: 'Kiri, karena jumlah koefisien gas di kiri lebih besar',
      option_e: 'Tetap, hanya laju reaksi maju yang melambat',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'A',
      score_weight: 25,
    },
    {
      id: 'q-kim-3',
      exam_id: examKimiaId,
      question_number: 3,
      question_type: 'multiple_choice',
      question_text:
        'Hitung massa molar ($M_r$) dari senyawa asam sulfat $\\text{H}_2\\text{SO}_4$ jika diketahui $A_r\\text{ H} = 1$, $A_r\\text{ S} = 32$, dan $A_r\\text{ O} = 16$.',
      image_url: null,
      option_a: '$82\\text{ g/mol}$',
      option_b: '$96\\text{ g/mol}$',
      option_c: '$98\\text{ g/mol}$',
      option_d: '$100\\text{ g/mol}$',
      option_e: '$112\\text{ g/mol}$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'C',
      score_weight: 25,
    },
    {
      id: 'q-kim-4',
      exam_id: examKimiaId,
      question_number: 4,
      question_type: 'multiple_choice',
      question_text:
        'Berdasarkan persamaan gas ideal $PV = nRT$, jika $2\\text{ mol}$ gas ideal berada pada suhu $T = 300\\text{ K}$ dalam wadah bervolume $V = 24,6\\text{ L}$ dengan $R = 0,082\\text{ L}\\cdot\\text{atm}\\cdot\\text{mol}^{-1}\\cdot\\text{K}^{-1}$, maka tekanan gas $P$ adalah ...',
      image_url: null,
      option_a: '$1,0\\text{ atm}$',
      option_b: '$1,5\\text{ atm}$',
      option_c: '$2,0\\text{ atm}$',
      option_d: '$2,5\\text{ atm}$',
      option_e: '$3,0\\text{ atm}$',
      option_a_image: null,
      option_b_image: null,
      option_c_image: null,
      option_d_image: null,
      option_e_image: null,
      correct_answer: 'C',
      score_weight: 25,
    },
    ...createMultiTypeShowcaseQuestions(examMathId, examIpaId),
  ];

  const completedTime1 = new Date(Date.now() - 1000 * 60 * 48).toISOString();
  const completedTime2 = new Date(Date.now() - 1000 * 60 * 32).toISOString();
  const completedTime3 = new Date(Date.now() - 1000 * 60 * 15).toISOString();

  const exam_sessions: ExamSession[] = [
    {
      id: 'sess-seed-1',
      exam_id: examMathId,
      participant_id: 'part-006',
      start_time: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
      end_time: completedTime1,
      remaining_seconds: 1080,
      is_completed: true,
      violations_count: 0,
      violation_logs: [],
      flagged_cheating: false,
      question_order: ['q-math-1', 'q-math-2', 'q-math-3', 'q-math-4', 'q-math-5', 'q-math-6'],
      ip_address: '10.24.18.14',
    },
    {
      id: 'sess-seed-2',
      exam_id: examIpaId,
      participant_id: 'part-007',
      start_time: new Date(Date.now() - 1000 * 60 * 70).toISOString(),
      end_time: completedTime2,
      remaining_seconds: 420,
      is_completed: true,
      violations_count: 1,
      violation_logs: [
        {
          timestamp: completedTime2,
          type: 'tab_switch',
          duration_seconds: 6,
          message: 'Meninggalkan tab ujian selama 6 detik',
        },
      ],
      flagged_cheating: false,
      question_order: ['q-ipa-1', 'q-ipa-2', 'q-ipa-3', 'q-ipa-4', 'q-ipa-5'],
      ip_address: '10.24.18.29',
    },
    {
      id: 'sess-seed-3',
      exam_id: examMathId,
      participant_id: 'part-008',
      start_time: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
      end_time: completedTime3,
      remaining_seconds: 2100,
      is_completed: true,
      violations_count: 3,
      violation_logs: [
        {
          timestamp: completedTime3,
          type: 'tab_switch',
          duration_seconds: 7,
          message: 'Meninggalkan tab ujian selama 7 detik (Pelanggaran #1)',
        },
        {
          timestamp: completedTime3,
          type: 'fullscreen_exit',
          duration_seconds: 5,
          message: 'Keluar dari mode layar penuh (Pelanggaran #2)',
        },
        {
          timestamp: completedTime3,
          type: 'tab_switch',
          duration_seconds: 9,
          message: 'Meninggalkan tab ujian selama 9 detik — Force Submit otomatis (Pelanggaran #3)',
        },
      ],
      flagged_cheating: true,
      question_order: ['q-math-1', 'q-math-2', 'q-math-3', 'q-math-4', 'q-math-5', 'q-math-6'],
      ip_address: '10.24.18.42',
    },
  ];

  const exam_results: ExamResult[] = [
    {
      id: 'res-seed-1',
      session_id: 'sess-seed-1',
      exam_id: examMathId,
      participant_id: 'part-006',
      total_questions: 6,
      total_correct: 5,
      total_wrong: 1,
      total_empty: 0,
      final_score: 85,
      passing_score: 75,
      passing_status: 'Lulus',
      violations_count: 0,
      has_essay: true,
      essay_graded: false,
      completed_at: completedTime1,
    },
    {
      id: 'res-seed-2',
      session_id: 'sess-seed-2',
      exam_id: examIpaId,
      participant_id: 'part-007',
      total_questions: 5,
      total_correct: 3,
      total_wrong: 2,
      total_empty: 0,
      final_score: 60,
      passing_score: 70,
      passing_status: 'Belum Lulus',
      violations_count: 1,
      has_essay: false,
      essay_graded: true,
      completed_at: completedTime2,
    },
    {
      id: 'res-seed-3',
      session_id: 'sess-seed-3',
      exam_id: examMathId,
      participant_id: 'part-008',
      total_questions: 6,
      total_correct: 2,
      total_wrong: 1,
      total_empty: 3,
      final_score: 35,
      passing_score: 75,
      passing_status: 'Dicurigai Curang',
      violations_count: 3,
      has_essay: true,
      essay_graded: false,
      completed_at: completedTime3,
    },
  ];

  return {
    institution: {
      id: 'inst-default',
      school_name: 'MAN Insan Cendekia Nusantara',
      logo_url: '/src/assets/images/madrasah_emblem_1797156158615.jpg',
      academic_year: '2025/2026',
      exam_event_name: 'Madrasah Competition OMI 2026',
      default_passing_score: 75,
      cheat_audio_enabled: true,
      cheat_audio_volume: 80,
      selected_class_level: '',
    },
    admin_pin_hash: null,
    supabase_config: {
      project_url: '',
      storage_bucket: 'cbt-media',
      last_tested_at: null,
      last_sync_at: null,
      last_status: 'unconfigured',
      last_message: '',
    },
    exams,
    participants,
    questions,
    exam_sessions,
    student_answers: [],
    exam_results,
  };
}

let memoryState: CBTDatabaseState | null = null;

function migrateStateIfNeeded(state: CBTDatabaseState): boolean {
  let dirty = false;
  if (typeof state.institution.cheat_audio_enabled !== 'boolean') {
    state.institution.cheat_audio_enabled = true;
    dirty = true;
  }
  if (typeof state.institution.cheat_audio_volume !== 'number') {
    state.institution.cheat_audio_volume = 80;
    dirty = true;
  }
  if (typeof state.institution.selected_class_level !== 'string') {
    state.institution.selected_class_level = '';
    dirty = true;
  }
  if (!state.supabase_config) {
    state.supabase_config = {
      project_url: '',
      storage_bucket: 'cbt-media',
      last_tested_at: null,
      last_sync_at: null,
      last_status: 'unconfigured',
      last_message: '',
    };
    dirty = true;
  }
  for (const exam of state.exams) {
    if (!exam.start_time_window) {
      exam.start_time_window = '08:00';
      dirty = true;
    }
    if (!exam.end_time_window) {
      exam.end_time_window = '10:00';
      dirty = true;
    }
    if (!exam.session_label) {
      exam.session_label = 'Sesi 1 — Pagi';
      dirty = true;
    }
    if (!exam.randomize_answers) {
      exam.randomize_answers = { ...DEFAULT_RANDOMIZE_ANSWERS };
      dirty = true;
    } else {
      const ra = exam.randomize_answers;
      if (
        typeof ra.multiple_choice !== 'boolean' ||
        typeof ra.complex_multiple_choice !== 'boolean' ||
        typeof ra.matching !== 'boolean' ||
        typeof ra.true_false !== 'boolean'
      ) {
        exam.randomize_answers = {
          multiple_choice: Boolean(ra.multiple_choice),
          complex_multiple_choice: Boolean(ra.complex_multiple_choice),
          matching: ra.matching ?? true,
          true_false: Boolean(ra.true_false),
        };
        dirty = true;
      }
    }
  }
  for (const q of state.questions) {
    if (!q.question_type) {
      q.question_type = 'multiple_choice';
      dirty = true;
    }
  }

  // Ensure showcase questions for the 5 new question types exist on seeded exams if untouched
  const hasMath = state.exams.some((e) => e.id === 'exam-matematika-terintegrasi');
  const hasIpa = state.exams.some((e) => e.id === 'exam-ipa-terpadu');
  if (hasMath && hasIpa) {
    const showcase = createMultiTypeShowcaseQuestions(
      'exam-matematika-terintegrasi',
      'exam-ipa-terpadu',
    );
    const existingIds = new Set(state.questions.map((q) => q.id));
    for (const sq of showcase) {
      if (!existingIds.has(sq.id)) {
        state.questions.push(sq);
        dirty = true;
      }
    }
  }
  return dirty;
}

export function getStore(): CBTDatabaseState {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as CBTDatabaseState;
      if (parsed && parsed.institution && Array.isArray(parsed.exams)) {
        memoryState = parsed;
        if (migrateStateIfNeeded(memoryState)) {
          saveStore();
        }
        return memoryState;
      }
    }
  } catch (err) {
    console.error('Failed reading CBT store file, initializing fresh seed:', err);
  }
  memoryState = createSeedState();
  saveStore();
  return memoryState;
}

export function saveStore(): void {
  if (!memoryState) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tempPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(memoryState, null, 2), 'utf8');
    fs.renameSync(tempPath, STORE_PATH);
  } catch (err) {
    console.error('Failed persisting CBT store:', err);
  }
}

export function computeRemainingSeconds(session: ExamSession, exam: Exam): number {
  if (session.is_completed) return 0;
  const elapsedSeconds = Math.floor((Date.now() - new Date(session.start_time).getTime()) / 1000);
  const totalSeconds = exam.duration_minutes * 60;
  return Math.max(0, totalSeconds - elapsedSeconds);
}

export function computeEssayAutoScore(q: Question, textAnswer: string | undefined): number {
  const weight = q.score_weight > 0 ? q.score_weight : 1;
  const text = (textAnswer ?? '').trim().toLowerCase();
  if (!text) return 0;
  const keywords = (q.essay_keywords ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
  if (keywords.length === 0) {
    // Provisional neutral score pending manual proctor review
    return 0;
  }
  const matched = keywords.filter((kw) => text.includes(kw)).length;
  return Math.round((matched / keywords.length) * weight * 100) / 100;
}

export function evaluateQuestionAnswer(
  q: Question,
  ans: StudentAnswer | undefined,
): { status: 'correct' | 'wrong' | 'empty'; earned: number } {
  const weight = q.score_weight > 0 ? q.score_weight : 1;
  const type = q.question_type ?? 'multiple_choice';

  if (!ans) {
    return { status: 'empty', earned: 0 };
  }

  switch (type) {
    case 'multiple_choice': {
      if (!ans.selected_option) return { status: 'empty', earned: 0 };
      if (ans.selected_option === q.correct_answer) {
        return { status: 'correct', earned: weight };
      }
      return { status: 'wrong', earned: 0 };
    }

    case 'complex_multiple_choice': {
      const selected = Array.isArray(ans.selected_options)
        ? Array.from(new Set(ans.selected_options))
        : [];
      if (selected.length === 0) return { status: 'empty', earned: 0 };
      const correctSet = new Set<OptionKey>(
        q.correct_answers && q.correct_answers.length > 0
          ? q.correct_answers
          : [q.correct_answer],
      );
      let hits = 0;
      let wrongPicks = 0;
      for (const s of selected) {
        if (correctSet.has(s)) hits += 1;
        else wrongPicks += 1;
      }
      if (hits === correctSet.size && wrongPicks === 0) {
        return { status: 'correct', earned: weight };
      }
      const ratio = Math.max(0, (hits - wrongPicks) / Math.max(1, correctSet.size));
      return { status: 'wrong', earned: Math.round(ratio * weight * 100) / 100 };
    }

    case 'matching': {
      const pairs = q.matching_pairs ?? [];
      const chosen = ans.matching_answers ?? {};
      const filled = pairs.filter((p) => (chosen[p.id] ?? '').trim().length > 0);
      if (filled.length === 0) return { status: 'empty', earned: 0 };
      if (pairs.length === 0) return { status: 'empty', earned: 0 };

      let matched = 0;
      for (const pair of pairs) {
        if ((chosen[pair.id] ?? '').trim() === pair.right_text.trim()) {
          matched += 1;
        }
      }
      if (matched === pairs.length) {
        return { status: 'correct', earned: weight };
      }
      return {
        status: 'wrong',
        earned: Math.round((matched / pairs.length) * weight * 100) / 100,
      };
    }

    case 'true_false': {
      const statements = q.true_false_statements ?? [];
      const chosen = ans.true_false_answers ?? {};
      const filled = statements.filter((st) => typeof chosen[st.id] === 'boolean');
      if (filled.length === 0) return { status: 'empty', earned: 0 };
      if (statements.length === 0) return { status: 'empty', earned: 0 };

      let correctCount = 0;
      for (const st of statements) {
        if (chosen[st.id] === st.is_true) {
          correctCount += 1;
        }
      }
      if (correctCount === statements.length) {
        return { status: 'correct', earned: weight };
      }
      return {
        status: 'wrong',
        earned: Math.round((correctCount / statements.length) * weight * 100) / 100,
      };
    }

    case 'short_answer': {
      const text = (ans.text_answer ?? '').trim();
      if (!text) return { status: 'empty', earned: 0 };
      const normalized = text.toLowerCase().replace(/\s+/g, ' ');
      const accepted = (q.accepted_answers ?? []).map((a) =>
        a.trim().toLowerCase().replace(/\s+/g, ' '),
      );
      if (accepted.includes(normalized)) {
        return { status: 'correct', earned: weight };
      }
      return { status: 'wrong', earned: 0 };
    }

    case 'essay': {
      const text = (ans.text_answer ?? '').trim();
      if (!text && (ans.manual_score === undefined || ans.manual_score === null)) {
        return { status: 'empty', earned: 0 };
      }
      const score =
        typeof ans.manual_score === 'number'
          ? Math.max(0, Math.min(weight, ans.manual_score))
          : computeEssayAutoScore(q, text);
      return {
        status: score >= weight * 0.6 ? 'correct' : 'wrong',
        earned: Math.round(score * 100) / 100,
      };
    }
  }
}

export function recalculateSessionResult(
  store: CBTDatabaseState,
  session: ExamSession,
  exam: Exam,
  flaggedCheating = false,
): ExamResult {
  const existing = store.exam_results.find((r) => r.session_id === session.id);
  const examQuestions = store.questions.filter((q) => q.exam_id === exam.id);
  const answerMap = new Map<string, StudentAnswer>();
  for (const ans of store.student_answers) {
    if (ans.session_id === session.id) {
      answerMap.set(ans.question_id, ans);
    }
  }

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalEmpty = 0;
  let earnedWeight = 0;
  let maxWeight = 0;
  let hasEssay = false;
  let allEssaysGraded = true;

  for (const q of examQuestions) {
    const weight = q.score_weight > 0 ? q.score_weight : 1;
    maxWeight += weight;
    const ans = answerMap.get(q.id);
    if ((q.question_type ?? 'multiple_choice') === 'essay') {
      hasEssay = true;
      if (ans?.manual_score === undefined || ans?.manual_score === null) {
        allEssaysGraded = false;
      }
    }
    const evaluated = evaluateQuestionAnswer(q, ans);
    earnedWeight += evaluated.earned;
    if (evaluated.status === 'correct') totalCorrect += 1;
    else if (evaluated.status === 'wrong') totalWrong += 1;
    else totalEmpty += 1;
  }

  const finalScore = maxWeight > 0 ? Math.round((earnedWeight / maxWeight) * 10000) / 100 : 0;
  const isFlagged = flaggedCheating || session.flagged_cheating || session.violations_count >= 3;
  const passingStatus: PassingStatus = isFlagged
    ? 'Dicurigai Curang'
    : finalScore >= exam.passing_score
      ? 'Lulus'
      : 'Belum Lulus';

  const completedAt = session.end_time ?? new Date().toISOString();
  const result: ExamResult = {
    id: existing?.id ?? `res-${crypto.randomUUID()}`,
    session_id: session.id,
    exam_id: exam.id,
    participant_id: session.participant_id,
    total_questions: examQuestions.length,
    total_correct: totalCorrect,
    total_wrong: totalWrong,
    total_empty: totalEmpty,
    final_score: finalScore,
    passing_score: exam.passing_score,
    passing_status: passingStatus,
    violations_count: session.violations_count,
    has_essay: hasEssay,
    essay_graded: !hasEssay || allEssaysGraded,
    completed_at: completedAt,
  };

  store.exam_results = store.exam_results.filter((r) => r.session_id !== session.id);
  store.exam_results.push(result);
  saveStore();
  return result;
}

export function finalizeSessionAndGrade(
  store: CBTDatabaseState,
  session: ExamSession,
  exam: Exam,
  flaggedCheating = false,
): ExamResult {
  const existing = store.exam_results.find((r) => r.session_id === session.id);
  if (existing && session.is_completed) {
    return existing;
  }

  session.is_completed = true;
  session.flagged_cheating = flaggedCheating || session.flagged_cheating || session.violations_count >= 3;
  session.end_time = new Date().toISOString();
  session.remaining_seconds = computeRemainingSeconds(session, exam);

  return recalculateSessionResult(store, session, exam, session.flagged_cheating);
}

export function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/uploads/') || trimmed.startsWith('/src/assets/images/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
