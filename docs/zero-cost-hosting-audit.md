# Audit Hosting Rp0 untuk Laravel 13

**Diperiksa:** 30 Desember 2026. Audit dokumentasi saja; tidak ada akun dibuat, layanan diaktifkan, atau data dikirim.

## Ringkasan keputusan

Belum ditemukan hosting internet yang memenuhi sekaligus Laravel 13, penyimpanan dan database persisten, worker queue, scheduler, HTTPS, akses multi-user, serta kebijakan tanpa kartu, trial, upgrade, atau tagihan otomatis. Karena itu belum ada provider yang direkomendasikan untuk deployment produksi. Klaim *gratis* di bawah ini tidak dianggap sebagai jaminan uptime, kapasitas, atau keamanan.

| Opsi | Status harga | Kecocokan Laravel 13 | Hasil |
|---|---|---|---|
| SKYHOST | **BELUM TERVERIFIKASI** | Nama provider tidak cukup spesifik; domain yang dicoba tidak memberikan dokumentasi resmi yang dapat diverifikasi | Jangan dipakai sebelum URL resmi dan persyaratan diperjelas |
| InfinityFree | Mengiklankan gratis permanen, tanpa kartu/trial | PHP 8.5 tersedia, tetapi tidak ada SSH/Artisan, worker panjang, atau cron; root web tetap `htdocs` | Tidak cocok untuk aplikasi ini |
| Render Free | Komputasi gratis dengan batas; jika kuota terlampaui tanpa metode pembayaran layanan dihentikan | Web tidur setelah idle, filesystem ephemeral, tidak ada persistent disk/worker gratis; Postgres kedaluwarsa 30 hari | Tidak cocok untuk produksi |
| Hugging Face Spaces | Hardware CPU Basic tercantum gratis, tetapi Space Docker/Gradio umum mensyaratkan paket berbayar menurut dokumentasi saat ini | Static Space gratis; opsi ZeroGPU bukan backend Laravel/Ollama persisten | Bukan runtime AI atau hosting aplikasi yang memenuhi target |
| Neon Free Postgres | Gratis permanen, bukan trial, tanpa kartu; kuota 100 CU-hours dan 1 GB/project | Hanya database PostgreSQL; aplikasi saat ini memakai MySQL serta masih memerlukan web, worker, dan storage terpisah | Kandidat komponen DB saja setelah migrasi dan pengujian, bukan solusi saat ini |
| Oracle Cloud Always Free | Ada layanan Always Free, tetapi proses sign-up meminta kartu dan menampilkan kredit trial 30 hari | Compute berpotensi menjalankan Laravel, tetapi syarat pembayaran/trial melanggar kebijakan Rp0 | Dikecualikan |
| Cloudflare Pages / Workers Free | Ada paket gratis dengan batas; paket Workers berbayar mulai US$5/bulan | Pages menyajikan aset statis; dokumentasi resmi yang diperiksa tidak mendokumentasikan runtime PHP native untuk Laravel 13 | Bukan kandidat backend Laravel yang terverifikasi |
| Vercel Hobby | Paket Hobby tercantum gratis dalam kuota bulanan; saat kuota compute terlampaui deployment/daemon dapat dijeda, bukan berjalan tanpa batas | Panduan resmi mendukung Laravel + FrankenPHP lewat Container Runtime; MySQL, artifacts persisten, worker penuh, dan Ollama online tetap layanan terpisah | **BLOCKED** untuk kebutuhan aplikasi lengkap dan Rp0; packaging Container disiapkan tanpa aktivasi/deployment |
| Komputer milik sendiri + Quick Tunnel | Tidak membutuhkan domain atau akun Cloudflare untuk URL sementara | Bisa menjalankan stack lokal, tetapi bergantung pada komputer, listrik, internet, dan proses yang terus hidup | Hanya uji/demo sementara, bukan deployment produksi |

## Kebutuhan Laravel 13

Versi dependensi yang terpasang adalah Laravel Framework **13.49.0**, dan `composer.json` meminta PHP `^8.3`. Dokumentasi resmi Laravel 13 mensyaratkan PHP 8.3+ serta ekstensi Ctype, cURL, DOM, Fileinfo, Filter, Hash, Mbstring, OpenSSL, PCRE, PDO, Session, Tokenizer, dan XML. Hosting yang menawarkan PHP 8.5 saja belum cukup: ekstensi, hak tulis `storage` dan `bootstrap/cache`, root web yang menunjuk ke `public/`, Composer, database, dan proses queue juga harus tersedia.

