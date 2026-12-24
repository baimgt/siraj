export interface ModuleGuide {
  tagline: string;
  purpose: string;
  steps: [string, string, string];
  note: string;
  profileSub?: 'sedekah' | 'wakaf' | 'zakat' | 'faraidh' | 'halal' | 'finance';
}

export const MODULE_GUIDES: Record<string, ModuleGuide> = {
  zakat: {
    tagline: 'Hitung kewajiban zakat Anda secara akurat di server berdasarkan acuan resmi BAZNAS RI.',
    purpose:
      'Membantu menentukan apakah harta, penghasilan, hasil panen, atau jumlah jiwa Anda sudah wajib zakat beserta besaran rupiahnya.',
    steps: [
      'Pilih jenis zakat (Penghasilan, Maal, Fitrah, atau Pertanian).',
      'Masukkan nilai harta/penghasilan dan pengurang (utang jatuh tempo / kebutuhan pokok).',
      'Klik "Hitung & Catat Zakat" — hasil dan penjelasan syariah otomatis tersimpan di Profil.',
    ],
    note: 'Acuan nisab dihitung di server (emas 85 gr, pertanian 653 kg, fitrah 2,5 kg beras/jiwa) agar hasil tidak bisa dimanipulasi.',
    profileSub: 'zakat',
  },
  faraidh: {
    tagline: 'Simulasi pembagian waris Islam dengan perhitungan pecahan eksak (Hijab, Asabah, Awl & Radd).',
    purpose:
      'Memberikan gambaran proporsi waris sesuai kaidah ilmu faraidh bagi setiap ahli waris secara transparan dan otomatis.',
    steps: [
      'Masukkan total harta bersih pewaris (setelah dikurangi biaya pemakaman, utang & wasiat).',
      'Pilih jenis kelamin pewaris lalu atur jumlah masing-masing ahli waris.',
      'Klik "Hitung & Simpan Faraidh" untuk melihat grafik batang dan tabel rincian per orang.',
    ],
    note: 'Hasil ini merupakan simulasi edukasi. Untuk penetapan hukum waris final, tetap konsultasikan dengan ulama/ahli faraidh atau Pengadilan Agama.',
    profileSub: 'faraidh',
  },
  sedekah: {
    tagline: 'Kampanye sosial terverifikasi dengan rincian alokasi dana, doa donatur & pelacakan kwitansi.',
    purpose:
      'Memastikan Anda mengetahui dengan jelas untuk apa dana disalurkan sebelum berdonasi dan melacak setiap transaksi secara transparan.',
    steps: [
      'Buka halaman Smart Sedekah dan pilih kampanye untuk membaca cerita & rencana dananya.',
      'Tentukan nominal, opsi anonim (Hamba Allah), serta tuliskan doa/dukungan.',
      'Selesaikan pembayaran sesuai instruksi QRIS/referensi dan pantau kwitansi di Profil.',
    ],
    note: 'Angka terkumpul 100% dihitung dari transaksi berstatus TERVERIFIKASI di database tanpa data simulasi.',
    profileSub: 'sedekah',
  },
  halal: {
    tagline: 'Cek registri sertifikat halal, referensi komposisi real-time, dan ajukan laporan produk.',
    purpose:
      'Membantu konsumen lebih teliti memeriksa informasi kehalalan produk tanpa mengandalkan klaim otomatis dari AI.',
    steps: [
      'Ketik nama produk atau nomor sertifikat (min. 3 huruf untuk ikut mencari referensi komposisi).',
      'Bandingkan informasi sertifikat resmi BPJPH/MUI dengan komposisi bahan kemasan.',
      'Gunakan formulir laporan jika ada produk yang perlu diverifikasi lebih lanjut.',
    ],
    note: 'Penting: Referensi komposisi Open Food Facts BUKAN sertifikat halal. Status halal resmi hanya bersumber dari BPJPH/MUI.',
    profileSub: 'halal',
  },
  wakaf: {
    tagline: 'Salurkan wakaf uang produktif ke proyek terkelola nazhir terdaftar dengan catatan permanen.',
    purpose:
      'Menghimpun amal jariyah produktif yang manfaat pokoknya terus mengalir bagi pendidikan, masjid, dan ekonomi umat.',
    steps: [
      'Pilih proyek wakaf produktif yang dikelola nazhir resmi (cek nomor registrasi BWI).',
      'Tentukan nominal wakaf uang (minimal Rp 10.000; ≥ Rp 1.000.000 layak sertifikat wakaf).',
      'Klik "Catat Wakaf" — nomor referensi tersimpan di Riwayat Wakaf Profil Anda.',
    ],
    note: 'Total terkumpul hanya menampilkan dana nyata dari database. Status menunggu verifikasi dipisahkan dari dana terverifikasi.',
    profileSub: 'wakaf',
  },
  hadith: {
    tagline: 'Kumpulan hadis pilihan lengkap teks Arab, terjemahan Indonesia, perawi & derajat hadis.',
    purpose:
      'Memudahkan belajar dan mencari rujukan hadis tematik yang ringkas, rapi, dan jelas sumber kitabnya.',
    steps: [
      'Gunakan kolom pencarian untuk mencari tema (misalnya sabar, akhlak, ilmu, atau sedekah).',
      'Baca teks Arab, terjemahan, serta nama perawi & kitab rujukan.',
      'Periksa label derajat hadis (Shahih/Hasan) sebelum mengamalkan atau membagikan.',
    ],
    note: 'Untuk pembahasan syarah mendalam, tetap rujuk kitab hadis utama atau bimbingan ustadz/ulama terpercaya.',
  },
  masjid: {
    tagline: 'Direktori masjid dengan informasi lokasi, fasilitas, dan jadwal imam.',
    purpose:
      'Membantu menemukan masjid yang nyaman untuk beribadah serta mengetahui agenda kajian atau fasilitas ramah jamaah.',
    steps: [
      'Ketik nama masjid atau kota di kolom pencarian.',
      'Tinjau alamat lengkap dan jadwal imam yang tersedia.',
      'Hubungi takmir setempat untuk konfirmasi agenda kajian terbaru.',
    ],
    note: 'Data masjid dapat terus diperbarui seiring verifikasi mitra dan pengelola masjid.',
  },
  kalender: {
    tagline: 'Panduan tanggal Hijriah hari ini, amalan sunah harian, dan jadwal hari besar Islam.',
    purpose:
      'Menemani perencanaan ibadah tahunan seperti puasa sunah, Ramadan, Idulfitri, dan Iduladha.',
    steps: [
      'Lihat kartu Hari Ini untuk mengecek padanan tanggal Hijriah & Masehi.',
      'Baca rekomendasi amalan sunah harian yang dapat dikerjakan.',
      'Pantau daftar hari besar Islam mendatang di bawahnya.',
    ],
    note: 'Penetapan awal Ramadan, Syawal, dan Dzulhijjah resmi tetap mengikuti pengumuman sidang isbat Kemenag RI.',
  },
  ibadah: {
    tagline: 'Panduan praktis wudu, salat & doa lengkap dengan checklist ibadah harian pribadi.',
    purpose:
      'Menjaga konsistensi ibadah 5 waktu, tilawah, dzikir, sedekah harian, dan puasa sunah dengan pencatatan ringan.',
    steps: [
      'Centang setiap ibadah yang sudah selesai pada bagian Checklist Hari Ini.',
      'Baca langkah-langkah panduan wudu/salat atau bacaan Arab di bawahnya.',
      'Masuk akun agar progres harian Anda tersimpan permanen di server.',
    ],
    note: 'Panduan disusun sebagai alat bantu belajar ibadah sehari-hari dengan rujukan fikih umum.',
  },
  accounting: {
    tagline: 'Buku besar keuangan pribadi/lembaga yang bersifat immutable (anti-hapus sembarangan).',
    purpose:
      'Mencatat pemasukan, pengeluaran, utang, dan piutang secara rapi dengan prinsip audit transparan.',
    steps: [
      'Pilih jenis transaksi (Pemasukan, Pengeluaran, Utang, atau Piutang) dan isi nominal.',
      'Tambahkan keterangan jelas lalu klik "Catat ke Ledger".',
      'Jika ada salah input, gunakan tombol ikon putar balik (Reversal) — riwayat asli tetap tercatat.',
    ],
    note: 'Mengikuti standar integritas data: transaksi tidak dihapus permanen melainkan dikoreksi dengan jurnal pembalik.',
  },
  muhasabah: {
    tagline: 'Jurnal refleksi diri harian yang dienkripsi privat per akun.',
    purpose:
      'Membantu mengevaluasi niat, rasa syukur, dan perbaikan akhlak harian dalam ruang aman yang hanya bisa Anda baca.',
    steps: [
      'Tulis judul dan isi refleksi atau evaluasi harian Anda.',
      'Pilih suasana hati (mood) dan beri rating diri 1–5 bintang.',
      'Klik "Simpan Jurnal" — isi tulisan dienkripsi otomatis sebelum disimpan.',
    ],
    note: 'Seluruh isi jurnal diamankan dengan enkripsi AES-256-GCM sehingga privasi Anda tetap terjaga.',
  },
  moderation: {
    tagline: 'Belajar moderasi beragama (wasathiyah) lewat kuis interaktif berpoin dan badge.',
    purpose:
      'Menguatkan wawasan toleransi, adab berbeda pendapat, dan sikap adil dalam kehidupan bermasyarakat.',
    steps: [
      'Pilih salah satu topik kuis dan klik "Mulai Kuis".',
      'Jawab seluruh pertanyaan sesuai prinsip moderasi & etika Islami.',
      'Kirim jawaban untuk memperoleh skor, poin literasi, serta badge digital.',
    ],
    note: 'Seluruh skor dan badge dihitung dan diterbitkan langsung oleh server.',
  },
  green: {
    tagline: 'Ubah kebiasaan ramah lingkungan menjadi Eco Points sebagai bentuk amanah khalifah di bumi.',
    purpose:
      'Mendorong penghematan air wudu, pengurangan sampah plastik, hemat listrik, dan penghijauan lingkungan.',
    steps: [
      'Pilih kategori aksi hijau (hemat air, listrik, sampah, tanam pohon, atau bersih lingkungan).',
      'Isi judul aksi, jumlah/satuan, dan catatan bukti singkat kegiatan Anda.',
      'Klik simpan untuk menambah Eco Points dan membuka badge lingkungan.',
    ],
    note: 'Terinspirasi nilai ekoteologi Islam untuk mencegah kerusakan (fasad) di muka bumi.',
  },
  finance: {
    tagline: 'Edukasi akad keuangan syariah bebas riba & simulasi target tabungan halal.',
    purpose:
      'Membantu merencanakan tujuan besar (Umrah, pendidikan, dana darurat) dengan disiplin menabung tanpa bunga riba.',
    steps: [
      'Isi nama tujuan, target dana, dana terkumpul saat ini, dan lama waktu (bulan).',
      'Klik "Hitung Simulasi" untuk mengetahui saran tabungan per bulan.',
      'Klik "Simpan Target" agar target muncul juga di Riwayat Profil Anda.',
    ],
    note: 'Pelajari ringkasan akad (Mudharabah, Musyarakah, Murabahah, Qardh) di bawah form simulasi.',
    profileSub: 'finance',
  },
  volunteer: {
    tagline: 'Daftar sebagai relawan kegiatan sosial & kemanusiaan terverifikasi.',
    purpose:
      'Menghubungkan semangat kebaikan Anda langsung dengan aksi lapangan dan menerbitkan nomor seri partisipasi.',
    steps: [
      'Tinjau jadwal, lokasi, dan sisa kuota setiap kegiatan relawan.',
      'Klik "Daftar Relawan" pada kegiatan yang sesuai waktu Anda.',
      'Simpan nomor seri sertifikat partisipasi yang muncul setelah terdaftar.',
    ],
    note: 'Koordinasi teknis di lapangan dilakukan melalui penanggung jawab kegiatan masing-masing.',
  },
  family: {
    tagline: 'Panduan keluarga sakinah dan pengingat ibadah bersama seluruh anggota keluarga.',
    purpose:
      'Membantu membangun kebiasaan baik seperti mengaji Maghrib, kajian akhir pekan, dan diskusi hangat di rumah.',
    steps: [
      'Buat agenda pengingat baru dengan judul, anggota keluarga, dan jadwal.',
      'Pantau daftar pengingat aktif keluarga Anda secara bersama.',
      'Baca panduan tematik keluarga sakinah sebagai referensi harian.',
    ],
    note: 'Semua agenda tersimpan privat per akun keluarga yang sedang masuk.',
  },
};
