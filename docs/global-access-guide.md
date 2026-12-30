# Panduan Akses Global — Status dan Langkah Bersyarat

## Status

Belum ada deployment eksternal, domain, tunnel, atau akun layanan yang dibuat. Belum ada opsi yang lolos seluruh syarat Rp0 dan kebutuhan queue/data. Tiga temuan keamanan sebelumnya (Google account linking, challenge 2FA, dan agregat queue lintas-workspace) sudah diperbaiki; suite PHP/JS dan tes isolasi workspace lulus. Ini bukan sertifikasi menyeluruh atau persetujuan untuk menjalankan layanan.

## Demo sementara dari komputer sendiri

Cloudflare Quick Tunnel hanya disediakan sebagai alternatif uji sementara, bukan produksi. Dokumentasi menyatakan URL bersifat sementara dan berubah setiap kali tunnel dibuat, tidak ada uptime guarantee, maksimal 200 request in-flight, tidak mendukung SSE, dan siapa pun yang mengetahui URL dapat mengakses origin.

Setelah pengguna menyetujui demo dan memahami eksposur tersebut, urutan lokalnya:

1. Pastikan aplikasi menggunakan environment lokal yang aman, autentikasi aktif, `APP_DEBUG=false`, dan tidak ada data pengguna nyata.
2. Jalankan web server hanya pada loopback host, bukan pada semua interface. `artisan serve` adalah server pengembangan dan tidak boleh diperlakukan sebagai server produksi.
3. Pastikan database yang dipakai memang database demo terpisah; jangan menjalankan migration pada database development yang sudah ada.
4. Jalankan queue worker lokal bila fitur job diperlukan. Bila worker/Ollama mati, aplikasi harus menampilkan kondisi unavailable, bukan menandai hasil sukses.
5. Hanya setelah persetujuan, jalankan `cloudflared tunnel --url http://127.0.0.1:8000` pada host tersebut dan bagikan URL sementara secara terbatas. Hentikan proses untuk mencabut akses. Jangan tunnel-kan port Ollama `11434`.

Perintah di atas tidak dijalankan dalam audit ini. Quick Tunnel bukan URL stabil, bukan jaminan HTTPS/uptime produksi, dan bukan pengganti domain/subdomain permanen. Tunnel bernama Cloudflare memerlukan akun serta domain yang dikelola di Cloudflare; domain gratis permanen untuk seluruh target belum terverifikasi.

## Jalur deployment produksi (belum tersedia)

Jika nanti ada host yang memenuhi syarat dan disetujui, deployment harus menggunakan document root `public/`, environment secrets di luar web root, HTTPS, storage privat yang persisten, database deployment yang terpisah, worker queue hidup, backup/restore teruji, dan AI yang hanya mengakses model lokal melalui jaringan privat. Jangan ikuti petunjuk yang membuat `.env`, source, logs, atau private artifacts dapat diunduh publik. Migrasi hanya setelah izin terpisah.

## Vercel

Vercel tidak dipilih untuk deployment saat ini. Container Runtime/Daemons masih beta; tidak ada database MySQL yang disediakan; local storage artifacts tidak persisten; Daemons Hobby tidak memenuhi kuota worker 24/7 dan penggunaan Container Registry berbiaya. Ollama di `127.0.0.1` juga tidak menjadi runtime online ketika laptop mati. Tidak dibuat konfigurasi Vercel atau deployment.

## PWA dan cache

Pemeriksaan source tidak menemukan service worker atau manifest PWA. Karena itu aplikasi belum dapat dinyatakan installable/offline PWA. Jangan menambahkan cache publik untuk Inertia/API response: response dapat berisi data workspace pribadi. Jika PWA dibuat kemudian, cache hanya boleh untuk aset statis immutable; semua response berautentikasi harus dikeluarkan dari cache service worker dan diuji saat logout/pindah akun.

## Sumber

- [Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container)
- [Vercel Daemon limits](https://vercel.com/docs/daemons/limits)
- [Vercel Container Registry pricing](https://vercel.com/docs/container-registry/limits-and-pricing)
- [Cloudflare Quick Tunnels — batas dan tujuan testing](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
- [Cloudflare Tunnel — akun/domain untuk hostname terpublikasi](https://developers.cloudflare.com/tunnel/get-started/)
- [Laravel deployment — document root, storage permissions, debug](https://raw.githubusercontent.com/laravel/docs/13.x/deployment.md)
- [InfinityFree — subdomain dan SSL yang diiklankan](https://www.infinityfree.com/)
