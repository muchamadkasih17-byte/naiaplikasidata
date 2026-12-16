export type FaqCategory = 'Admin' | 'Konselor' | 'Foto' | 'Data' | 'Panduan Dasar';

export interface FaqItem {
  id: number;
  topic: string;
  category: FaqCategory;
  question: string;
  answerSteps: string[];
}

export const FAQ_CATEGORIES: Array<'Semua' | FaqCategory> = [
  'Semua',
  'Admin',
  'Konselor',
  'Foto',
  'Data',
  'Panduan Dasar',
];

export const FAQ_ITEMS: FaqItem[] = [
  // 1. Login & Akun (1-9)
  {
    id: 1,
    topic: 'Login & Akun',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara masuk (login) ke aplikasi NAI untuk pertama kali?',
    answerSteps: [
      'Buka link aplikasi NAI di browser HP atau laptop.',
      'Ketik Nama Pengguna / Username sesuai data akun yang diberikan Admin.',
      'Ketik Kata Sandi (Password) dengan benar, perhatikan huruf besar dan kecil.',
      'Tekan tombol hijau Masuk ke Aplikasi.',
    ],
  },
  {
    id: 2,
    topic: 'Login & Akun',
    category: 'Panduan Dasar',
    question: 'Apa yang harus dilakukan jika lupa kata sandi login?',
    answerSteps: [
      'Jangan menebak kata sandi berkali-kali agar tidak bingung.',
      'Hubungi Admin NAI melalui WhatsApp atau menu Pusat Bantuan.',
      'Minta Admin mengecek atau mengatur ulang kata sandi di menu Pengaturan Staf.',
      'Setelah diberi kata sandi baru, coba login kembali.',
    ],
  },
  {
    id: 3,
    topic: 'Login & Akun',
    category: 'Admin',
    question: 'Bagaimana cara Admin menambahkan akun Konselor atau Asisten baru?',
    answerSteps: [
      'Masuk sebagai Admin lalu buka menu Pengaturan di sidebar kiri.',
      'Cari bagian Daftar Akun Staf / Konselor.',
      'Tekan tombol Tambah Staf, isi Nama, Jabatan (Konselor / Asisten Konselor), Username, dan Kata Sandi.',
      'Tekan Simpan agar akun langsung aktif dan tersinkron ke Spreadsheet Data Staf.',
    ],
  },
  {
    id: 4,
    topic: 'Login & Akun',
    category: 'Konselor',
    question: 'Apa perbedaan akun Konselor dan Asisten Konselor?',
    answerSteps: [
      'Akun Konselor memegang klien utama dan memiliki tombol Pulangkan Klien.',
      'Akun Asisten Konselor membantu mendampingi serta dapat mengedit data klien yang ditugaskan.',
      'Di halaman Klien, kartu dan baris Konselor dan Asisten Konselor diberi warna berbeda agar mudah dibedakan.',
    ],
  },
  {
    id: 5,
    topic: 'Login & Akun',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara keluar (logout) dari aplikasi setelah selesai bekerja?',
    answerSteps: [
      'Lihat bagian pojok kanan atas layar di samping foto profil, atau bagian bawah sidebar.',
      'Tekan tombol Keluar / Logout.',
      'Tunggu hingga layar kembali ke halaman masuk sebelum menutup HP atau laptop.',
    ],
  },
  {
    id: 6,
    topic: 'Login & Akun',
    category: 'Panduan Dasar',
    question: 'Kenapa saat login muncul pesan Username atau Password salah?',
    answerSteps: [
      'Periksa apakah huruf pertama terketik huruf besar otomatis oleh keyboard HP.',
      'Pastikan tidak ada spasi kosong di belakang username atau kata sandi.',
      'Jika masih gagal, minta Admin mengecek ejaan akun di Pengaturan.',
    ],
  },
  {
    id: 7,
    topic: 'Login & Akun',
    category: 'Panduan Dasar',
    question: 'Bisakah saya mengganti foto profil akun saya sendiri?',
    answerSteps: [
      'Masuk ke menu Pengaturan atau tekan foto profil di kanan atas (jika tersedia).',
      'Atau hubungi Admin untuk mengunggah foto profil di data staf.',
      'Setelah diperbarui, muat ulang halaman agar foto profil tampil di header.',
    ],
  },
  {
    id: 8,
    topic: 'Login & Akun',
    category: 'Admin',
    question: 'Apakah satu akun Admin bisa dipakai di HP dan Laptop sekaligus?',
    answerSteps: [
      'Ya, Anda bisa login memakai akun yang sama di HP maupun di laptop.',
      'Data klien disimpan terpusat di Google Spreadsheet sehingga tetap sama di kedua perangkat.',
      'Selalu tekan Refresh / Muat Ulang jika baru saja mengubah data dari perangkat lain.',
    ],
  },
  {
    id: 9,
    topic: 'Login & Akun',
    category: 'Konselor',
    question: 'Kenapa saya tidak melihat menu Upload Data Dari Luar dan Pengaturan Staf?',
    answerSteps: [
      'Menu Upload Data Dari Luar dan pengelolaan akun staf memang khusus untuk peran Admin.',
      'Akun Konselor dan Asisten Konselor difokuskan untuk menangani data klien, notifikasi, dan laporan.',
      'Jika perlu impor data massal, serahkan file ke Admin untuk diunggah.',
    ],
  },

  // 2. Dashboard (10-18)
  {
    id: 10,
    topic: 'Dashboard',
    category: 'Panduan Dasar',
    question: 'Apa fungsi 4 kartu angka di bagian paling atas Dashboard?',
    answerSteps: [
      'Total Klien menunjukkan seluruh jumlah klien yang tercatat di sistem.',
      'Klien Aktif menunjukkan klien yang sedang menjalani program perawatan saat ini.',
      'Pulang Cepat (warna merah) menandai klien yang pulang sebelum 23 hari perawatan.',
      'Klien Baru (warna ungu) menunjukkan klien yang baru masuk dan belum selesai diobservasi.',
    ],
  },
  {
    id: 11,
    topic: 'Dashboard',
    category: 'Panduan Dasar',
    question: 'Kenapa di halaman Dashboard sekarang tidak ada daftar nama klien?',
    answerSteps: [
      'Dashboard dirancang khusus untuk ringkasan angka dan Diagram Kedatangan Klien agar rapi dan cepat dibaca.',
      'Untuk melihat, mencari, atau mengedit daftar klien lengkap, buka menu Klien di sidebar kiri atau menu bawah HP.',
    ],
  },
  {
    id: 12,
    topic: 'Dashboard',
    category: 'Admin',
    question: 'Bagaimana cara membaca Diagram Kedatangan Klien di Dashboard?',
    answerSteps: [
      'Grafik batang memperlihatkan jumlah klien masuk per bulan atau periode tertentu.',
      'Arahkan kursor (di laptop) atau ketuk batang grafik (di HP) untuk melihat angka pastinya.',
      'Ringkasan di sebelahnya juga menampilkan asal kedatangan terbanyak dan rincian status TAT.',
    ],
  },
  {
    id: 13,
    topic: 'Dashboard',
    category: 'Admin',
    question: 'Di mana letak tombol + Tambah Klien, Upload Data Dari Luar, dan Export?',
    answerSteps: [
      'Buka halaman Dashboard atau halaman Klien.',
      'Tombol hijau + Tambah Klien ada di bagian atas halaman.',
      'Khusus Admin, tombol Upload Data Dari Luar dan Export berada tepat di sebelah tombol + Tambah Klien.',
    ],
  },
  {
    id: 14,
    topic: 'Dashboard',
    category: 'Panduan Dasar',
    question: 'Kenapa angka di kartu Dashboard belum berubah setelah saya tambah klien?',
    answerSteps: [
      'Tunggu 2 sampai 3 detik sampai proses penyimpanan ke Google Sheet selesai.',
      'Jika belum berubah, tekan tombol Muat Ulang / Sinkron Data di bagian atas atau refresh browser.',
    ],
  },
  {
    id: 15,
    topic: 'Dashboard',
    category: 'Konselor',
    question: 'Apakah Konselor melihat angka Dashboard untuk semua klien atau kliennya saja?',
    answerSteps: [
      'Ringkasan utama membantu memantau kondisi yayasan secara umum maupun klien yang ditangani.',
      'Untuk memisahkan daftar klien milik sendiri dengan seluruh klien, gunakan tombol Milik Akun Saya atau Keseluruhan di menu Klien.',
    ],
  },
  {
    id: 16,
    topic: 'Dashboard',
    category: 'Panduan Dasar',
    question: 'Apa arti warna merah pada kartu Pulang Cepat di Dashboard?',
    answerSteps: [
      'Warna merah adalah tanda peringatan cepat bagi Admin dan tim.',
      'Artinya ada klien yang pulang dengan masa perawatan kurang dari 23 hari.',
      'Ketuk menu Notifikasi atau Laporan untuk melihat detail klien yang pulang cepat.',
    ],
  },
  {
    id: 17,
    topic: 'Dashboard',
    category: 'Admin',
    question: 'Bagaimana cara menyegarkan grafik Dashboard jika data Spreadsheet baru diedit manual?',
    answerSteps: [
      'Tekan tombol Sinkronkan / Refresh di pojok kanan atas Dashboard atau di menu Klien.',
      'Tunggu hingga ikon berputar berhenti.',
      'Semua kartu angka dan diagram akan otomatis menghitung ulang dari Spreadsheet terbaru.',
    ],
  },
  {
    id: 18,
    topic: 'Dashboard',
    category: 'Panduan Dasar',
    question: 'Mengapa tampilan Dashboard di HP dan Laptop terlihat berbeda susunannya?',
    answerSteps: [
      'Di HP (layar tegak), kartu dan grafik disusun ke bawah agar tidak perlu geser kiri-kanan.',
      'Di Laptop (layar lebar 16:9), kartu dijejer menyamping dan menu pindah ke sidebar hijau di kiri.',
      'Semua data dan fungsinya tetap sama di kedua ukuran layar.',
    ],
  },

  // 3. Tambah Klien Admin (19-28)
  {
    id: 19,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Bagaimana cara Admin menambahkan klien baru di aplikasi NAI?',
    answerSteps: [
      'Tekan tombol hijau + Tambah Klien di Dashboard atau menu Klien.',
      'Pastikan judul form bertuliskan Mode Admin dengan badge 5 Fitur - Bebas Edit Semua.',
      'Isi Bagian 1 Registrasi terlebih dahulu, lalu tekan tombol hijau Simpan Registrasi & Kirim Notifikasi atau lanjutkan sampai Bagian 5.',
    ],
  },
  {
    id: 20,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Apa fungsi tombol hijau Simpan Registrasi & Kirim Notifikasi di bawah bagian Registrasi?',
    answerSteps: [
      'Tombol ini menyimpan data awal kedatangan klien dan langsung mengirim pemberitahuan ke Konselor yang dipilih.',
      'Konselor akan menerima pop-up ungu Klien Baru Untuk Kamu dan tanda di ikon Lonceng saat login.',
      'Admin tidak wajib mengisi semua 5 bagian langsung jika hanya ingin mendaftarkan kedatangan awal.',
    ],
  },
  {
    id: 21,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Apakah kolom Bulan otomatis terisi saat Admin memilih Tanggal Kedatangan?',
    answerSteps: [
      'Ya, begitu Admin memilih Tanggal Kedatangan, nama Bulan (misalnya Desember) akan terisi otomatis.',
      'Hal ini memastikan laporan bulanan selalu akurat tanpa salah ketik nama bulan.',
    ],
  },
  {
    id: 22,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Bagaimana format penulisan Nomor Rekam Medis (No. RM) yang benar?',
    answerSteps: [
      'Gunakan format standar yayasan, contoh: NAI/L/1226/21.',
      'Pastikan tidak ada nomor ganda yang sama persis dengan klien lain.',
      'Jika belum tahu nomor pastinya saat registrasi cepat, Admin bisa melengkapinya nanti lewat menu Edit.',
    ],
  },
  {
    id: 23,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Apakah Admin harus menekan tombol Next per langkah seperti Konselor?',
    answerSteps: [
      'Tidak. Mode Admin tampil dalam 1 halaman panjang yang bisa langsung digulir (scroll) ke bawah.',
      'Di Laptop, formulir otomatis tersusun 2 kolom agar lebih ringkas.',
      'Admin bebas melompat dan mengedit bagian Registrasi, Konselor, Identitas, Alamat, maupun Riwayat & Foto kapan saja.',
    ],
  },
  {
    id: 24,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Apa bedanya tombol Simpan Draf dan Simpan Semua di Mode Admin HP?',
    answerSteps: [
      'Simpan Draf berguna untuk menyimpan isian sementara ketika data identitas klien belum lengkap.',
      'Simpan Semua menyimpan seluruh data 5 bagian dan langsung menyinkronkan ke Google Spreadsheet.',
    ],
  },
  {
    id: 25,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Bagaimana cara Admin memilih Konselor dan Asisten Konselor sekaligus?',
    answerSteps: [
      'Pada Bagian 1 atau Bagian 2 Konselor, pilih nama Konselor utama pada dropdown Konselor.',
      'Lalu pilih nama pendamping pada kolom Nama Asisten Konselor.',
      'Keduanya nanti akan melihat klien tersebut di daftar Milik Akun Saya.',
    ],
  },
  {
    id: 26,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Bisakah Admin mengubah data klien yang sudah diisi oleh Konselor?',
    answerSteps: [
      'Bisa. Admin memiliki hak penuh untuk mengedit semua 5 bagian data klien.',
      'Buka menu Klien, klik nama atau tombol Edit pada klien tersebut, ubah kolom yang diperlukan, lalu tekan Simpan Semua.',
    ],
  },
  {
    id: 27,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Kenapa kolom Umur bisa terisi sendiri setelah Tanggal Lahir diisi?',
    answerSteps: [
      'Aplikasi menghitung umur otomatis berdasarkan Tanggal Lahir terhadap tanggal hari ini.',
      'Jika Tanggal Lahir belum diketahui, Admin tetap bisa mengetik angka umur secara manual.',
    ],
  },
  {
    id: 28,
    topic: 'Tambah Klien Admin',
    category: 'Admin',
    question: 'Apa isi kolom Penjelasan Dari Grup pada bagian Registrasi?',
    answerSteps: [
      'Kolom ini dipakai untuk mencatat ringkasan informasi awal yang dibagikan di grup koordinasi penjemputan atau penerimaan.',
      'Tulis singkat kondisi awal klien agar Konselor yang ditunjuk langsung paham situasinya.',
    ],
  },

  // 4. Tambah Klien Konselor (29-38)
  {
    id: 29,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Kenapa di Mode Konselor hanya ada 4 langkah dan tidak ada bagian Registrasi?',
    answerSteps: [
      'Bagian 1 Registrasi (No. RM, Sumber Biaya, Asal Kedatangan) khusus diisi oleh Admin.',
      'Mode Konselor langsung dimulai dari 4 langkah tugas konselor: 1. Konselor, 2. Identitas, 3. Alamat, dan 4. Riwayat & Foto.',
    ],
  },
  {
    id: 30,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Apa isi kotak abu-abu mini di atas formulir Mode Konselor?',
    answerSteps: [
      'Kotak abu-abu itu hanya menampilkan 2 baris ringkas: Nama Sementara klien dan Tanggal Kedatangan.',
      'Data sensitif seperti Sumber Biaya, No. RM, atau foto sengaja tidak ditampilkan di header mini tersebut.',
    ],
  },
  {
    id: 31,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Bagaimana cara Konselor berpindah dari Langkah 1 ke Langkah 4?',
    answerSteps: [
      'Isi kolom pada langkah yang sedang aktif (misalnya Step 1 Konselor).',
      'Tekan tombol hijau Selanjutnya di bagian bawah formulir untuk maju ke langkah berikutnya.',
      'Jika ingin kembali memperbaiki isian sebelumnya, tekan tombol Sebelumnya.',
    ],
  },
  {
    id: 32,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Apa fungsi kotak Tips di sebelah kanan saat Konselor mengisi di Laptop?',
    answerSteps: [
      'Kotak Tips memberi panduan singkat kolom apa saja yang penting dipastikan di langkah tersebut.',
      'Di layar HP yang sempit, fokus diarahkan ke 1 kolom pengisian agar tulisan tetap besar dan mudah dibaca.',
    ],
  },
  {
    id: 33,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Apakah Asisten Konselor bisa ikut melengkapi formulir 4 langkah milik Konselor?',
    answerSteps: [
      'Ya, Asisten Konselor yang tercantum di data klien dapat membuka dan mengedit langkah 1 sampai 4.',
      'Setelah selesai mengedit, tekan Simpan agar perubahan tersimpan untuk tim.',
    ],
  },
  {
    id: 34,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Bagaimana cara mengisi Nama Konselor, PJ Penjemputan 1 & 2, dan Koneksi PJ?',
    answerSteps: [
      'Buka Step 1 Konselor pada formulir Mode Konselor.',
      'Pilih atau cek Nama Konselor dan Nama Asisten.',
      'Isi nama petugas PJ Penjemputan 1, PJ Penjemputan 2, dan keterangan Koneksi PJ di kolom yang tersedia.',
    ],
  },
  {
    id: 35,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Kenapa kolom Lama Perawatan otomatis muncul angkanya?',
    answerSteps: [
      'Lama Perawatan dihitung otomatis dari selisih Tanggal Kedatangan hingga Tanggal Kepulangan atau tanggal hari ini.',
      'Angka ini juga dipakai untuk mendeteksi batas program minimal 23 hari.',
    ],
  },
  {
    id: 36,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Bagaimana cara mengisi Jenis Zat di Step 4 Riwayat & Foto?',
    answerSteps: [
      'Masuk ke Step 4 Riwayat & Foto.',
      'Centang kotak (checkbox) satu atau lebih jenis zat sesuai hasil asesmen klien.',
      'Jika ada zat lain yang tidak ada di daftar, tulis di kolom keterangan riwayat.',
    ],
  },
  {
    id: 37,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Apakah Konselor wajib langsung mengisi semua 4 langkah sekaligus?',
    answerSteps: [
      'Tidak harus sekaligus jika data KTP atau KK keluarga belum tiba.',
      'Anda bisa melangkah ke Step 4 lalu menekan Simpan, kemudian mengedit lagi saat berkas keluarga sudah lengkap.',
    ],
  },
  {
    id: 38,
    topic: 'Tambah Klien Konselor',
    category: 'Konselor',
    question: 'Kenapa formulir klien tidak bisa diedit lagi setelah klien dipulangkan?',
    answerSteps: [
      'Setelah klien resmi dipulangkan, status berubah menjadi Selesai / Pulang dan formulir terkunci agar arsip aman.',
      'Jika terjadi salah klik pulangkan, hubungi Admin atau gunakan fitur batal pulang/pulihkan sesuai izin Admin.',
    ],
  },

  // 5. Foto (39-50)
  {
    id: 39,
    topic: 'Foto',
    category: 'Foto',
    question: 'Di mana saja foto klien, foto KTP, dan foto KK boleh diunggah dan dilihat?',
    answerSteps: [
      'Semua foto (Foto Klien, Foto KTP, Foto KK) HANYA ada di Bagian 5 (Mode Admin) atau Step 4 Riwayat & Foto (Mode Konselor).',
      'Foto sengaja tidak ditampilkan di Dashboard, tabel daftar klien, kartu HP, maupun halaman Detail Klien demi privasi.',
    ],
  },
  {
    id: 40,
    topic: 'Foto',
    category: 'Foto',
    question: 'Kenapa ada 3 kotak upload foto terpisah: Foto Klien, Foto KTP, dan Foto KK?',
    answerSteps: [
      'Ketiga berkas menggunakan 3 penyimpanan terpisah agar tidak pernah tertukar.',
      'Mengunggah Foto KTP tidak akan menimpa Foto Klien.',
      'Mengunggah Foto KK tidak akan mengubah Foto KTP maupun Foto Klien.',
    ],
  },
  {
    id: 41,
    topic: 'Foto',
    category: 'Foto',
    question: 'Bagaimana cara mengunggah Foto Klien dari HP?',
    answerSteps: [
      'Buka Bagian 5 / Step 4 Riwayat & Foto pada formulir klien.',
      'Cari kotak bertuliskan 1. Foto Klien lalu tekan tombol Pilih Foto / Upload.',
      'Pilih gambar dari Galeri HP atau langsung ambil dengan Kamera.',
      'Tunggu sampai gambar kecil (preview) dan File ID Drive muncul di dalam kotak tersebut.',
    ],
  },
  {
    id: 42,
    topic: 'Foto',
    category: 'Foto',
    question: 'Bagaimana cara mengganti Foto KTP yang salah upload?',
    answerSteps: [
      'Buka kotak 2. Foto KTP pada halaman Riwayat & Foto.',
      'Tekan tombol ungu Ganti di dalam kotak Foto KTP.',
      'Aplikasi otomatis menghapus file KTP lama dari Google Drive terlebih dahulu dan menampilkan pesan Foto lama sudah dihapus dari Drive.',
      'Setelah jendela pilih file terbuka, pilih Foto KTP yang benar.',
    ],
  },
  {
    id: 43,
    topic: 'Foto',
    category: 'Foto',
    question: 'Apa yang terjadi saat saya menekan tombol merah Hapus pada kotak Foto KK?',
    answerSteps: [
      'File Foto KK lama langsung dihapus dari Google Drive menggunakan File ID Drive yang tersimpan.',
      'Kotak Foto KK kembali kosong dan muncul keterangan Foto lama sudah dihapus dari Drive.',
      'Foto Klien dan Foto KTP tidak ikut terhapus karena terpisah.',
    ],
  },
  {
    id: 44,
    topic: 'Foto',
    category: 'Foto',
    question: 'Apa fungsi tulisan File ID Drive di bawah kotak masing-masing foto?',
    answerSteps: [
      'File ID Drive adalah kode unik file foto tersebut di Google Drive yayasan.',
      'Kode ini dipakai aplikasi untuk menghapus foto lama secara bersih di Drive saat Anda klik Ganti atau Hapus agar Drive tidak penuh sampah.',
    ],
  },
  {
    id: 45,
    topic: 'Foto',
    category: 'Foto',
    question: 'Kenapa saat mengunggah foto dari kamera HP ukurannya tidak gagal meski besar?',
    answerSteps: [
      'Aplikasi otomatis mengecilkan (mengompres) ukuran file foto sebelum dikirim ke Google Drive.',
      'Dengan begitu upload menjadi jauh lebih cepat, hemat kuota, dan tidak mudah gagal.',
    ],
  },
  {
    id: 46,
    topic: 'Foto',
    category: 'Foto',
    question: 'Format file gambar apa saja yang bisa diunggah ke kotak Foto Klien, KTP, dan KK?',
    answerSteps: [
      'Anda dapat mengunggah file foto JPG, JPEG, PNG, atau WEBP langsung dari kamera maupun galeri.',
      'Hindari mengunggah file dokumen PDF ke kotak foto karena kotak tersebut khusus gambar.',
    ],
  },
  {
    id: 47,
    topic: 'Foto',
    category: 'Foto',
    question: 'Mengapa setelah tekan Ganti, muncul pesan gagal hapus dari Drive?',
    answerSteps: [
      'Periksa koneksi internet Anda apakah sedang stabil.',
      'Pastikan script Code.gs di Google Apps Script sudah diperbarui dengan versi terbaru dan di-deploy ulang.',
      'Jika file sebelumnya sudah terhapus manual di Google Drive, Anda tetap dapat mengunggah foto baru.',
    ],
  },
  {
    id: 48,
    topic: 'Foto',
    category: 'Foto',
    question: 'Apakah saya masih harus klik Simpan Semua setelah mengganti atau menghapus foto?',
    answerSteps: [
      'Ya, selalu tekan tombol hijau Simpan Semua (atau Simpan) di bawah formulir setelah mengganti atau menghapus foto.',
      'Tujuannya agar link foto terbaru dan File ID terbaru ikut tercatat ke baris klien di Google Spreadsheet.',
    ],
  },
  {
    id: 49,
    topic: 'Foto',
    category: 'Foto',
    question: 'Bagaimana cara melihat gambar Foto KTP dalam ukuran lebih besar agar tulisannya terbaca?',
    answerSteps: [
      'Masuk ke bagian Riwayat & Foto pada Edit Klien.',
      'Ketuk link Buka Link Drive / preview di kotak Foto KTP untuk membuka foto ukuran penuh.',
    ],
  },
  {
    id: 50,
    topic: 'Foto',
    category: 'Foto',
    question: 'Bagaimana jika saat upload Foto Klien tiba-tiba muncul pesan Drive belum tersambung?',
    answerSteps: [
      'Minta Admin membuka menu Pengaturan dan mengecek URL Web App Google Apps Script serta Folder ID Google Drive.',
      'Jika belum terhubung, simpan ulang URL Web App yang aktif lalu coba unggah kembali.',
    ],
  },

  // 6. Upload Data Dari Luar & Export (51-59)
  {
    id: 51,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'Siapa saja yang boleh memakai fitur Upload Data Dari Luar / Tarik Data?',
    answerSteps: [
      'Fitur ini khusus untuk akun Admin saja.',
      'Akun Konselor dan Asisten Konselor tidak memiliki tombol atau akses ke halaman Upload Data Dari Luar.',
    ],
  },
  {
    id: 52,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'File jenis apa yang bisa dimasukkan lewat Upload Data Dari Luar?',
    answerSteps: [
      'Anda dapat memilih file Excel (.xlsx, .xls) maupun file CSV (.csv) dari komputer atau HP.',
      'Admin juga bisa menarik data dari spreadsheet luar sesuai template kolom NAI.',
    ],
  },
  {
    id: 53,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'Apa fungsi 5 kotak centang (Data Diri, Identitas, Alamat, Riwayat, Konselor) saat upload file?',
    answerSteps: [
      'Centang kelompok data mana saja yang ingin dimasukkan dari file Excel/CSV ke database NAI.',
      'Jika misalnya file Excel hanya berisi Alamat dan Identitas, Anda cukup mencentang Identitas dan Alamat saja.',
    ],
  },
  {
    id: 54,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'Apakah data langsung masuk sebelum saya mengecek hasilnya?',
    answerSteps: [
      'Tidak. Setelah file dipilih, aplikasi menampilkan Preview Tabel hasil tarik data terlebih dahulu.',
      'Periksa nama dan kolomnya di tabel preview.',
      'Jika sudah benar tekan tombol hijau Simpan, jika keliru tekan Batal.',
    ],
  },
  {
    id: 55,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Data',
    question: 'Bagaimana cara mengunduh (Export) data klien ke Excel atau CSV?',
    answerSteps: [
      'Buka Dashboard atau halaman Klien atau Laporan.',
      'Tekan tombol Export / Unduh di bagian atas.',
      'Pilih format file yang diinginkan (Excel/CSV atau PDF sesuai halaman) dan file akan otomatis terunduh ke perangkat Anda.',
    ],
  },
  {
    id: 56,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'Kenapa beberapa kolom terlihat kosong di Preview Tabel saat tarik data CSV?',
    answerSteps: [
      'Periksa judul kolom di baris pertama file Excel/CSV Anda.',
      'Pastikan judul kolom sesuai atau mirip dengan nama kolom NAI (seperti Nama Sementara, No. RM, NIK, Tanggal Kedatangan).',
      'Simpan file Excel sebagai .xlsx atau .csv UTF-8 agar pemisah kolom terbaca rapi.',
    ],
  },
  {
    id: 57,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Data',
    question: 'Apakah Export di halaman Laporan hanya mengunduh data yang sedang difilter?',
    answerSteps: [
      'Ya, jika Anda memasang filter di halaman Laporan (misalnya Tahun 2026 atau Konselor tertentu), hasil Export mengikuti data yang tampil pada filter tersebut.',
      'Tekan Reset Filter terlebih dahulu jika ingin mengekspor seluruh klien.',
    ],
  },
  {
    id: 58,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'Apakah foto ikut terimpor saat Upload Data Dari Luar?',
    answerSteps: [
      'File Excel atau CSV hanya membawa data teks, angka, dan link teks jika ada.',
      'File foto fisik (Foto Klien, KTP, KK) tetap diunggah satu per satu di Bagian 5 Riwayat & Foto agar tersimpan resmi di Google Drive.',
    ],
  },
  {
    id: 59,
    topic: 'Upload Data Dari Luar & Export',
    category: 'Admin',
    question: 'Apa yang harus dilakukan jika Admin salah simpan hasil Upload Data Dari Luar?',
    answerSteps: [
      'Buka menu Klien dan cari data yang baru masuk.',
      'Admin dapat mencentang beberapa data yang salah lalu memakai tombol Hapus Terpilih.',
    ],
  },

  // 7. Pulangkan Klien (60-68)
  {
    id: 60,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Siapa yang bisa melihat dan menekan tombol merah Pulangkan Klien?',
    answerSteps: [
      'Hanya Konselor yang memegang klien tersebut yang dapat melihat tombol merah besar Pulangkan Klien di paling bawah halaman Detail Klien.',
      'Konselor lain yang tidak menangani klien tersebut tidak akan melihat tombol Pulangkan Klien.',
    ],
  },
  {
    id: 61,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Bagaimana langkah memulangkan klien dari halaman Detail Klien?',
    answerSteps: [
      'Buka menu Klien, lalu buka Detail Klien milik Anda.',
      'Gulir sampai bagian paling bawah, tekan tombol merah besar Pulangkan Klien.',
      'Pada jendela pop-up yang muncul, cek Tanggal Kepulangan dan jumlah Hari Perawatan.',
      'Pilih Alasan Pulang (Selesai Program / Minta Pulang / Melanggar / Lainnya), tulis Catatan jika ada, lalu tekan Ya, Pulangkan.',
    ],
  },
  {
    id: 62,
    topic: 'Pulangkan Klien',
    category: 'Admin',
    question: 'Kenapa muncul Pop-up Merah PERHATIAN untuk Admin saat ada klien dipulangkan?',
    answerSteps: [
      'Pop-up Merah muncul khusus untuk Admin apabila ada klien yang dipulangkan dengan masa perawatan kurang dari 23 hari (Pulang Cepat).',
      'Hal ini menjadi pengingat penting agar Admin segera menindaklanjuti atau mengecek alasan kepulangan.',
    ],
  },
  {
    id: 63,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Apakah muncul pop-up merah ke Admin jika klien pulang setelah 23 hari atau lebih?',
    answerSteps: [
      'Tidak. Jika lama perawatan klien sudah 23 hari atau lebih, proses kepulangan tercatat normal dan tenang tanpa pop-up merah darurat.',
      'Data tetap tercatat rapi di Laporan dan Spreadsheet.',
    ],
  },
  {
    id: 64,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Bagaimana jika Konselor tidak sengaja tertekan tombol Ya, Pulangkan?',
    answerSteps: [
      'Jangan panik. Aplikasi menyediakan tombol Batalkan Pulang / Kembalikan ke Daftar Aktif bagi Admin maupun petugas berwenang.',
      'Hubungi Admin atau buka kembali detail data klien tersebut untuk memulihkannya ke status Aktif.',
    ],
  },
  {
    id: 65,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Apakah Tanggal Kepulangan di pop-up Pulangkan Klien terisi otomatis?',
    answerSteps: [
      'Ya, Tanggal Kepulangan otomatis memakai tanggal hari ini dan jumlah Hari Perawatan langsung dihitung dari Tanggal Kedatangan.',
      'Pastikan tanggal di HP atau laptop Anda sudah benar.',
    ],
  },
  {
    id: 66,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Apa saja pilihan Alasan Pulang yang tersedia saat memulangkan klien?',
    answerSteps: [
      'Tersedia 4 pilihan utama di dropdown: Selesai Program, Minta Pulang, Melanggar, dan Lainnya.',
      'Tambahkan penjelasan singkat di kolom Catatan supaya tim mudah membaca riwayatnya di kemudian hari.',
    ],
  },
  {
    id: 67,
    topic: 'Pulangkan Klien',
    category: 'Admin',
    question: 'Di mana Admin bisa melihat seluruh daftar klien yang berstatus Pulang Cepat (< 23 hari)?',
    answerSteps: [
      'Lihat kartu Pulang Cepat berwarna merah di Dashboard atau buka menu Notifikasi.',
      'Atau buka menu Laporan dan filter Status Perawatan menjadi Pulang Cepat.',
    ],
  },
  {
    id: 68,
    topic: 'Pulangkan Klien',
    category: 'Konselor',
    question: 'Apakah foto klien muncul di halaman Detail Klien tempat tombol Pulangkan Klien berada?',
    answerSteps: [
      'Tidak. Halaman Detail Klien hanya menampilkan ringkasan identitas perawatan seperti Nama Sementara, Tanggal Kedatangan, Konselor, dan Status.',
      'Foto tidak ditampilkan di Detail Klien.',
    ],
  },

  // 8. Notifikasi (69-76)
  {
    id: 69,
    topic: 'Notifikasi',
    category: 'Konselor',
    question: 'Apa arti Pop-up Ungu "Klien Baru Untuk Kamu" saat Konselor baru login?',
    answerSteps: [
      'Pop-up tersebut menandakan Admin baru saja mendaftarkan klien baru dan memilih Anda sebagai Konselornya.',
      'Tekan tombol Lihat Klien untuk langsung membuka data klien tersebut, atau tekan Nanti untuk melihatnya dari ikon Lonceng.',
    ],
  },
  {
    id: 70,
    topic: 'Notifikasi',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara membuka kembali daftar pemberitahuan lama?',
    answerSteps: [
      'Tekan ikon Lonceng di header kanan atas, atau buka menu Notifikasi di sidebar/menu bawah.',
      'Semua pemberitahuan klien baru, peringatan pulang cepat, dan laporan masalah tersimpan di sana.',
    ],
  },
  {
    id: 71,
    topic: 'Notifikasi',
    category: 'Admin',
    question: 'Bagaimana Admin tahu jika ada Konselor atau Staf yang mengirim Laporan Masalah?',
    answerSteps: [
      'Ikon Lonceng di header akan menampilkan angka jumlah notifikasi yang belum dibaca.',
      'Saat baru masuk, Admin juga melihat pop-up ungu bertuliskan Laporan Masalah Baru dari peran dan nama pengirim.',
      'Buka menu Notifikasi untuk membaca isi masalah, melihat screenshot, dan menuliskan balasan.',
    ],
  },
  {
    id: 72,
    topic: 'Notifikasi',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara menghilangkan angka merah/ungu di ikon Lonceng?',
    answerSteps: [
      'Buka menu Notifikasi atau ketuk pemberitahuan yang belum dibaca.',
      'Anda juga dapat menekan tombol Tandai Semua Sudah Dibaca di halaman Notifikasi.',
    ],
  },
  {
    id: 73,
    topic: 'Notifikasi',
    category: 'Konselor',
    question: 'Di mana Konselor melihat balasan dari Admin atas laporan masalah yang dikirim?',
    answerSteps: [
      'Buka menu Notifikasi untuk melihat balasan terbaru dari Admin.',
      'Anda juga bisa menekan tombol ungu Bantuan di kanan bawah lalu membuka tab Riwayat Laporan Saya.',
    ],
  },
  {
    id: 74,
    topic: 'Notifikasi',
    category: 'Admin',
    question: 'Bagaimana cara Admin membalas dan mengubah status Laporan Masalah Staf?',
    answerSteps: [
      'Buka menu Notifikasi lalu gulir ke bagian Laporan Masalah Staf / Konselor.',
      'Klik Lihat Screenshot jika staf melampirkan gambar.',
      'Ubah Status (Baru, Ditangani, atau Selesai), ketik pesan di kolom Balasan Admin, lalu tekan Kirim Balasan.',
    ],
  },
  {
    id: 75,
    topic: 'Notifikasi',
    category: 'Konselor',
    question: 'Apakah saya tetap dapat notifikasi jika Admin membagi klien saat saya sedang membuka aplikasi?',
    answerSteps: [
      'Ya, aplikasi mengecek pembaruan data secara berkala dan langsung memunculkan pemberitahuan di lonceng.',
      'Tekan Refresh jika ingin mengecek pembaruan seketika.',
    ],
  },
  {
    id: 76,
    topic: 'Notifikasi',
    category: 'Admin',
    question: 'Apa perbedaan notifikasi warna ungu dan warna merah?',
    answerSteps: [
      'Warna ungu digunakan untuk Klien Baru Untuk Kamu dan Laporan Masalah Baru.',
      'Warna merah digunakan khusus untuk peringatan penting seperti Pulang Cepat (< 23 hari).',
    ],
  },

  // 9. Laporan (77-86)
  {
    id: 77,
    topic: 'Laporan',
    category: 'Data',
    question: 'Filter pencarian apa saja yang tersedia di halaman Laporan?',
    answerSteps: [
      'Halaman Laporan mendukung pencarian sangat lengkap: No. RM, Nama Klien, Konselor, Tanggal Kedatangan, dan Tanggal Kepulangan.',
      'Juga tersedia filter Jenis TAT, Tahun, Bulan, Asal Kedatangan, Sumber Biaya, NIK, Nama Ayah/Ibu, serta Kategori Umur (Dewasa atau Anak).',
    ],
  },
  {
    id: 78,
    topic: 'Laporan',
    category: 'Konselor',
    question: 'Apakah Konselor dan Asisten Konselor bisa memakai filter lengkap di halaman Laporan?',
    answerSteps: [
      'Ya, semua filter pencarian lengkap di menu Laporan tersedia untuk Admin, Konselor, maupun Asisten Konselor.',
      'Gunakan tombol Reset Filter jika ingin menghapus seluruh filter dan menampilkan semua data lagi.',
    ],
  },
  {
    id: 79,
    topic: 'Laporan',
    category: 'Data',
    question: 'Bagaimana cara mencari laporan khusus klien usia Anak atau Dewasa?',
    answerSteps: [
      'Buka menu Laporan di sidebar atau menu bawah HP.',
      'Cari dropdown Kategori Umur lalu pilih Anak (< 18 Th) atau Dewasa (>= 18 Th).',
      'Grafik dan tabel ringkasan durasi di bawahnya langsung menyesuaikan pilihan tersebut.',
    ],
  },
  {
    id: 80,
    topic: 'Laporan',
    category: 'Data',
    question: 'Bagaimana cara melihat jumlah klien berdasarkan Sumber Biaya atau Asal Kedatangan?',
    answerSteps: [
      'Di menu Laporan, pilih Sumber Biaya (misalnya Mandiri, Kemensos, BPJS, dll.) atau Asal Kedatangan pada kotak filter.',
      'Jumlah data hasil saringan dan grafik kedatangan-kepulangan akan otomatis berubah sesuai filter.',
    ],
  },
  {
    id: 81,
    topic: 'Laporan',
    category: 'Data',
    question: 'Apa arti 23 hari dan Jumlah Hari Efektif pada tabel Ringkasan Durasi Pulang?',
    answerSteps: [
      'Batas 23 hari dipakai yayasan sebagai acuan durasi minimal perawatan program.',
      'Jumlah Hari Efektif menghitung hari sejak kedatangan sampai pulang (atau hari ini jika masih aktif).',
      'Jika kurang dari 23 hari saat pulang, statusnya ditandai Pulang Cepat.',
    ],
  },
  {
    id: 82,
    topic: 'Laporan',
    category: 'Data',
    question: 'Bagaimana cara mencari klien di Laporan memakai nama Ayah atau Ibu?',
    answerSteps: [
      'Buka bagian filter halaman Laporan.',
      'Ketik nama orang tua di kotak Nama Ayah / Ibu.',
      'Sistem otomatis menampilkan klien yang cocok beserta durasi perawatannya.',
    ],
  },
  {
    id: 83,
    topic: 'Laporan',
    category: 'Data',
    question: 'Bisakah grafik kedatangan dan kepulangan di Laporan diunduh menjadi laporan PDF?',
    answerSteps: [
      'Ya, gunakan tombol Export / Cetak PDF di halaman Laporan jika tersedia.',
      'Anda juga dapat mengunduh rekap Excel/CSV untuk diolah lebih lanjut.',
    ],
  },
  {
    id: 84,
    topic: 'Laporan',
    category: 'Data',
    question: 'Kenapa hasil pencarian di Laporan kosong (0 data)?',
    answerSteps: [
      'Kemungkinan ada dua filter yang aktif bersamaan dan saling bertabrakan (misalnya Bulan Januari tapi Tanggal Kedatangan bulan Maret).',
      'Tekan tombol Reset Filter untuk membersihkan semua kotak pencarian, lalu coba saring satu per satu.',
    ],
  },
  {
    id: 85,
    topic: 'Laporan',
    category: 'Admin',
    question: 'Apakah diagram di halaman Laporan sama dengan yang tersimpan di Spreadsheet Ringkasan Durasi Pulang?',
    answerSteps: [
      'Ya, logika perhitungan hari kedatangan, kepulangan, batas 23 hari, dan status Pulang Cepat diselaraskan dengan Code.gs di Google Spreadsheet.',
    ],
  },
  {
    id: 86,
    topic: 'Laporan',
    category: 'Konselor',
    question: 'Bagaimana cara mengecek seluruh klien yang ditangani oleh satu Konselor tertentu di tahun ini?',
    answerSteps: [
      'Buka menu Laporan.',
      'Pilih nama Konselor pada filter Konselor dan pilih Tahun berjalan pada filter Tahun.',
      'Semua daftar klien, grafik bulanan, dan status kepulangannya akan langsung tersaring.',
    ],
  },

  // 10. Cara Pakai HP Dasar (87-96)
  {
    id: 87,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Di HP tidak ada menu sidebar di sebelah kiri, di mana letak menunya?',
    answerSteps: [
      'Di layar HP portrait, menu utama dipindahkan ke bagian paling bawah layar (Dashboard, Klien, Notifikasi, Laporan).',
      'Tombol ini selalu menempel di bawah agar mudah ditekan dengan satu ibu jari.',
    ],
  },
  {
    id: 88,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara membuka menu Pengaturan saat menggunakan HP?',
    answerSteps: [
      'Jika Anda login sebagai Admin di HP, ketuk ikon profil atau tombol Pengaturan di bagian atas / menu cepat Dashboard.',
      'Anda tetap bisa mengelola data staf dan link Spreadsheet dari HP.',
    ],
  },
  {
    id: 89,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Tulisan di layar HP terasa terlalu kecil atau terlalu besar, bagaimana cara mengaturnya?',
    answerSteps: [
      'Aplikasi sudah memakai ukuran huruf besar dan tombol minimal 44px agar nyaman disentuh jari.',
      'Jika tetap kurang besar, buka Setelan HP -> Tampilan -> Ukuran Huruf untuk membesarkan teks sistem.',
    ],
  },
  {
    id: 90,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara kembali ke halaman sebelumnya di HP tanpa keluar aplikasi?',
    answerSteps: [
      'Gunakan tombol Tutup (X), Batal, atau Sebelumnya yang ada di dalam aplikasi.',
      'Hindari menekan tombol Back HP terlalu cepat saat sedang mengunggah foto agar upload tidak terputus.',
    ],
  },
  {
    id: 91,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara memasang ikon aplikasi NAI di layar depan HP seperti aplikasi biasa?',
    answerSteps: [
      'Buka aplikasi NAI di Chrome (Android) atau Safari (iPhone).',
      'Di Android: tekan titik tiga di kanan atas Chrome lalu pilih Tambahkan ke layar utama (Add to Home screen).',
      'Di iPhone: tekan ikon Kotak Panah Atas (Share) di bawah Safari lalu pilih Tambah ke Layar Utama.',
    ],
  },
  {
    id: 92,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Apakah tombol ungu Bantuan di kanan bawah menutupi tombol Simpan di HP?',
    answerSteps: [
      'Tidak. Halaman dan kotak formulir sudah diberi ruang ekstra di bagian bawah.',
      'Cukup gulir layar sedikit lagi ke bawah agar tombol Simpan atau Pulangkan terlihat sepenuhnya di atas menu bawah.',
    ],
  },
  {
    id: 93,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Kenapa keyboard HP menutupi kolom ketikan bagian bawah?',
    answerSteps: [
      'Ketuk bagian layar kosong di atas keyboard atau tekan tombol Selesai / panah turun di pojok keyboard HP.',
      'Lalu gulir halaman sedikit ke atas supaya kolom berikutnya terlihat.',
    ],
  },
  {
    id: 94,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara memilih tanggal lahir di HP dengan cepat tanpa menggeser bulan satu per satu?',
    answerSteps: [
      'Ketuk kolom Tanggal Lahir untuk membuka kalender HP.',
      'Ketuk angka Tahun di pojok kiri atas kalender tersebut untuk langsung memilih tahun lahir (misalnya 1995), lalu pilih bulan dan tanggal.',
    ],
  },
  {
    id: 95,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara membedakan kartu Konselor dan Asisten Konselor di daftar Klien HP?',
    answerSteps: [
      'Buka menu Klien di menu bawah HP.',
      'Gunakan tombol filter Milik Akun Saya atau Keseluruhan di bagian atas.',
      'Kartu di mana Anda menjadi Konselor utama dan kartu di mana Anda menjadi Asisten Konselor diberi label serta warna aksen berbeda (Hijau dan Ungu).',
    ],
  },
  {
    id: 96,
    topic: 'Cara Pakai HP Dasar',
    category: 'Panduan Dasar',
    question: 'Bolehkah memakai HP posisi miring (landscape) saat mengisi formulir?',
    answerSteps: [
      'Boleh saja, namun tampilan HP paling nyaman digunakan dalam posisi tegak (portrait) satu tangan.',
      'Jika ingin tampilan 2 kolom lebar, lebih nyaman membukanya lewat laptop.',
    ],
  },

  // 11. Internet & Kuota (97-104)
  {
    id: 97,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Apakah aplikasi NAI membutuhkan koneksi internet untuk bekerja?',
    answerSteps: [
      'Ya, koneksi internet diperlukan agar data klien dan foto tersimpan langsung ke Google Spreadsheet dan Google Drive.',
      'Saat tidak ada sinyal, daftar klien terakhir masih bisa dilihat sebentar, tetapi simpan/upload butuh internet.',
    ],
  },
  {
    id: 98,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Apakah memakai aplikasi NAI seharian akan menghabiskan banyak kuota internet?',
    answerSteps: [
      'Tidak. Data teks klien sangat ringan (hanya beberapa kilobyte per klien).',
      'Foto yang diunggah juga sudah dikompres otomatis terlebih dahulu sehingga sangat hemat kuota.',
    ],
  },
  {
    id: 99,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Apa yang terjadi jika sinyal mendadak putus tepat saat menekan Simpan?',
    answerSteps: [
      'Aplikasi akan memberi tanda gagal terhubung ke server dan tidak langsung menutup isian jika masih ada masalah.',
      'Tunggu sampai sinyal Wi-Fi atau paket data kembali penuh, lalu tekan tombol Simpan sekali lagi.',
    ],
  },
  {
    id: 100,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Mengapa proses upload foto terasa lambat?',
    answerSteps: [
      'Biasanya karena sinyal internet sedang lemah atau terlalu banyak tab berat terbuka di HP.',
      'Tunggu indikator loading selesai dan jangan menekan tombol Simpan berulang kali.',
      'Jika sinyal di ruangan kurang kuat, dekatkan posisi ke router Wi-Fi yayasan.',
    ],
  },
  {
    id: 101,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Bolehkah membuka aplikasi NAI memakai Wi-Fi dan paket data secara bergantian?',
    answerSteps: [
      'Boleh. Namun jika berpindah dari Wi-Fi ke paket data tepat saat upload foto sedang berjalan, proses upload bisa terputus.',
      'Pastikan jaringan sudah stabil sebelum menekan tombol Upload atau Simpan.',
    ],
  },
  {
    id: 102,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Kenapa gambar grafik atau ikon tidak muncul sempurna saat internet lambat?',
    answerSteps: [
      'Halaman mungkin belum selesai dimuat sepenuhnya.',
      'Tarik layar ke bawah untuk refresh atau tekan ikon Muat Ulang di browser.',
    ],
  },
  {
    id: 103,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Apakah halaman Bantuan FAQ 128 tanya jawab ini bisa dibuka meski internet sedang lambat?',
    answerSteps: [
      'Ya! Seluruh 128 panduan di Pusat Bantuan tersimpan langsung di dalam aplikasi sehingga langsung terbuka tanpa menunggu loading internet.',
    ],
  },
  {
    id: 104,
    topic: 'Internet & Kuota',
    category: 'Panduan Dasar',
    question: 'Berapa kecepatan internet minimal agar aplikasi berjalan lancar?',
    answerSteps: [
      'Jaringan 4G standar atau Wi-Fi kantor biasa sudah sangat cukup untuk membuka daftar, filter laporan, dan mengunggah foto.',
    ],
  },

  // 12. Simpan & Takut Data Hilang (105-112)
  {
    id: 105,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Data',
    question: 'Apakah data klien aman dan tidak hilang jika HP saya rusak atau ganti HP baru?',
    answerSteps: [
      'Sangat aman. Semua data yang sudah disimpan masuk langsung ke Google Spreadsheet yayasan dan foto masuk ke Google Drive.',
      'Jika ganti HP, Anda cukup login ulang dengan akun yang sama dan semua data tetap utuh.',
    ],
  },
  {
    id: 106,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Data',
    question: 'Bagaimana cara memastikan data yang baru saya ketik benar-benar sudah tersimpan?',
    answerSteps: [
      'Pastikan Anda sudah menekan tombol hijau Simpan Semua atau Simpan.',
      'Tunggu notifikasi sukses muncul di layar, lalu cek apakah nama klien sudah muncul di menu Klien.',
    ],
  },
  {
    id: 107,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Panduan Dasar',
    question: 'Apakah isi formulir yang belum selesai hilang kalau saya tidak sengaja menutup browser?',
    answerSteps: [
      'Jika belum menekan Simpan Draf atau Simpan Semua, ketikan yang belum dikirim bisa hilang.',
      'Biasakan menekan Simpan Draf (atau Simpan) setiap selesai mengisi satu bagian penting.',
    ],
  },
  {
    id: 108,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Data',
    question: 'Kenapa data klien yang baru saya hapus tidak muncul lagi?',
    answerSteps: [
      'Penghapusan data oleh Admin menghapus baris klien dari daftar aktif di aplikasi dan Spreadsheet.',
      'Sebelum menghapus, selalu periksa ulang nama klien dan No. RM di kotak konfirmasi.',
    ],
  },
  {
    id: 109,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Data',
    question: 'Bagaimana jika 2 orang (misal Admin dan Konselor) mengedit klien yang sama di waktu bersamaan?',
    answerSteps: [
      'Simpanan yang ditekan paling akhir akan menimpa bagian yang sama.',
      'Sebaiknya koordinasi singkat atau tekan Refresh sebelum mulai mengedit klien yang baru saja diubah rekan lain.',
    ],
  },
  {
    id: 110,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Data',
    question: 'Di mana file Foto Klien, Foto KTP, dan Foto KK disimpan sebenarnya?',
    answerSteps: [
      'Ketiga foto tersebut disimpan di Folder Google Drive milik Yayasan NAI.',
      'Link dan File ID-nya tercatat otomatis di Google Spreadsheet pada baris klien masing-masing.',
    ],
  },
  {
    id: 111,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Data',
    question: 'Apakah Admin bisa membackup seluruh data klien secara berkala ke komputer?',
    answerSteps: [
      'Bisa. Tekan tombol Export di Dashboard/Klien untuk menyimpan file Excel/CSV cadangan ke laptop Admin setiap minggu atau bulan.',
      'Admin juga bisa membuka Google Spreadsheet langsung untuk mengunduh salinan lengkap.',
    ],
  },
  {
    id: 112,
    topic: 'Simpan & Takut Data Hilang',
    category: 'Panduan Dasar',
    question: 'Apa yang terjadi kalau tombol Simpan ditekan dua kali berturut-turut?',
    answerSteps: [
      'Aplikasi menonaktifkan tombol sesaat selama proses pengiriman berlangsung agar data tidak tersimpan ganda.',
      'Tunggu beberapa detik sampai proses selesai sebelum menekan tombol lain.',
    ],
  },

  // 13. Kalau Error / Panik (113-120)
  {
    id: 113,
    topic: 'Kalau Error / Panik',
    category: 'Panduan Dasar',
    question: 'Layar tiba-tiba diam atau tombol tidak merespons, langkah pertama apa yang harus dilakukan?',
    answerSteps: [
      'Tetap tenang dan jangan menekan tombol berkali-kali.',
      'Tekan tombol Refresh / Muat Ulang di browser HP atau laptop.',
      'Data yang sudah tersimpan sebelumnya tidak akan hilang.',
    ],
  },
  {
    id: 114,
    topic: 'Kalau Error / Panik',
    category: 'Panduan Dasar',
    question: 'Muncul tulisan merah gagal menyambung ke Google Sheet, apakah data rusak?',
    answerSteps: [
      'Tidak rusak. Pesan itu biasanya muncul karena koneksi internet terputus sebentar atau link Apps Script di Pengaturan perlu dicek.',
      'Periksa koneksi internet Anda terlebih dahulu, lalu tekan Sinkronkan lagi.',
    ],
  },
  {
    id: 115,
    topic: 'Kalau Error / Panik',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara melaporkan error atau kendala langsung dari dalam aplikasi ke Admin?',
    answerSteps: [
      'Tekan tombol ungu ? Bantuan yang mengambang di pojok kanan bawah layar mana saja.',
      'Pilih tab Laporkan Masalah ke Admin.',
      'Tulis kendala Anda di kotak Masalah, lampirkan screenshot jika ada, lalu tekan Kirim ke Admin.',
    ],
  },
  {
    id: 116,
    topic: 'Kalau Error / Panik',
    category: 'Panduan Dasar',
    question: 'Apakah saat kirim laporan ke Admin saya harus mengetik nama, peran, dan jenis HP saya manual?',
    answerSteps: [
      'Tidak perlu. Sistem otomatis mencatat Nama Anda, Peran, Layar tempat Anda berada, Perangkat (HP atau Laptop), dan Tanggal Jam pengiriman.',
      'Anda cukup menuliskan masalah yang dialami dan melampirkan screenshot bila perlu.',
    ],
  },
  {
    id: 117,
    topic: 'Kalau Error / Panik',
    category: 'Data',
    question: 'Kenapa daftar klien tiba-tiba kosong padahal kemarin banyak datanya?',
    answerSteps: [
      'Pertama, cek apakah filter pencarian atau filter Milik Akun Saya sedang aktif di halaman Klien.',
      'Tekan tombol Reset atau pilih Keseluruhan.',
      'Jika masih kosong, cek internet dan tekan Muat Ulang Data dari Spreadsheet.',
    ],
  },
  {
    id: 118,
    topic: 'Kalau Error / Panik',
    category: 'Admin',
    question: 'Kapan Admin perlu memperbarui (Deploy Versi Baru) script Code.gs di Google Apps Script?',
    answerSteps: [
      'Setiap kali ada pembaruan pada file Code.gs (misalnya fitur hapus foto Drive dan tab Laporan Masalah).',
      'Buka menu Pengaturan di aplikasi -> salin Kode Apps Script terbaru.',
      'Tempel ke editor Apps Script Google Spreadsheet -> klik Terapkan (Deploy) -> Kelola Deployment -> Edit -> Pilih Versi Baru -> Terapkan.',
    ],
  },
  {
    id: 119,
    topic: 'Kalau Error / Panik',
    category: 'Panduan Dasar',
    question: 'Saya salah tekan tombol Pulangkan Klien pada klien yang masih dirawat, bagaimana?',
    answerSteps: [
      'Segera buka kembali detail klien atau hubungi Admin untuk memulihkan statusnya.',
      'Data klien tersebut tidak hilang dan tetap tersimpan lengkap.',
    ],
  },
  {
    id: 120,
    topic: 'Kalau Error / Panik',
    category: 'Panduan Dasar',
    question: 'Bagaimana cara mengambil screenshot di HP untuk dilampirkan di laporan masalah?',
    answerSteps: [
      'Di kebanyakan HP Android: tekan tombol Power + Volume Turun bersamaan sebentar.',
      'Di iPhone: tekan tombol Samping + Volume Atas bersamaan.',
      'Setelah gambar tersimpan, buka tombol ? Bantuan -> Laporkan Masalah -> Lampirkan Screenshot dan pilih gambar tadi.',
    ],
  },

  // 14. Keamanan & Privasi (121-128)
  {
    id: 121,
    topic: 'Keamanan & Privasi',
    category: 'Panduan Dasar',
    question: 'Mengapa foto klien, KTP, dan KK disembunyikan dari daftar tabel dan detail klien?',
    answerSteps: [
      'Data KTP, KK, dan wajah klien merupakan dokumen pribadi yang sangat rahasia.',
      'Menyembunyikannya dari layar daftar mencegah orang lain di sekitar Anda ikut melihat foto klien saat Anda membuka daftar.',
    ],
  },
  {
    id: 122,
    topic: 'Keamanan & Privasi',
    category: 'Panduan Dasar',
    question: 'Bolehkah meminjamkan username dan password login saya kepada rekan lain?',
    answerSteps: [
      'Tidak disarankan. Setiap staf dan konselor memiliki akun sendiri agar pembagian klien dan riwayat tanggung jawab tercatat jelas.',
      'Jika ada staf baru yang butuh akses, minta Admin membuatkan akun resmi di Pengaturan.',
    ],
  },
  {
    id: 123,
    topic: 'Keamanan & Privasi',
    category: 'Admin',
    question: 'Apa fungsi tombol Hapus foto yang langsung menghapus file dari Google Drive?',
    answerSteps: [
      'Supaya dokumen KTP/KK yang salah unggah atau sudah diganti tidak tertinggal sebagai file sisa di Google Drive.',
      'Dengan penghapusan langsung, arsip Google Drive tetap bersih, aman, dan hemat kapasitas.',
    ],
  },
  {
    id: 124,
    topic: 'Keamanan & Privasi',
    category: 'Panduan Dasar',
    question: 'Apa yang harus dilakukan jika memakai laptop kantor atau komputer bersama?',
    answerSteps: [
      'Selalu klik Logout / Keluar setelah selesai bertugas.',
      'Jangan menyimpan kata sandi di browser komputer umum atau komputer yang dipakai banyak orang.',
    ],
  },
  {
    id: 125,
    topic: 'Keamanan & Privasi',
    category: 'Admin',
    question: 'Siapa yang dapat melihat isi laporan masalah dan screenshot staf di Spreadsheet?',
    answerSteps: [
      'Seluruh laporan masuk ke tab Laporan_Masalah di Spreadsheet yayasan dan dipantau oleh Admin.',
      'Pengirim hanya dapat melihat riwayat laporannya sendiri serta balasan dari Admin.',
    ],
  },
  {
    id: 126,
    topic: 'Keamanan & Privasi',
    category: 'Panduan Dasar',
    question: 'Mengapa di aplikasi tertulis Nama Sementara dan bukan langsung Nama KTP di daftar utama?',
    answerSteps: [
      'Nama Sementara menjaga kerahasiaan identitas asli klien di ruang kerja sehari-hari.',
      'Nama Sesuai KTP dan NIK tersimpan aman di bagian Identitas dan tetap bisa dicari di halaman Laporan oleh petugas berwenang.',
    ],
  },
  {
    id: 127,
    topic: 'Keamanan & Privasi',
    category: 'Admin',
    question: 'Bagaimana Admin mencabut akses staf yang sudah tidak bertugas di yayasan?',
    answerSteps: [
      'Buka menu Pengaturan sebagai Admin.',
      'Cari nama staf tersebut lalu hapus akunnya atau ganti kata sandinya.',
      'Segera simpan agar perubahan langsung berlaku dan akun lama tidak bisa masuk lagi.',
    ],
  },
  {
    id: 128,
    topic: 'Keamanan & Privasi',
    category: 'Panduan Dasar',
    question: 'Apakah hasil Export Excel/CSV perlu dijaga kerahasiaannya?',
    answerSteps: [
      'Ya, file hasil Export berisi data identitas dan rekam medis klien yayasan.',
      'Simpan hanya di folder kerja resmi yayasan dan jangan dibagikan ke grup umum di luar keperluan dinas.',
    ],
  },
];
