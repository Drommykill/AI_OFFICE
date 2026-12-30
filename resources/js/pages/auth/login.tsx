import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';

type Mode = 'login' | 'register' | 'forgot';

const inputClass = 'field-input h-11 w-full rounded-lg px-3.5 text-sm text-[#141413] placeholder:text-[#72706A]/70 outline-none';
const labelClass = 'mb-1.5 block text-xs font-medium text-[#141413]';

export default function Login() {
    const [mode, setMode] = useState<Mode>('login');
    const [showPassword, setShowPassword] = useState(false);
    const [toast, setToast] = useState('');
    const [clock, setClock] = useState('--:--');

    const login = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const register = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const forgot = useForm({
        email: '',
    });

    useEffect(() => {
        const update = () => {
            setClock(new Intl.DateTimeFormat('id-ID', {
                timeZone: 'Asia/Jakarta',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
            }).format(new Date()).replace('.', ':'));
        };

        update();
        const timer = window.setInterval(update, 15000);
        return () => window.clearInterval(timer);
    }, []);

    function notify(message: string) {
        setToast(message);
        window.setTimeout(() => setToast(''), 3000);
    }

    function changeMode(next: Mode) {
        setMode(next);
        setShowPassword(false);
        setToast('');
    }

    function submitLogin(e: React.FormEvent) {
        e.preventDefault();
        login.post('/login', {
            onError: () => notify('Login gagal. Periksa email dan kata sandi.'),
        });
    }

    function submitRegister(e: React.FormEvent) {
        e.preventDefault();
        register.post('/register', {
            onError: () => notify('Pendaftaran belum berhasil. Periksa kembali data Anda.'),
        });
    }

    function submitForgot(e: React.FormEvent) {
        e.preventDefault();
        forgot.post('/forgot-password', {
            onSuccess: () => {
                notify('Jika email terdaftar, tautan pemulihan akan dikirim.');
                changeMode('login');
            },
            onError: () => notify('Permintaan pemulihan belum berhasil.'),
        });
    }

    return (
        <>
            <Head title={`AI Virtual Office — ${mode === 'login' ? 'Masuk' : mode === 'register' ? 'Daftar' : 'Pemulihan'}`}>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
            </Head>

            <div className="auth-page editorial-grid flex min-h-screen flex-col justify-between text-[#141413]">
                <header className="sticky top-0 z-30 w-full border-b border-black/10 bg-[#F4F3EF]/85 backdrop-blur-md">
                    <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
                        <button type="button" onClick={() => changeMode('login')} className="group inline-flex items-center gap-2.5">
                            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#141413] text-[#FAF9F6] transition-transform duration-300 group-hover:scale-105">
                                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <rect x="3.5" y="3.5" width="7" height="7" rx="1.2" />
                                    <rect x="13.5" y="3.5" width="7" height="7" rx="1.2" />
                                    <rect x="3.5" y="13.5" width="7" height="7" rx="1.2" />
                                    <path d="M13.5 17h7" />
                                </svg>
                            </span>
                            <span className="text-[15px] font-semibold tracking-tight">AI Virtual Office</span>
                        </button>

                        <div title="Jakarta, Indonesia" className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-[#FAF9F6] px-3 py-1.5 font-mono text-[11px]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#D95D39]" />
                            <span>{clock} WIB</span>
                            <span className="hidden text-[#72706A] sm:inline">· JKT</span>
                        </div>
                    </div>
                </header>

                <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 px-5 py-10 sm:px-8 sm:py-14">
                    <section key={mode} className="auth-enter rounded-2xl border border-black/10 bg-[#FAF9F6] p-6 shadow-[0_1px_2px_rgba(20,20,19,0.03),0_18px_40px_-18px_rgba(20,20,19,0.1)] sm:p-8">
                        <div className="mb-6">
                            <h1 className="font-serif text-[34px] leading-[1.06] tracking-tight sm:text-[38px]">
                                {mode === 'login' ? 'Selamat datang kembali.' : mode === 'register' ? 'Mulai ruang kerja baru.' : 'Atur ulang kata sandi.'}
                            </h1>
                            <p className="mt-1.5 text-sm text-[#72706A]">
                                {mode === 'login' ? 'Masuk untuk melanjutkan ke ruang kerja Anda.' : mode === 'register' ? 'Buat akun untuk mengelola proyek dan catatan tim.' : 'Masukkan email yang terdaftar untuk menerima tautan pemulihan.'}
                            </p>
                        </div>

                        {mode !== 'forgot' && (
                            <>
                                <a href="/auth/google/redirect" className="magnetic-btn flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#141413] px-4 text-sm font-medium text-[#FAF9F6] shadow-[0_8px_22px_-10px_rgba(20,20,19,0.35)] transition hover:bg-[#30302D] active:scale-[.99]">
                                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                                    </svg>
                                    <span>Lanjutkan dengan Google</span>
                                </a>

                                <div className="relative my-6 flex items-center justify-center">
                                    <div className="w-full border-t border-black/10" />
                                    <span className="whitespace-nowrap bg-[#FAF9F6] px-3 font-mono text-[10px] uppercase tracking-[.16em] text-[#72706A]">atau masuk dengan email</span>
                                </div>
                            </>
                        )}

                        {mode === 'login' && (
                            <form onSubmit={submitLogin} className="space-y-4">
                                <div>
                                    <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium">Email</label>
                                    <div className="field-wrap">
                                        <input id="login-email" type="email" autoComplete="email" required value={login.data.email} onChange={e => login.setData('email', e.target.value)} placeholder="nama@perusahaan.id" className={inputClass} />
                                    </div>
                                    {login.errors.email && <p className="mt-1.5 text-xs text-red-600">{login.errors.email}</p>}
                                </div>

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between">
                                        <label htmlFor="login-password" className="text-xs font-medium">Kata sandi</label>
                                        <button type="button" onClick={() => changeMode('forgot')} className="text-xs text-[#72706A] transition hover:text-[#141413]">Lupa sandi?</button>
                                    </div>
                                    <div className="field-wrap relative">
                                        <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={login.data.password} onChange={e => login.setData('password', e.target.value)} placeholder="••••••••" className={`${inputClass} pr-11`} />
                                        <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#72706A] hover:text-[#141413]">
                                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                                                <circle cx="12" cy="12" r="3" />
                                            </svg>
                                        </button>
                                    </div>
                                    {login.errors.password && <p className="mt-1.5 text-xs text-red-600">{login.errors.password}</p>}
                                </div>

                                <label className="flex cursor-pointer select-none items-center gap-2.5 pt-0.5">
                                    <input type="checkbox" checked={login.data.remember} onChange={e => login.setData('remember', e.target.checked)} className="check-box" />
                                    <span className="text-xs text-[#72706A]">Ingat saya</span>
                                </label>

                                <button type="submit" disabled={login.processing} className="magnetic-btn h-11 w-full rounded-lg border border-black/10 bg-[#ECEAE4] text-sm font-medium text-[#141413] transition hover:border-[#141413] hover:bg-[#141413] hover:text-[#FAF9F6] disabled:cursor-wait disabled:opacity-60">
                                    {login.processing ? 'Memverifikasi...' : 'Masuk'}
                                </button>

                                <p className="pt-1 text-center text-xs text-[#72706A]">
                                    Belum punya akun?
                                    <button type="button" onClick={() => changeMode('register')} className="ml-1 font-medium text-[#141413] underline underline-offset-4 transition hover:text-[#D95D39]">Daftar</button>
                                </p>
                            </form>
                        )}

                        {mode === 'register' && (
                            <form onSubmit={submitRegister} className="space-y-4">
                                <div>
                                    <label htmlFor="reg-name" className={labelClass}>Nama lengkap</label>
                                    <input id="reg-name" type="text" autoComplete="name" required value={register.data.name} onChange={e => register.setData('name', e.target.value)} placeholder="Nama lengkap Anda" className={inputClass} />
                                    {register.errors.name && <p className="mt-1.5 text-xs text-red-600">{register.errors.name}</p>}
                                </div>
                                <div>
                                    <label htmlFor="reg-email" className={labelClass}>Email</label>
                                    <input id="reg-email" type="email" autoComplete="email" required value={register.data.email} onChange={e => register.setData('email', e.target.value)} placeholder="nama@perusahaan.id" className={inputClass} />
                                    {register.errors.email && <p className="mt-1.5 text-xs text-red-600">{register.errors.email}</p>}
                                </div>
                                <div>
                                    <label htmlFor="reg-password" className={labelClass}>Kata sandi</label>
                                    <input id="reg-password" type="password" autoComplete="new-password" required minLength={8} value={register.data.password} onChange={e => register.setData('password', e.target.value)} placeholder="Minimal 8 karakter" className={inputClass} />
                                    {register.errors.password && <p className="mt-1.5 text-xs text-red-600">{register.errors.password}</p>}
                                </div>
                                <div>
                                    <label htmlFor="reg-confirm" className={labelClass}>Konfirmasi kata sandi</label>
                                    <input id="reg-confirm" type="password" autoComplete="new-password" required value={register.data.password_confirmation} onChange={e => register.setData('password_confirmation', e.target.value)} placeholder="Ulangi kata sandi" className={inputClass} />
                                </div>
                                <button type="submit" disabled={register.processing} className="magnetic-btn h-11 w-full rounded-lg border border-black/10 bg-[#ECEAE4] text-sm font-medium transition hover:border-[#141413] hover:bg-[#141413] hover:text-[#FAF9F6] disabled:opacity-60">
                                    {register.processing ? 'Membuat akun...' : 'Daftar'}
                                </button>
                                <p className="pt-1 text-center text-xs text-[#72706A]">
                                    Sudah punya akun?
                                    <button type="button" onClick={() => changeMode('login')} className="ml-1 font-medium text-[#141413] underline underline-offset-4 hover:text-[#D95D39]">Masuk</button>
                                </p>
                            </form>
                        )}

                        {mode === 'forgot' && (
                            <form onSubmit={submitForgot} className="space-y-4">
                                <div>
                                    <label htmlFor="forgot-email" className={labelClass}>Email terdaftar</label>
                                    <input id="forgot-email" type="email" autoComplete="email" required value={forgot.data.email} onChange={e => forgot.setData('email', e.target.value)} placeholder="nama@perusahaan.id" className={inputClass} />
                                    {forgot.errors.email && <p className="mt-1.5 text-xs text-red-600">{forgot.errors.email}</p>}
                                </div>
                                <button type="submit" disabled={forgot.processing} className="magnetic-btn h-11 w-full rounded-lg border border-black/10 bg-[#ECEAE4] text-sm font-medium transition hover:border-[#141413] hover:bg-[#141413] hover:text-[#FAF9F6] disabled:opacity-60">
                                    {forgot.processing ? 'Mengirim...' : 'Kirim tautan pemulihan'}
                                </button>
                                <p className="pt-1 text-center text-xs text-[#72706A]">
                                    Kembali ke
                                    <button type="button" onClick={() => changeMode('login')} className="ml-1 font-medium text-[#141413] underline underline-offset-4 hover:text-[#D95D39]">Masuk</button>
                                </p>
                            </form>
                        )}
                    </section>
                </main>

                <footer className="w-full border-t border-black/10 px-5 py-5 sm:px-8">
                    <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 text-xs text-[#72706A] sm:flex-row">
                        <span>AI Virtual Office</span>
                        <div className="flex items-center gap-5">
                            <span>Privasi</span>
                            <span>Ketentuan</span>
                        </div>
                    </div>
                </footer>

                {toast && (
                    <div role="status" className="toast-visible fixed right-5 top-20 z-50 flex w-[calc(100%-2.5rem)] max-w-[320px] items-center gap-3 rounded-lg border border-black/10 bg-[#FAF9F6] px-4 py-3 text-xs shadow-xl">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D95D39]" />
                        {toast}
                    </div>
                )}
            </div>

            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
                .auth-page { background-color:#F4F3EF; font-family:"Plus Jakarta Sans",system-ui,sans-serif; -webkit-font-smoothing:antialiased; overflow-x:hidden; }
                .editorial-grid { background-image:linear-gradient(to right,rgba(20,20,19,.035) 1px,transparent 1px),linear-gradient(to bottom,rgba(20,20,19,.035) 1px,transparent 1px); background-size:64px 64px; }
                .font-serif { font-family:"Instrument Serif",Georgia,serif; }
                .font-mono { font-family:"JetBrains Mono",monospace; }
                .field-input { background:#ECEAE4; border:1px solid transparent; transition:background-color .22s cubic-bezier(.16,1,.3,1),border-color .22s,box-shadow .28s; }
                .field-input:hover { background:#E5E3DC; }
                .field-input:focus { background:#FAF9F6; border-color:#141413; box-shadow:0 0 0 4px rgba(20,20,19,.06); }
                .field-wrap { position:relative; }
                .field-wrap:after { content:""; position:absolute; left:10px; right:10px; bottom:0; height:2px; border-radius:999px; background:#D95D39; transform:scaleX(0); transition:transform .28s cubic-bezier(.22,1,.36,1); pointer-events:none; }
                .field-wrap:focus-within:after { transform:scaleX(1); }
                .check-box { appearance:none; width:16px; height:16px; border-radius:4px; border:1px solid rgba(20,20,19,.28); background:#FAF9F6; display:grid; place-content:center; cursor:pointer; }
                .check-box:checked { background:#141413; border-color:#141413; }
                .check-box:checked:before { content:"✓"; color:white; font-size:11px; }
                .auth-enter { animation:enterRise .72s cubic-bezier(.16,1,.3,1) both; }
                @keyframes enterRise { from {opacity:0;transform:translateY(14px)} to {opacity:1;transform:translateY(0)} }
                .magnetic-btn { transition:transform .3s cubic-bezier(.22,1,.36,1),background-color .24s,border-color .24s,color .24s,box-shadow .3s; }
                .magnetic-btn:hover { transform:translateY(-1px); }
                .toast-visible { animation:toastIn .35s cubic-bezier(.22,1,.36,1) both; }
                @keyframes toastIn { from {opacity:0;transform:translateY(-10px) scale(.98)} to {opacity:1;transform:translateY(0) scale(1)} }
                @media(prefers-reduced-motion:reduce) { *,*:before,*:after { animation-duration:.01ms!important; transition-duration:.01ms!important; } }
            `}</style>
        </>
    );
}