## Pemeriksaan provider

### SKYHOST — belum terverifikasi

“SKYHOST” tidak mengidentifikasi satu provider dan URL resmi tidak disertakan. `skyhost.id` tidak dapat di-resolve, `skyhost.in` mengembalikan 404, dan `skyhost.co.id` tidak dapat di-resolve saat pemeriksaan. Versi PHP/extensions, Composer/SSH, document root, database, persistensi, queue/cron, jaringan keluar, HTTPS, subdomain, batas sumber daya, kebutuhan akun/kartu, masa berlaku, dan risiko billing semuanya **BELUM TERVERIFIKASI**. Tidak ada akun atau data pribadi yang dikirim.

### InfinityFree — gratis, tetapi tidak memenuhi kebutuhan aplikasi

Situs resminya mengiklankan hosting tanpa kartu kredit/trial/kedaluwarsa, PHP 7.4–8.5, MySQL 8.4/MariaDB 11.4, penyimpanan disk 5 GB, subdomain gratis, dan SSL gratis. Pengumuman resmi forum pada 27 Desember 2026 mengonfirmasi pilihan PHP hingga 8.5. Situs juga menyebut situs perlu mendapat beberapa kunjungan per bulan agar dianggap aktif; klaim bandwidth “unlimited” dan uptime pemasaran bukan SLA.

Panduan Laravel InfinityFree dari administratornya menjelaskan bahwa:

- Document root ditetapkan ke `htdocs` dan tidak dapat diubah; panduannya memakai rewrite `.htaccess` untuk mengarahkan trafik ke `public/`.
- Composer, npm, dan perintah Artisan perlu dijalankan lokal lalu hasilnya diunggah; terminal/SSH tidak tersedia.
- Tidak ada worker proses panjang, queue worker, atau cron/scheduler. `QUEUE_CONNECTION=sync` menjalankan job di dalam request web dan dapat membuat request lambat; itu bukan pengganti worker yang aman bagi fitur AI/work-plan.
- `storage:link` tidak didukung; petunjuknya menggunakan rewrite alternatif untuk file public.
- Kuota CPU, memori, dan inode disebut ketat tetapi angka terverifikasi tidak ditemukan. Retensi/persistensi database, backup/restore, daftar ekstensi PHP, dan matriks lengkap outbound network belum terverifikasi.

Kesimpulannya: meskipun label harga tampak memenuhi Rp0 dan PHP 8.5 ada, platform tersebut tidak menyediakan operasi background yang dipakai proyek dan deployment Laravel-nya menuntut konfigurasi root web yang rapuh. Tidak direkomendasikan untuk data pengguna.

### Render Free — gratis untuk uji coba, bukan produksi

Dokumentasi Render sendiri menyatakan free instance tidak ditujukan untuk aplikasi produksi. Web service berhenti setelah 15 menit tanpa trafik, filesystem-nya ephemeral, tidak mendukung persistent disk maupun one-off jobs, dan tidak menyediakan free background worker. Free Postgres hanya 1 GB dan kedaluwarsa 30 hari; backup tidak tersedia. Kuota penggunaan tertentu akan menghentikan service jika tidak ada metode pembayaran, tetapi penambahan metode pembayaran dapat membuat overage ditagihkan. Tidak direkomendasikan.

### Hugging Face Spaces — bukan worker AI permanen gratis

Dokumentasi Spaces saat ini menyebut static Spaces gratis, sementara pembuatan Docker/Gradio Space yang memakai compute mensyaratkan paket PRO/Team/Enterprise; daftar CPU Basic berharga nol tidak menghapus syarat paket tersebut. Pengecualian ZeroGPU untuk sejumlah Space Gradio gratis adalah layanan demo terbatasi, bukan worker Ollama privat dengan penyimpanan dan ketersediaan produksi. Tidak dipakai atau diaktifkan.

### Neon Free — database komponen saja, bukan target aplikasi saat ini

Neon menyatakan paket Free permanen, bukan trial, tanpa kartu; kuotanya mencakup 100 CU-hours dan 1 GB PostgreSQL per project, dengan compute scale-to-zero setelah 5 menit. Paket ini dapat dipertimbangkan sebagai komponen database jika aplikasi lebih dulu dimigrasikan dari MySQL ke PostgreSQL dan diuji. Neon tidak menyediakan Laravel web runtime, worker Laravel, atau keseluruhan storage artifacts yang dibutuhkan; tidak ada migrasi atau akun yang dibuat.

