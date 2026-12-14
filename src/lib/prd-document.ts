export interface PrdSection {
  id: string;
  code: string;
  title: string;
  summary: string;
  items: string[];
}

export const PRD_SECTIONS: PrdSection[] = [
  {
    id: 'overview',
    code: '01',
    title: 'Ringkasan Produk & Target Kapasitas',
    summary:
      'Aplikasi Web Computer Based Test (CBT) Sekolah/Madrasah untuk menyelenggarakan ujian daring skala nasional yang stabil, responsif, dan aman pada akses konkuren 100+ peserta bersamaan.',
    items: [
      'Arsitektur dua peran terisolasi: Administrator/Proktor Ujian dan Siswa/Peserta Ujian.',
      'Mendukung formula matematika, fisika, dan kimia berbasis LaTeX/KaTeX yang dirender instan di sisi klien tanpa eksekusi HTML mentah.',
      'Mendukung unggah gambar stimulus soal dan gambar opsi jawaban dengan rasio proporsional serta fitur perbesar (zoom).',
      'Dirancang menggunakan tema dark mode kontras tinggi yang nyaman untuk pengerjaan ujian berdurasi panjang.',
    ],
  },
  {
    id: 'anti-cheat',
    code: '02',
    title: 'Protokol Integritas & Anti-Kecurangan',
    summary:
      'Mekanisme pengamanan aktif di ruang ujian untuk mendeteksi, memperingatkan, dan menindak upaya kecurangan secara otomatis.',
    items: [
      'Fullscreen Enforcement: Ujian mensyaratkan mode layar penuh (Fullscreen API) dengan dialog pemulihan otomatis apabila peserta keluar dari mode layar penuh.',
      'Tab/Window Switch Detection: Memantau event visibilitychange dan blur; jika peserta meninggalkan halaman ujian selama >= 5 detik, sistem menampilkan peringatan dan mencatat log pelanggaran ke server.',
      'Batas Toleransi & Auto-Disqualification: Maksimal 2 kali peringatan; pelanggaran ke-3 memicu force submit otomatis dan menandai hasil sebagai "Dicurigai Curang".',
      'Browser Lockout: Memblokir klik kanan (contextmenu), salin-tempel (Ctrl+C/V), lihat sumber (Ctrl+U), F12, PrintScreen, dan pintasan DevTools, sambil tetap mengizinkan pengetikan normal pada kolom Isian Singkat dan Uraian/Esai.',
    ],
  },
  {
    id: 'question-types',
    code: '03',
    title: 'Bank Soal 6 Tipe & Pengaturan Acak Jawaban',
    summary:
      'Dukungan penuh terhadap variasi instrumen evaluasi kurikulum modern beserta pengacakan terpisah di sisi server.',
    items: [
      '6 Tipe Soal Terintegrasi: Pilihan Ganda, Pilihan Ganda Kompleks (multi-pilih), Menjodohkan (interaktif 2 kolom), Benar/Salah (tabel pernyataan), Isian Singkat (pencocokan otomatis case-insensitive), dan Uraian/Esai (rubrik + kata kunci awal + koreksi manual proktor).',
      'Menu Acak Jawaban: Pengaturan acak terpisah untuk 4 tipe soal (Pilihan Ganda, PG Kompleks, Menjodohkan, Benar/Salah) per paket ujian maupun pengecualian per butir soal.',
      'Pengacakan deterministik berbasis seed unik per sesi peserta di server memastikan urutan jawaban konsisten saat halaman dimuat ulang tanpa mengubah keakuratan kunci penilaian.',
    ],
  },
  {
    id: 'student-offline',
    code: '04',
    title: 'Alur Peserta Ujian & Ketahanan Jaringan Offline',
    summary:
      'Pengalaman pengerjaan soal yang aman terhadap gangguan jaringan sementara dengan sinkronisasi otomatis.',
    items: [
      'Validasi Login Peserta: Memeriksa Nomor Peserta, Nama Peserta, dan Mata Pelajaran terhadap database; menampilkan modal "Data tidak ditemukan" atau "Sudah Ujian" jika peserta telah menyelesaikan sesi.',
      'Auto-Save per Item: Setiap pilihan atau ketikan langsung tersimpan ke memori lokal (localStorage) dan disinkronkan secara asinkron (debounced sync) ke server.',
      'Mode Offline Aman: Bila koneksi terputus, banner "Koneksi Terputus - Jawaban Disimpan di Memori Lokal" muncul dan peserta tetap dapat melanjutkan pengerjaan hingga jaringan pulih.',
      'Timer Otoritatif Server: Hitung mundur disinkronkan dengan waktu server (peringatan merah saat sisa < 5 menit) dan otomatis mengirim jawaban saat waktu habis.',
    ],
  },
  {
    id: 'admin-proctor',
    code: '05',
    title: 'Panel Administrator & Proktor Ujian',
    summary:
      'Pusat kendali operasional lengkap untuk persiapan, pelaksanaan, pemantauan, koreksi, dan pelaporan hasil ujian.',
    items: [
      'Dashboard & Profil Lembaga: Pengaturan nama sekolah/madrasah, tahun ajaran, nama kompetisi/ujian, KKM default, unggah logo, dan manajemen PIN Admin (scrypt hash / ADMIN_PIN env).',
      'Manajemen Peserta: CRUD peserta dan impor massal file Excel (.xlsx) / CSV dengan deteksi duplikasi nomor peserta.',
      'Jadwal & Durasi Ujian serta Daftar Ujian: Pengaturan tanggal pelaksanaan, rentang jam sesi, label sesi, durasi pengerjaan, KKM, status aktif, dan acak urutan soal.',
      'Rekap Nilai, Koreksi Esai & Reset Peserta: Ekspor rekap nilai ke Excel (.xlsx) dan PDF, koreksi manual jawaban uraian dengan perhitungan ulang skor otomatis, serta fitur reset sesi peserta untuk ujian ulang.',
    ],
  },
  {
    id: 'security-data',
    code: '06',
    title: 'Arsitektur Data & Keamanan Aplikasi',
    summary:
      'Isolasi ketat antara data sensitif proktor dan payload klien siswa dengan validasi skema end-to-end.',
    items: [
      '7 Tabel Inti Relasional: institution_settings, exams, participants, questions, exam_sessions, student_answers, dan exam_results dilengkapi indeks pencarian cepat serta Row Level Security (RLS).',
      'Isolasi Kunci Jawaban: Kunci jawaban (correct_answer, correct_answers, is_true, accepted_answers, essay_rubric, essay_keywords) tidak pernah dikirim ke klien siswa.',
      'Otentikasi & Validasi: Seluruh endpoint dilindungi token Bearer bertanda tangan HMAC (disimpan di memori aplikasi) serta validasi skema Zod di sisi server.',
    ],
  },
];

export const PRD_MARKDOWN = `# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## Aplikasi Web Computer Based Test (CBT) Sekolah / Madrasah

${PRD_SECTIONS.map(
  (sec) => `## ${sec.code}. ${sec.title}
${sec.summary}

${sec.items.map((item) => `- ${item}`).join('\n')}`,
).join('\n\n')}
`;
