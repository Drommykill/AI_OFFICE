# Pilihan Database Gratis

Tidak ada database deployment yang dibuat atau diubah dalam audit ini. Semua migrasi tetap tidak dijalankan.

| Opsi | Persistensi dan batas | Backup/restore | Biaya/billing | Keputusan |
|---|---|---|---|---|
| SQLite pada komputer milik sendiri | Berkas lokal persisten selama disk/backup terjaga; sederhana untuk satu host. Multi-user bersamaan dan penulisan queue perlu uji beban serta disiplin backup; bukan database terkelola/HA | Pemilik mengatur salinan berkala, retensi, enkripsi, dan uji restore | Tidak ada biaya layanan, tetapi disk/listrik/perangkat tetap ada | Opsi awal paling sederhana untuk self-host uji; belum dinyatakan cukup untuk banyak user produksi |
| MySQL/MariaDB self-host pada host sendiri | Database tetap milik pemilik; jaringan, firewall, disk, update, dan monitoring menjadi tanggung jawab sendiri | Pemilik mengoperasikan backup konsisten dan uji restore | Tidak ada biaya lisensi hosting; total biaya perangkat/internet/listrik tidak diketahui | Mungkin secara teknis, tidak menghilangkan biaya operasional atau risiko downtime |
| MySQL InfinityFree | Provider mengiklankan MySQL 8.4/MariaDB 11.4 dan hingga 400 database. Retensi, backup, restore, connection cap, dan durabilitas tidak diverifikasi | Kebijakan backup/restore tidak ditemukan dalam sumber yang diperiksa | Paket free diklaim tanpa kartu/trial; tidak menjamin keseluruhan aplikasi dapat beroperasi gratis | Tidak dipilih: host tidak menyediakan worker queue/scheduler yang dibutuhkan aplikasi |
| MySQL pada rancangan Vercel Hobby | Vercel bukan database MySQL terkelola; serverless/container perlu terhubung ke layanan database eksternal. Disk function bukan media SQLite persisten | Bergantung pada provider database eksternal; backup/restore belum diverifikasi | Tidak ada host MySQL gratis permanen dan bebas billing yang telah diverifikasi untuk kebutuhan ini | **BLOCKED** sampai ada database persisten terpisah yang disetujui dan memenuhi Rp0 |
| TiDB Cloud Starter (kompatibel protokol MySQL) | Mencantumkan allowance 5 GiB row storage, 5 GiB columnar storage, dan 50 juta RU per eligible instance/bulan; bukan MySQL server yang identik | Kebijakan backup/restore dan retensi yang cocok untuk aplikasi ini belum diverifikasi | Pricing resmi menyebut biaya di atas allowance; alur “Start for Free” menuju halaman free-trial. Spend cap yang menjamin tanpa tagihan dan syarat kartu tidak diverifikasi | **Tidak dipilih:** pay-as-you-go/overage dan alur trial melanggar kebijakan mutlak |
| Database managed “free tier” lain | Tidak ada kandidat lain yang lolos verifikasi permanen, batas, expiry, billing, koneksi, dan backup | Belum diverifikasi | Trial/kartu/pay-as-you-go dilarang | Jangan rekomendasikan sampai seluruh syarat dibuktikan dari dokumentasi resmi |

Konfigurasi Laravel menyediakan SQLite, MySQL, MariaDB, dan PostgreSQL. Proyek memakai SQLite in-memory untuk tests; database development MySQL tidak boleh digunakan sebagai target percobaan deployment. Database produksi harus terpisah. Sebelum migrasi apa pun, perlu persetujuan, backup yang diuji, pemetaan tipe/constraint, dan rencana rollback.

## Sumber

- [Konfigurasi database proyek](../config/database.php)
- [Laravel 13 database](https://raw.githubusercontent.com/laravel/docs/13.x/database.md)
- [Laravel 13 migrations](https://raw.githubusercontent.com/laravel/docs/13.x/migrations.md)
- [Vercel Function filesystem limitations](https://vercel.com/docs/functions/runtimes)
- [Vercel Hobby plan and quotas](https://vercel.com/docs/plans/hobby)
- [TiDB Cloud Starter pricing and free allowance](https://www.pingcap.com/pricing/)
- [InfinityFree — fitur dan kuota yang diiklankan](https://www.infinityfree.com/)
- [InfinityFree — panduan Laravel dan batas operasional](https://forum.infinityfree.com/t/how-to-install-a-laravel-site-on-infinityfree/118578)
- [Oracle Free Tier — kartu, trial, Always Free](https://www.oracle.com/cloud/free/)