### Oracle Cloud Always Free — dikecualikan oleh kebijakan

Halaman resmi menyebut kredit trial US$300 selama 30 hari dan meminta kartu kredit/debit untuk verifikasi akun; Oracle dapat melakukan authorization hold. Always Free dapat berlanjut setelah trial jika tidak pindah ke Pay As You Go, tetapi akun tetap dibuat melalui alur yang juga melibatkan trial dan kartu. Pindah ke Pay As You Go membuka risiko tagihan. Kapasitas bergantung pada region/ketersediaan, dan akun yang tidak aktif dapat ditangguhkan/diterminasi. Karena syarat mutlak pengguna melarang trial dan kartu, opsi ini tidak digunakan atau direkomendasikan, walaupun sebagian resource disebut Always Free.

### Cloudflare Pages / Workers

Cloudflare Pages cocok untuk aset statis, bukan runtime aplikasi Laravel/PHP. Pages Free mencantumkan 500 build/bulan, satu build bersamaan, batas 20.000 file, dan ukuran 25 MiB/file. Workers Free mencantumkan 100.000 request/hari dan 10 ms CPU per invocation; halaman harga menyebut paket Workers berbayar berbiaya minimum US$5/bulan. Tidak ditemukan dokumentasi resmi yang memverifikasi runtime PHP native untuk Laravel 13 pada produk tersebut. Jangan mengaktifkan paket berbayar atau penggunaan yang dapat menimbulkan biaya. Persyaratan kartu saat membuat akun tidak diverifikasi.

Cloudflare Quick Tunnel memberi URL `trycloudflare.com` sementara tanpa akun/domain, tetapi dokumentasinya secara eksplisit untuk testing/development: tidak ada uptime guarantee, hostname berubah saat tunnel dimulai ulang, maksimum 200 request in-flight, tidak mendukung SSE, dan siapa pun yang memiliki URL dapat mengakses origin. Tunnel bernama untuk hostname stabil meminta akun dan domain pada Cloudflare; domain gratis permanen yang memenuhi seluruh target tidak diverifikasi.

### Vercel Hobby — harga tercantum Rp0, tetapi tidak memenuhi target end-to-end

Panduan resmi Vercel sekarang mendokumentasikan Laravel dengan FrankenPHP, `Dockerfile.vercel`, Caddy, dan `vercel.json` service routing. Container Runtime tetap beta; ia menjalankan `public/index.php` melalui FrankenPHP dan tidak memerlukan output directory static seperti `dist`. File packaging proyek disiapkan mengikuti panduan, tetapi Docker tidak tersedia untuk membangun atau menguji image secara lokal dan deployment belum dijalankan.

Hobby mencantumkan 1 juta Function invocations, 4 jam Active CPU, dan 360 GB-hours Provisioned Memory per bulan. Jika kuota terlampaui, deployment dijeda; dokumentasi menyebut pemakaian Hobby tidak dikenai overage, tetapi layanan menunggu sampai periode berikutnya dan tidak ada jaminan uptime. Daemon Hobby dibatasi 5 CPU-hours serta 420 GB-hours memori; worker 1 GiB yang hidup 24/7 memerlukan sekitar 720 GB-hours per bulan. Vercel Blob Hobby mencakup 1 GB storage, 10.000 operasi sederhana, 2.000 operasi lanjutan, dan 10 GB transfer; saat limit terlampaui akses Blob dijeda 30 hari tanpa overage. Container Registry mencantumkan 10 GB per bulan untuk Hobby dan US$0,10/GB-bulan untuk Pro. Penggunaan hanya aman Rp0 bila tetap pada kuota Hobby; jangan mengaktifkan trial/upgrade atau menambahkan metode pembayaran.

Deployment Vercel otomatis memperoleh hostname `*.vercel.app` tanpa membeli domain. HTTPS pada deployment belum dikonfigurasi atau diuji dalam audit ini.

Endpoint `/office/activity` dipanggil setiap 5 detik selama tab Office terlihat. Jika dua pengguna membiarkan Office aktif terus selama 30 hari, endpoint itu sendiri menghasilkan sekitar 1.036.800 request (12 request/menit per pengguna), melewati jatah 1 juta Function invocations Hobby sebelum request lain; ini skenario batas atas, bukan prediksi pola pemakaian. Tab tersembunyi kini menghentikan polling dan langsung refresh saat kembali terlihat. Polling pending messages/work plans menggunakan interval 3 detik, judul percakapan 5 detik per kandidat, rapat berjalan hingga dua request per 5 detik, serta menu aktivitas worker satu request per 15 detik; seluruhnya menambah volume saat fitur tersebut aktif.

