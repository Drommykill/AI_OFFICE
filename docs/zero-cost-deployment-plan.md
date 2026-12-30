# Rencana Deployment Rp0

## Keputusan saat ini

Belum ada target produksi yang memenuhi syarat Rp0 sekaligus kebutuhan Laravel 13, database persisten, worker, scheduler, dan akses global. Jangan deploy ke InfinityFree hanya karena menyediakan PHP/MySQL gratis: dokumentasi providernya menyatakan tidak ada queue worker atau scheduler. Oracle dikecualikan karena kartu dan trial. Tunnel gratis yang tersedia tanpa akun hanya untuk demo sementara.

**Deployment eksternal belum dilakukan.** Tidak ada migrasi dijalankan dan database development tidak disentuh. Sebelum deployment perlu persetujuan untuk memilih target serta pemisahan database baru; jangan pernah menunjuk produksi ke database development.

## Arsitektur target: satu URL publik, layanan privat terpisah

Pemisahan layanan bisa membuat satu URL utama tetap menjadi satu-satunya pintu masuk pengguna, tanpa menaruh seluruh beban pada satu web container:

```text
https://<host-utama>/
        |
        v
Laravel web + React/Vite (public ingress)
        |-- MySQL persisten (private network)
        |-- queue broker / tabel jobs + worker tersupervisi
        |-- private artifact/object storage
        `-- Ollama/AI runtime (private authenticated network)
