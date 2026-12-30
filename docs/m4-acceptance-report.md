# Laporan Acceptance Milestone M4

## Baseline M4.0

Benchmark lokal yang dilaporkan untuk `qwen3:4b` menunjukkan penggunaan GPU 100% dan waktu respons sekitar 53–70 detik. Angka ini merupakan baseline operasional yang dilaporkan, bukan benchmark yang dijalankan ulang sebagai bagian dari M4.6.

## Ringkasan milestone dan kriteria penerimaan

- **M4.1 — AI Provider Foundation:** konfigurasi provider, kontrak bersama, `OllamaProvider`, dan `FakeAiProvider`; respons provider dinormalisasi sebagai `content`, `model`, dan `raw`.
- **M4.2 — Conversation and Message Database:** model, relasi, migration, serta persistensi conversation dan message dengan metadata.
- **M4.3 — Atlas Chat:** endpoint percakapan/pesan, penyimpanan pesan Director dan Atlas, serta panel chat; kegagalan provider tidak menghasilkan HTTP 500 mentah.
- **M4.4 — Structured Work Planning:** validasi skema dan dependensi plan, penyimpanan sebagai `draft`, serta transisi approve/reject. Pada batas M4, persetujuan belum mengeksekusi task; orkestrasi eksekusi ditambahkan pada M5.
- **M4.5 — Error Handling and Reliability:** klasifikasi error provider, retry terbatas untuk kegagalan koneksi/5xx sementara, log berkonteks aman, dan pesan error yang spesifik.
- **M4.6 — Integration and Acceptance Testing:** alur conversation → pesan → riwayat tersimpan → work plan draft → approved diuji sebagai integrasi; kegagalan provider mengembalikan 502 tanpa menyimpan draft. Tes juga memastikan approval tidak membuat file yang disebut sebagai task.

**Acceptance M4:** provider dapat dipakai melalui kontrak yang sama; percakapan dan pesan tersimpan; work plan tervalidasi dan hanya berubah status setelah keputusan Director; error provider ditangani dengan aman; serta rangkaian tersebut diverifikasi oleh test integrasi.

## M4.7 — Visibility-aware polling

Polling aktivitas Office, pesan/work plan Atlas yang masih pending, status rapat berjalan, aktivitas worker, dan judul percakapan pending kini berhenti saat tab browser tersembunyi lalu langsung refresh ketika tab terlihat kembali. Interval polling adalah 5 detik untuk aktivitas Office, judul percakapan, dan rapat berjalan; 3 detik untuk pesan/work plan pending; serta 15 detik saat menu aktivitas worker terbuka. Polling judul berhenti ketika semua kandidat selesai atau gagal.

Tes Vitest helper mencakup pause/resume, cleanup, dan berhenti setelah pekerjaan selesai. Suite JavaScript lulus dengan 26 tes dan pemeriksaan TypeScript lulus. Perubahan ini mengurangi request dari tab latar belakang, tetapi tidak menghilangkan polling atau membuktikan kapasitas provider.

## Catatan operasional

- Pemeriksaan read-only `migrate:status` terakhir menunjukkan semua migration yang terdaftar sudah berstatus `Ran` pada MySQL lokal. Tidak ada migration yang dijalankan sebagai bagian dari acceptance test.
- Halaman dan endpoint aplikasi berada dalam middleware `auth` serta `EnsureWorkspace`; controller membatasi query pada workspace aktif. Tes lokal mencakup isolasi workspace, tetapi belum ada deployment atau audit konfigurasi production.
- Halaman employee tidak memeriksa kesehatan runtime; seluruh profil kini menampilkan bahwa runtime belum diverifikasi. Ketersediaan Ollama daring tetap belum teruji.
- Handoff sementara Chief Architect dicatat dari Gemini ke Claude. Ini adalah catatan transisi operasional, bukan perubahan implementasi provider AI aplikasi.