Container Functions berskala turun saat idle dan filesystem-nya tidak persisten. Proyek memerlukan MySQL eksternal untuk data/session/cache/queue, sementara belum ada database MySQL yang memenuhi syarat Rp0 tanpa pay-as-you-go/trial/kartu yang diverifikasi. TiDB Cloud Starter kompatibel dengan protokol MySQL dan mencantumkan 5 GiB row + 5 GiB columnar + 50M RU per instance per bulan, tetapi biaya berlaku di atas allowance dan proses mulai diarahkan melalui halaman “free trial”; karena itu tidak direkomendasikan. Artifacts proyek masih memakai disk lokal dan belum mempunyai adapter/storage eksternal. Blob Hobby punya batas serta dapat dijeda; integrasi privat ke disk Laravel belum dibuat. Runtime Ollama online juga belum tersedia. Container HTTP dapat dipaketkan, tetapi empat blocker tersebut mencegah aplikasi lengkap dipakai dari internet.

Daemons adalah beta dan worker idle tetap memakai kuota memory. Hobby menyediakan kuota daemon 5 CPU-hours dan 420 GB-hours memory per bulan; instance minimum 1 GiB yang hidup 24/7 memakai sekitar 720 GB-hours per bulan, sehingga worker Laravel tidak dapat dijamin hidup sepanjang bulan. Vercel Queues masih beta dan belum diintegrasikan. Job aplikasi dapat berjalan hingga 540 detik, sedangkan batas Function Hobby adalah 300 detik; Daemon terpisah dapat menjalankan worker, tetapi kuota menghentikannya sebelum satu bulan penuh. Tidak ada worker yang dikonfigurasi atau dijalankan dalam image HTTP.

**Keputusan:** konfigurasi Container untuk web Laravel disiapkan, tetapi deployment tetap **BLOCKED**. Belum ada database MySQL persisten, adapter artifact eksternal, worker yang memenuhi kebutuhan pemrosesan, atau runtime Ollama online yang terverifikasi Rp0. Tidak ada akun, environment secret, migrasi, layanan, atau deployment yang dibuat.

## Sumber resmi

- [Laravel 13 deployment requirements](https://raw.githubusercontent.com/laravel/docs/13.x/deployment.md)
- [Vercel guide: Deploy Laravel on Vercel with Docker](https://vercel.com/kb/guide/laravel-php-with-docker)
- [Vercel guide: Deploy PHP on Vercel with Docker](https://changelog.vercel.com/kb/guide/deploy-php-on-vercel-with-docker)
- [Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container)
- [Vercel Hobby plan and monthly quotas](https://vercel.com/docs/plans/hobby)
- [Vercel Daemons](https://vercel.com/docs/daemons)
- [Vercel Daemon limits and pricing](https://vercel.com/docs/daemons/limits)
- [Vercel Queues pricing and limits](https://vercel.com/docs/queues/pricing)
- [Vercel Blob pricing and limits](https://vercel.com/docs/vercel-blob/usage-and-pricing)
- [Vercel Container Registry pricing](https://vercel.com/docs/container-registry/limits-and-pricing)
- [Vercel default `vercel.app` domains](https://vercel.com/docs/domains/working-with-domains)
- [Vercel Terms of Service](https://vercel.com/legal/terms)
- [InfinityFree — hosting gratis, fitur dan klaim paket](https://www.infinityfree.com/)
- [InfinityFree — pilihan PHP hingga 8.5](https://forum.infinityfree.com/t/php-version-selection-is-back/122754)
- [InfinityFree — panduan Laravel, document root, queue, cron, dan Artisan](https://forum.infinityfree.com/t/how-to-install-a-laravel-site-on-infinityfree/118578)
- [Render Free services, storage, worker, dan Postgres expiry](https://render.com/docs/free)
- [Hugging Face Spaces overview, hardware, dan visibility](https://huggingface.co/docs/hub/spaces-overview)
- [Neon permanent Free plan, quotas, and billing](https://neon.com/pricing)
- [Oracle Cloud Free Tier dan FAQ](https://www.oracle.com/cloud/free/)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare Workers pricing and free limits](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
- [Cloudflare Tunnel production prerequisites](https://developers.cloudflare.com/tunnel/get-started/)
