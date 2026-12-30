import { Head, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';

type Props = {
    accessCode: string;
    userName: string;
};

export default function AccessConfirmation({ accessCode, userName }: Props) {
    const { data, setData, post, processing, errors } = useForm({ code: '' });
    const [clock, setClock] = useState('--:--');
    const [confirmed, setConfirmed] = useState(false);

    useEffect(() => {
        const update = () => setClock(new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }).format(new Date()).replace('.', ':'));

        update();
        const timer = window.setInterval(update, 15000);
        return () => window.clearInterval(timer);
    }, []);

    function submit(e: React.FormEvent) {
        e.preventDefault();
        setConfirmed(true);
        post('/director/access/confirm', {
            onError: () => setConfirmed(false),
        });
    }

    const initials = userName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();

    return (
        <>
            <Head title="Konfirmasi Akses — AI Virtual Office">
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
            </Head>

            <div className="auth-page editorial-grid flex min-h-screen flex-col justify-between bg-[#F4F3EF] text-[#141413]">
                <header className="sticky top-0 z-30 w-full border-b border-black/10 bg-[#F4F3EF]/85 backdrop-blur-md">
                    <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
                        <div className="inline-flex items-center gap-2.5">
                            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#141413] text-[#FAF9F6]">
                                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <rect x="3.5" y="3.5" width="7" height="7" rx="1.2" />
                                    <rect x="13.5" y="3.5" width="7" height="7" rx="1.2" />
                                    <rect x="3.5" y="13.5" width="7" height="7" rx="1.2" />
                                    <path d="M13.5 17h7" />
                                </svg>
                            </span>
                            <span className="text-[15px] font-semibold tracking-tight">AI Virtual Office</span>
                        </div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-[#FAF9F6] px-3 py-1.5 font-mono text-[11px]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#D95D39]" />
                            {clock} WIB <span className="hidden text-[#72706A] sm:inline">· JKT</span>
                        </div>
                    </div>
                </header>

                <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-10 sm:px-8">
                    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141413]/45 p-5 backdrop-blur-[3px]">
                        <section className="access-modal w-full max-w-md rounded-2xl border border-black/10 bg-[#FAF9F6] p-6 shadow-[0_28px_70px_-20px_rgba(20,20,19,0.4)] sm:p-7">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <span className="font-mono text-[10px] uppercase tracking-[.18em] text-[#D95D39]">Tamu Undangan</span>
                                <span className="rounded-full border border-[#1F4E3D]/20 bg-[#1F4E3D]/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-[#1F4E3D]">Login berhasil</span>
                            </div>

                            <div className="pass-stage mb-5">
                                <div className={`letterpress-pass relative rounded-2xl px-5 py-4 ${confirmed ? 'is-confirmed' : ''}`}>
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#141413] font-serif text-xl italic tracking-tight text-[#FAF9F6]">
                                                {initials || 'AV'}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono text-[10px] uppercase tracking-[.16em] text-[#72706A]">Pass</span>
                                                    <span className="truncate text-[11px] text-[#72706A]">Anggota Ruang Kerja</span>
                                                </div>
                                                <p className="truncate font-serif text-[25px] leading-tight">{userName}</p>
                                                <p className="truncate font-mono text-[11px] text-[#141413]/75">AI Virtual Office Member</p>
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <span className="mb-1.5 inline-block h-2 w-2 rounded-full bg-[#D95D39]" />
                                            <p className="font-mono text-[10px] uppercase tracking-[.15em] text-[#72706A]">ID · {accessCode}</p>
                                        </div>
                                    </div>
                                    {confirmed && (
                                        <div className="absolute inset-0 flex items-center gap-3 rounded-2xl bg-[#FAF9F6]/95 px-5">
                                            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#1F4E3D]/30 bg-[#1F4E3D]/10 text-[#1F4E3D]">✓</span>
                                            <div>
                                                <p className="font-serif text-lg">ID terverifikasi</p>
                                                <p className="text-xs text-[#72706A]">Mengarahkan ke ruang Direktur.</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <h1 className="font-serif text-[28px] leading-tight">Konfirmasi Akses Direktur</h1>
                            <p className="mt-1 text-xs leading-5 text-[#72706A]">
                                Autentikasi akun berhasil. Ketik ulang ID acak pada pass untuk melanjutkan ke <span className="font-mono text-[#141413]">/director</span>.
                            </p>

                            <form onSubmit={submit} className="mt-5 space-y-3">
                                <div>
                                    <label htmlFor="access-code" className="mb-1 block text-xs font-medium">Kode konfirmasi</label>
                                    <div className="field-wrap">
                                        <input id="access-code" type="text" autoComplete="off" autoFocus required maxLength={6}
                                            value={data.code} onChange={e => setData('code', e.target.value.toUpperCase())}
                                            placeholder="ENAM KARAKTER"
                                            className="field-input h-11 w-full rounded-lg px-3 text-center font-mono text-sm tracking-[.25em] text-[#141413] outline-none" />
                                    </div>
                                    {errors.code && <p className="mt-1.5 text-xs text-red-600">{errors.code}</p>}
                                </div>

                                <label className="flex cursor-pointer select-none items-start gap-2.5">
                                    <input type="checkbox" required defaultChecked className="check-box mt-0.5" />
                                    <span className="text-xs leading-snug text-[#72706A]">Saya mengonfirmasi masuk ke ruang kerja Direktur.</span>
                                </label>

                                <button type="submit" disabled={processing || data.code.length !== 6}
                                    className="magnetic-btn h-11 w-full rounded-lg bg-[#141413] px-4 text-sm font-medium text-[#FAF9F6] transition hover:bg-[#30302D] disabled:cursor-wait disabled:opacity-50">
                                    {processing ? 'Memverifikasi ID...' : 'Lanjutkan ke /director'}
                                </button>
                            </form>
                        </section>
                    </div>
                </main>

                <footer className="w-full border-t border-black/10 px-5 py-5 sm:px-8">
                    <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 text-xs text-[#72706A] sm:flex-row">
                        <span>AI Virtual Office</span>
                        <span className="font-mono text-[10px]">PRIVATE WORKSPACE · SECURE SESSION</span>
                    </div>
                </footer>
            </div>

            <style>{`
                .auth-page { font-family:"Plus Jakarta Sans",system-ui,sans-serif; -webkit-font-smoothing:antialiased; }
                .editorial-grid { background-image:linear-gradient(to right,rgba(20,20,19,.035) 1px,transparent 1px),linear-gradient(to bottom,rgba(20,20,19,.035) 1px,transparent 1px); background-size:64px 64px; }
                .font-serif { font-family:"Instrument Serif",Georgia,serif; }
                .font-mono { font-family:"JetBrains Mono",monospace; }
                .field-input { background:#ECEAE4; border:1px solid transparent; transition:background-color .22s,border-color .22s,box-shadow .28s; }
                .field-input:focus { background:#FAF9F6; border-color:#141413; box-shadow:0 0 0 4px rgba(20,20,19,.06); }
                .field-wrap { position:relative; }
                .field-wrap:after { content:""; position:absolute; left:10px; right:10px; bottom:0; height:2px; border-radius:999px; background:#D95D39; transform:scaleX(0); transition:transform .28s; pointer-events:none; }
                .field-wrap:focus-within:after { transform:scaleX(1); }
                .check-box { appearance:none; width:16px; height:16px; border-radius:4px; border:1px solid rgba(20,20,19,.28); background:#FAF9F6; display:grid; place-content:center; }
                .check-box:checked { background:#141413; border-color:#141413; }
                .check-box:checked:before { content:"✓"; color:white; font-size:11px; }
                .access-modal { animation:modalIn .42s cubic-bezier(.22,1,.36,1) both; }
                @keyframes modalIn { from {opacity:0;transform:translateY(14px) scale(.975)} to {opacity:1;transform:translateY(0) scale(1)} }
                .letterpress-pass { background:radial-gradient(circle at 88% 14%,rgba(217,93,57,.08),transparent 46%),linear-gradient(160deg,#fff 0%,#F7F6F2 100%); border:1px solid rgba(20,20,19,.14); box-shadow:0 1px 2px rgba(20,20,19,.04),0 24px 54px -22px rgba(20,20,19,.16),inset 0 1px 0 rgba(255,255,255,.95); transition:transform .45s,border-color .45s,box-shadow .45s; }
                .letterpress-pass.is-confirmed { border-color:rgba(31,78,61,.45); box-shadow:0 1px 2px rgba(31,78,61,.08),0 26px 56px -22px rgba(31,78,61,.24); }
                .magnetic-btn { transition:transform .3s cubic-bezier(.22,1,.36,1),background-color .24s; }
                .magnetic-btn:hover { transform:translateY(-1px); }
                @media(prefers-reduced-motion:reduce) { *,*:before,*:after { animation-duration:.01ms!important; transition-duration:.01ms!important; } }
            `}</style>
        </>
    );
}