```

Browser hanya mengakses host utama. Database, queue, artifact storage, dan AI tidak boleh diekspos langsung ke internet; Laravel/worker mengaksesnya memakai kredensial server-side dan koneksi privat/TLS. Web dan worker dapat ditempatkan di layanan berbeda, tetapi keduanya harus berbagi database/queue yang sama. Memecahnya ke beberapa penyedia gratis tidak membuat biaya atau reliabilitas otomatis lebih baik: setiap komponen tetap perlu kuota yang jelas, persistensi, autentikasi, batas jaringan, dan perilaku berhenti aman.

Vercel kini mendokumentasikan Container Runtime untuk Laravel/FrankenPHP. `Dockerfile.vercel`, `Caddyfile`, dan `vercel.json` disiapkan untuk mengarahkan seluruh request ke `public/index.php`, bukan menerbitkan `public/build` sebagai situs static. Image build menghasilkan dependency production, Wayfinder, dan Vite assets tanpa memasukkan `.env`/secret. Docker tidak tersedia untuk build image lokal, dan belum ada deployment. Meski web container dapat dipaketkan, arsitektur lengkap **belum dapat dijalankan dengan syarat Rp0 mutlak**: tidak ada MySQL persisten yang lolos pemeriksaan billing, disk artifact lokal tidak persisten, worker Vercel Daemon melampaui kuota bila hidup 24/7, dan runtime Ollama online tidak tersedia. Tidak ada akun, layanan, jaringan privat, atau deployment yang dibuat. Production tetap memerlukan `OLLAMA_BASE_URL` eksplisit; loopback hanya untuk local/testing.

## Tahapan yang perlu dipenuhi setelah ada target yang layak

1. Pastikan provider dan setiap komponennya bebas kartu/trial/upgrade/tagihan otomatis; catat batas kuota dan apa yang terjadi saat kuota habis.
2. Verifikasi PHP >= 8.3 dan ekstensi Laravel, Composer atau cara membangun `vendor` lokal, Node/Vite build, document root `public/`, hak tulis `storage/` dan `bootstrap/cache/`, serta aturan persistensi/backup.
3. Siapkan konfigurasi production terpisah. `APP_DEBUG=false`; simpan secrets hanya di environment server di luar document root; gunakan HTTPS, cookie session secure, dan jangan expose `.env`, database, storage privat, atau port Ollama.
4. Buat database produksi baru dan rencana backup/restore. Jalankan migrasi hanya setelah ada persetujuan eksplisit dan hanya terhadap database deployment yang telah diverifikasi. Tidak ada migrasi yang dijalankan dalam audit ini.
5. Tentukan queue database persisten serta worker yang benar-benar dapat hidup terus, memproses retry, dan menyimpan failed jobs. Konfigurasi queue menunda enqueue sampai transaksi database commit; `composer run queue:work` menjalankan worker dengan timeout 540 detik dan retry terbatas, tetapi berhenti setelah satu jam dan memerlukan supervisor/process manager untuk restart serta observasi failed jobs. Perintah tersebut belum membuktikan worker produksi dan tidak menyediakan supervisor. Aktifkan scheduler hanya bila jadwal memang digunakan dan platform menyediakan pemicu yang didukung. Jangan mengganti job penting menjadi sinkron hanya untuk menyiasati batas hosting.
6. Jalankan Ollama lokal pada host privat yang sama atau jaringan privat yang terlindungi. Nonaktifkan fitur cloud; jangan siapkan provider berbayar/fallback. Saat AI/worker mati atau kuota habis, tampilkan status gagal/tertunda secara eksplisit dan jangan menghapus job secara diam-diam.
7. Temuan audit yang menghalangi rilis—account linking OAuth Google, challenge 2FA Fortify, dan statistik queue lintas-workspace pada `/worker-activity`—sudah diperbaiki dan memiliki tes regresi. Validasi lokal terbaru: 114 tes PHP (956 assertion), 26 tes JavaScript, PHPStan tanpa error, Pint lulus, dan production build lulus dengan peringatan optional-font/chunk-size. Tetap lakukan review konfigurasi dan smoke test pada target deployment sebelum membuka aplikasi ke internet.
8. Jalankan test isolasi workspace, auth, artifact/private storage, CSRF/rate limiting, dan smoke test di perangkat desktop/tablet/mobile. Pastikan semua halaman dinamis hanya cache privat/no-store dan autentikasi tetap aktif.
9. Dokumentasikan batas kapasitas dan pemilik backup. Tidak ada uptime, throughput, atau pemulihan bencana yang dapat dijanjikan dari opsi gratis yang ditemukan.

## Kandidat sementara

Komputer milik sendiri yang selalu aktif dapat menjalankan PHP, MySQL/SQLite, worker queue, dan Ollama tanpa biaya vendor hosting. Namun listrik, internet, perangkat, perawatan, public IP/CGNAT, dan ketersediaan ditanggung pemilik dan belum terbukti Rp0. Cloudflare Quick Tunnel hanya untuk demo: URL berubah, tanpa uptime guarantee, dan bukan endpoint produksi. Karena itu tidak dipilih sebagai rancangan akhir.

## Evaluasi Vercel Container

Container Runtime dapat menjalankan Laravel melalui FrankenPHP berdasarkan panduan resmi Vercel. `Dockerfile.vercel` mengambil alih deteksi Vite, sedangkan `vercel.json` mendefinisikan Container service dan rewrites ke Laravel. Ini mengatasi kebutuhan runtime PHP/`dist` pada tahap packaging, bukan blocker infrastruktur aplikasi.

Hobby menyediakan kuota Function 4 Active CPU-hours, 360 GB-hours memory, dan satu juta invocations/bulan; saat kuota terlampaui deployment dapat dijeda sampai periode berikutnya. Vercel Daemon Hobby hanya 5 CPU-hours dan 420 GB-hours memory; satu instance 1 GiB selama 30 hari membutuhkan sekitar 720 GB-hours. Jadi worker tidak dapat dijanjikan 24/7. Blob Hobby mencakup 1 GB, 10.000 operasi sederhana, 2.000 operasi lanjutan, dan 10 GB transfer; jika terlampaui akses dijeda 30 hari tanpa overage. Container Registry mencantumkan 10 GB/bulan untuk Hobby; jangan aktifkan publikasi image atau upgrade.

Web container memerlukan environment secrets `APP_KEY`, `APP_URL`, dan kredensial MySQL eksternal. `SESSION_DRIVER`, `CACHE_STORE`, dan `QUEUE_CONNECTION` tetap database-backed. Jangan menjalankan migration saat startup atau build. `artifacts` masih menggunakan local disk sehingga tidak aman untuk file yang harus bertahan setelah scale-down/redeploy. Laravel job timeout 540 detik melampaui batas Function Hobby 300 detik; worker terpisah butuh Daemon, tetapi kuota Daemon tidak cukup untuk worker idle 24/7. Ollama tidak berjalan di laptop maupun image web; `OLLAMA_BASE_URL` harus menuju AI runtime eksternal privat. Tidak ada database/storage/AI provider yang diverifikasi memenuhi seluruh kebijakan Rp0. Karena itu tidak ada akun, service, migrasi, atau deployment yang dibuat.

**Belum dibuat health check deployment, environment secrets, atau deployment production.** Container files hanya menyiapkan web packaging; itu tidak membuktikan database, storage, worker, dan AI benar-benar berfungsi atau memenuhi Rp0.

## Berhenti aman

Jika provider menampilkan aktivasi trial, meminta kartu, meminta upgrade, meminta mengaktifkan billing, atau mengarahkan paket berbayar setelah kuota habis: batalkan proses dan jangan masukkan metode pembayaran. Jika worker atau AI tidak tersedia, jangan melakukan polling rapat untuk mengakali batas provider; hentikan enqueue baru yang tidak dapat diproses, tampilkan status unavailable, dan pertahankan data/job yang sudah tersimpan.

## Sumber

- [Vercel guide: Deploy Laravel on Vercel with Docker](https://vercel.com/kb/guide/laravel-php-with-docker)
- [Vercel guide: Deploy PHP on Vercel with Docker](https://changelog.vercel.com/kb/guide/deploy-php-on-vercel-with-docker)
- [Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container)
- [Vercel Hobby plan and monthly quotas](https://vercel.com/docs/plans/hobby)
- [Vercel Daemon limits](https://vercel.com/docs/daemons/limits)
- [Vercel Container Registry pricing](https://vercel.com/docs/container-registry/limits-and-pricing)
- [Vercel Function limits and pricing](https://vercel.com/docs/functions/usage-and-pricing)
- [Vercel default `vercel.app` domains](https://vercel.com/docs/domains/working-with-domains)
- [Vercel Blob pricing and limits](https://vercel.com/docs/vercel-blob/usage-and-pricing)
- [Vercel Terms of Service](https://vercel.com/legal/terms)
- [Laravel deployment](https://raw.githubusercontent.com/laravel/docs/13.x/deployment.md)
- [Laravel queues](https://raw.githubusercontent.com/laravel/docs/13.x/queues.md)
- [Laravel task scheduling](https://raw.githubusercontent.com/laravel/docs/13.x/scheduling.md)
- [InfinityFree — panduan deployment Laravel](https://forum.infinityfree.com/t/how-to-install-a-laravel-site-on-infinityfree/118578)
- [Render Free services and limitations](https://render.com/docs/free)
- [Neon Free plan and billing](https://neon.com/pricing)
- [Hugging Face Spaces hardware and visibility](https://huggingface.co/docs/hub/spaces-overview)
- [Oracle Free Tier](https://www.oracle.com/cloud/free/)
- [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
