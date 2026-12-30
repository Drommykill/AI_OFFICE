# Keterbatasan dan Keputusan Rp0

**Tanggal audit:** 30 Desember 2026.

| Target | Hasil |
|---|---|
| Akses internet untuk semua perangkat | Demo sementara bisa dipublikasikan dari mesin sendiri melalui Quick Tunnel; tidak stabil dan bukan produksi. Belum ada hosting yang lolos semua syarat. |
| Vercel | **BLOCKED** untuk target lengkap Rp0. Packaging Container/FrankenPHP telah disiapkan mengikuti panduan resmi, tetapi belum dibangun karena Docker tidak tersedia. MySQL persisten, disk artifacts eksternal, worker yang dapat memenuhi kuota, dan Ollama online belum tersedia. Hobby memiliki kuota terbatas dan deployment dapat dijeda; tidak ada akun, service, migrasi, atau deployment yang diaktifkan. |
| Banyak user dan workspace privat | Tes isolasi menunjukkan dua pengguna dan dua workspace berbeda serta akses ke record `workspace_id = NULL` ditolak pada endpoint yang diuji. Tiga temuan audit (OAuth account linking, challenge 2FA, dan agregat queue lintas-workspace) sudah diperbaiki dan diuji. Ini bukan pengganti review konfigurasi deployment atau audit independen penuh. |
| Data persisten | Bisa dipertahankan di disk komputer milik sendiri; belum ada layanan backup/restore/HA gratis yang lolos verifikasi. |
| Background jobs dan scheduler | Laravel mendukung queue/scheduler, tetapi InfinityFree tidak menyediakan worker panjang atau cron. Self-host memerlukan host yang hidup terus dan biaya operasional yang belum diketahui. |
| AI Atlas dan enam employee | Ollama lokal bisa tanpa API berbayar, tetapi tergantung hardware dan proses lokal tetap berjalan. Tidak ada worker AI hosting permanen gratis yang tervalidasi. |
| Domain/subdomain stabil | Vercel memberi hostname `*.vercel.app` tanpa pembelian, tetapi Vercel tidak memenuhi backend/data/queue/AI Rp0. InfinityFree mengiklankan subdomain, tetapi host tidak mendukung worker aplikasi. Quick Tunnel memberi hostname sementara. |
| HTTPS | InfinityFree mengiklankan SSL; Cloudflare Pages/Tunnel punya HTTPS untuk konteksnya masing-masing, tetapi tidak menyelesaikan hosting Laravel/worker. Sertifikat setup produksi belum diuji. |
| PWA/offline | Tidak ditemukan service worker atau manifest PWA. Jangan menyimpan data pribadi workspace dalam cache publik. |
| Responsive UI | Halaman login diuji di viewport 360, 390, 768, 1024, dan 1440 px tanpa horizontal overflow; tombol submit 44 px. Source memakai breakpoint responsif, mobile navigation memakai safe-area, dan Phaser menggunakan skala `FIT`. Halaman privat setelah login belum diuji secara visual di semua ukuran perangkat, jadi ini bukan sertifikasi kenyamanan seluruh aplikasi. |
| Beban request | [office.tsx](../resources/js/pages/office.tsx) meminta status tiap 5 detik selama tab Office terlihat: 12 request/menit atau 518.400 request per pengguna/bulan bila terbuka 24/7 selama 30 hari. Itu berarti sekitar 518.400 / 1.036.800 / 2.592.000 / 5.184.000 request untuk 1 / 2 / 5 / 10 pengguna, hanya dari endpoint Office. Tab tersembunyi berhenti polling dan refresh ketika terlihat lagi. Saat aktif, rapat menambah hingga dua request tiap 5 detik per pengguna; setiap pesan/work plan pending dapat menambah satu request tiap 3 detik, judul percakapan tiap 5 detik per kandidat, dan menu aktivitas worker satu request tiap 15 detik. Angka ini skenario batas atas, bukan prediksi pemakaian. |
| Rp0 total, risiko tagihan nihil | Tidak bisa dijamin: perangkat, listrik, internet, kapasitas, dan durabilitas mempunyai biaya/risiko yang bukan kuota layanan. Oracle meminta kartu dan menawarkan trial; dikecualikan. Tidak ada akun/layanan yang diaktifkan. |
| Uptime/kapasitas | Tidak dijanjikan. Opsi gratis yang ditinjau tidak memberi jaminan yang cukup untuk target aplikasi ini. |
| Build/test terbaru | PHP 114 lulus/956 assertion; JS 26 lulus; Pint lulus; `composer run types:check` lulus dengan 0 error; `npm run build` lulus. Build memberi peringatan bahwa `fontaine` opsional tidak terpasang dan chunk Phaser `office-canvas` sekitar 1,4 MB minified (366 KB gzip). `composer validate` lulus dengan peringatan bahwa constraint Laravel Fortify dipatok ke versi tepat; tidak ada dependency yang diubah. |

