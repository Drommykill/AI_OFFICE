# Laporan Acceptance Milestone M4

## Baseline M4.0

Benchmark lokal yang dilaporkan untuk `qwen3:4b` menunjukkan penggunaan GPU 100% dan waktu respons sekitar 53–70 detik. Angka ini merupakan baseline operasional yang dilaporkan, bukan benchmark yang dijalankan ulang sebagai bagian dari M4.6.

## Ringkasan milestone dan kriteria penerimaan

- **M4.1 — AI Provider Foundation:** konfigurasi provider, kontrak bersama, `OllamaProvider`, dan `FakeAiProvider`; respons provider dinormalisasi sebagai `content`, `model`, dan `raw`.
- **M4.2 — Conversation and Message Database:** model, relasi, migration, serta persistensi conversation dan message dengan metadata.
- **M4.3 — Atlas Chat:** endpoint percakapan/pesan, penyimpanan pesan Director dan Atlas, serta panel chat; kegagalan provider tidak menghasilkan HTTP 500 mentah.
- **M4.4 — Structured Work Planning:** validasi skema dan dependensi plan, penyimpanan sebagai `draft`, serta transisi approve/reject. Persetujuan tidak mengeksekusi task.
- **M4.5 — Error Handling and Reliability:** klasifikasi error provider, retry terbatas untuk kegagalan koneksi/5xx sementara, log berkonteks aman, dan pesan error yang spesifik.
- **M4.6 — Integration and Acceptance Testing:** alur conversation → pesan → riwayat tersimpan → work plan draft → approved diuji sebagai integrasi; kegagalan provider mengembalikan 502 tanpa menyimpan draft. Tes juga memastikan approval tidak membuat file yang disebut sebagai task.

**Acceptance M4:** provider dapat dipakai melalui kontrak yang sama; percakapan dan pesan tersimpan; work plan tervalidasi dan hanya berubah status setelah keputusan Director; error provider ditangani dengan aman; serta rangkaian tersebut diverifikasi oleh test integrasi.

## Catatan operasional

- Migration `work_plans` belum dijalankan pada MySQL lokal. Migration tidak dijalankan sebagai bagian dari acceptance test.
- Endpoint API belum menggunakan authentication/authorization; akses perlu dibatasi sebelum dipakai pada lingkungan bersama atau production.
- Atlas ditandai Connected; status agent selain Atlas masih Not Connected karena runtime koneksi masing-masing belum tersedia.
- Handoff sementara Chief Architect dicatat dari Gemini ke Claude. Ini adalah catatan transisi operasional, bukan perubahan implementasi provider AI aplikasi.
