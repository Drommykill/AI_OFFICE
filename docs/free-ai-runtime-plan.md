# Rencana Runtime AI Gratis

## Kondisi proyek

Konfigurasi aplikasi memilih provider default `ollama`, dengan base URL `http://127.0.0.1:11434` dan timeout yang dapat dikonfigurasi. Model lokal adalah pilihan yang sesuai kebijakan Rp0; dokumentasi Ollama menyebut model lokal berjalan pada hardware pemilik dan membutuhkan RAM/VRAM/disk yang cukup. Cloud Ollama memerlukan akun; panggilan hosted API memakai API key dan pemakaian cloud tunduk pada usage/balance/plan, sehingga tidak dipilih.

## Pilihan yang memenuhi kebijakan secara teknis

### A. Ollama di laptop

- Tidak ada biaya API jika benar-benar memakai model lokal saja; biaya perangkat, listrik, internet, ruang disk model, dan waktu pemrosesan tetap milik pengguna.
- AI tersedia hanya selama Ollama dan komputer hidup. Laptop sleep, restart, kehabisan memori/disk, atau jaringan putus berarti AI tidak tersedia.
- Jika Laravel berjalan di komputer yang sama, pertahankan API pada loopback `127.0.0.1`. Jangan bind ke `0.0.0.0`, port-forward 11434, atau expose API tanpa autentikasi dan perlindungan jaringan.
- Jika Laravel berada di host berbeda, gunakan jaringan privat yang terautentikasi dan transport terlindungi; jangan membuat endpoint Ollama publik. Detail jaringan belum disiapkan.

### B. Ollama di komputer milik sendiri yang selalu aktif

Secara fungsi ini memungkinkan worker aplikasi dan Ollama berjalan tanpa biaya layanan AI terkelola. Itu bukan jaminan “total Rp0”: penggunaan listrik, perangkat, koneksi internet, router, dan ketersediaan harus dihitung. Jika dipakai dari luar rumah, ISP dapat menggunakan CGNAT atau IP berubah. Jangan klaim uptime atau kapasitas.

### C. Worker AI gratis pada provider

Tidak ditemukan worker komputasi permanen gratis yang dapat diverifikasi memenuhi Laravel 13, antrean persistensi, akses lokal aman ke Ollama, kuota jelas, dan tanpa trial/kartu/risiko billing. Oracle tidak memenuhi aturan kartu/trial. InfinityFree melarang proses worker panjang. Jangan memindahkan AI ke API hosted.

### Vercel bukan runtime AI yang siap digunakan

`config/ai.php` memilih Ollama dengan URL default `http://127.0.0.1:11434`. Dari container Vercel, alamat loopback menunjuk ke container itu sendiri, bukan laptop pemilik proyek. Saat laptop mati, tidak ada runtime AI yang dapat melayani request. Tidak ditemukan alternatif AI online yang terverifikasi gratis permanen tanpa trial/kartu/tagihan dan dapat menjalankan model yang digunakan aplikasi.

Vercel Hobby Daemons berstatus beta, memiliki kuota 420 GB-hours memory dan 5 CPU-hours per bulan, serta memerlukan image Daemon pada Container Registry yang mencantumkan harga US$0,10/GB-bulan. Karena itu tidak ada rancangan worker AI Vercel yang memenuhi kebijakan Rp0. Jangan mengekspos Ollama melalui port publik/tunnel atau mengganti provider tanpa persetujuan perubahan arsitektur.

## Degradasi aman

- Tidak ada fallback otomatis ke Ollama Cloud, OpenAI, atau provider berbayar.
- Bila Ollama tidak merespons, tampilkan status tidak tersedia dan simpan kegagalan/pekerjaan tertunda sesuai kebijakan aplikasi; jangan menyatakan job berhasil.
- Jangan mengekspos prompt/data workspace ke layanan AI lain.
- Pertahankan batas request yang wajar; hindari polling agresif untuk menguji apakah AI hidup.

Ollama mendokumentasikan `OLLAMA_NO_CLOUD=1` sebagai cara menonaktifkan fitur cloud. Terapkan hanya pada runtime lokal setelah persetujuan operasional; tidak ada konfigurasi layanan yang diubah selama audit.

## Sumber resmi

- [Ollama Quickstart — local model dan kebutuhan memori contoh](https://docs.ollama.com/quickstart.md)
- [Ollama Cloud — akun dan penggunaan hosted API](https://docs.ollama.com/cloud.md)
- [Ollama FAQ — local-only dan bind address default](https://docs.ollama.com/faq)
- [Vercel Daemon limits](https://vercel.com/docs/daemons/limits)
- [Vercel Container Registry pricing](https://vercel.com/docs/container-registry/limits-and-pricing)
- [Konfigurasi AI proyek](../config/ai.php)