## Temuan keamanan dari audit

| Severity | Temuan audit | Status perbaikan dan verifikasi |
|---|---|---|
| HIGH | Login Google dapat mengaitkan email terverifikasi ke akun password lokal yang belum diverifikasi; pemilik akun lokal dapat mempertahankan password yang dipilih penyerang. | **Diperbaiki:** callback OAuth menolak auto-link akun lokal yang belum diverifikasi. Tes regresi membuktikan penolakan dan tetap mengizinkan link ke akun terverifikasi. |
| HIGH | Fortify 2FA belum tentu meminta faktor kedua jika model tidak memakai `TwoFactorAuthenticatable`; route challenge GET/UI juga harus terhubung agar tantangan dapat diselesaikan. | **Diperbaiki:** model memakai trait Fortify, route challenge memanfaatkan controller Fortify, dan halaman Inertia menerima OTP atau recovery code. Tes membuktikan login password berhenti pada challenge, recovery code invalid ditolak, serta recovery code valid menyelesaikan login. |
| LOW | Endpoint `/worker-activity` sebelumnya mengembalikan jumlah/status job agregat seluruh tabel queue, tidak terbatas workspace; tidak membuka payload atau ID job. | **Diperbaiki:** agregat queue global tidak lagi dikirim atau ditampilkan. Tes memastikan response tidak mengandung `data.queues`. |

Tes [WorkspaceIsolationTest.php](../tests/Feature/WorkspaceIsolationTest.php) menggunakan dua user dengan dua workspace berbeda, mencoba ID milik user lain untuk conversation/message, meeting, work plan, artifact, dan juga record legacy dengan `workspace_id = NULL`. Tes memeriksa beberapa aksi ditolak tanpa mutasi/enqueue. Suite isolasi tersebut mencakup 8 tes (116 assertion); suite terbaru berisi 114 tes PHP (956 assertion) dan 26 tes JavaScript. Temuan yang diketahui dari audit pertama telah ditutup. Status ini tidak menyatakan bebas celah; belum ada deployment target yang diuji dan review keamanan konfigurasi produksi belum dilakukan.

## Hal yang belum dapat dipenuhi bersamaan

Belum ada rancangan yang secara terverifikasi memberi hosting Laravel 13, database persisten, worker background, scheduler, HTTPS, subdomain stabil, AI lokal, banyak user, serta biaya total Rp0 tanpa kartu/trial/tagihan. Jika seluruh batas tetap mutlak, pilihannya adalah membatasi penggunaan pada self-host/demo tanpa janji akses stabil; jika target produksi tetap wajib, perlu perubahan salah satu batasan atau persetujuan solusi operasional di luar audit ini. Tidak ada perubahan batasan yang diasumsikan.

## Tindak lanjut

1. Jangan deploy atau mengundang user eksternal sebelum tersedia target yang memenuhi kebijakan Rp0 dan konfigurasi production sudah ditinjau.
2. Putuskan apakah komputer milik sendiri sebagai host demo sementara dapat diterima dan apakah biaya listrik/internet yang sudah ada dihitung sebagai biaya.
3. Minta URL resmi yang dimaksud dengan “SKYHOST” agar fitur dapat diverifikasi.
4. Minta persetujuan terpisah sebelum membuat akun, mengaktifkan tunnel/layanan, atau menjalankan migrasi pada database apa pun.
