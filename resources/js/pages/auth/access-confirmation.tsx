import { Head, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { ClipboardEvent, FormEvent, KeyboardEvent } from 'react';

type Props = {
    accessCode: string;
    userName: string;
};

const CODE_LENGTH = 6;

export default function AccessConfirmation({ accessCode, userName }: Props) {
    const { data, setData, post, processing, errors, clearErrors } = useForm({
        code: '',
    });
    const [clock, setClock] = useState('--:--:--');
    const [slots, setSlots] = useState<string[]>(Array(CODE_LENGTH).fill(''));
    const [isGateOpen, setIsGateOpen] = useState(false);
    const [isCodeVisible, setIsCodeVisible] = useState(true);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [clipboardMessage, setClipboardMessage] = useState('');
    const slotRefs = useRef<Array<HTMLInputElement | null>>([]);
    const hasSubmitted = useRef(false);
    const postRef = useRef(post);

    useEffect(() => {
        postRef.current = post;
    }, [post]);

    useEffect(() => {
        const updateClock = () => {
            setClock(
                new Intl.DateTimeFormat('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false,
                })
                    .format(new Date())
                    .replace(/\./g, ':'),
            );
        };

        updateClock();
        const timer = window.setInterval(updateClock, 1000);

        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (countdown === null) {
            return;
        }

        if (countdown === 0) {
            if (!hasSubmitted.current) {
                hasSubmitted.current = true;
                postRef.current('/director/access/confirm', {
                    preserveScroll: true,
                    onError: () => {
                        hasSubmitted.current = false;
                        setCountdown(null);
                        setIsGateOpen(true);
                    },
                });
            }

            return;
        }

        const timer = window.setTimeout(() => {
            setCountdown((remaining) =>
                remaining === null ? null : remaining - 1,
            );
        }, 1000);

        return () => window.clearTimeout(timer);
    }, [countdown]);

    const initials = userName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();

    function updateSlots(nextSlots: string[]) {
        setSlots(nextSlots);
        setData('code', nextSlots.join(''));
        clearErrors('code');
    }

    function handleSlotChange(index: number, value: string) {
        const character = value
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase()
            .slice(-1);
        const nextSlots = [...slots];
        nextSlots[index] = character;
        updateSlots(nextSlots);

        if (character && index < CODE_LENGTH - 1) {
            slotRefs.current[index + 1]?.focus();
        }
    }

    function handleSlotKeyDown(
        event: KeyboardEvent<HTMLInputElement>,
        index: number,
    ) {
        if (
            event.key === 'Backspace' &&
            !slots[index] &&
            index > 0
        ) {
            const nextSlots = [...slots];
            nextSlots[index - 1] = '';
            updateSlots(nextSlots);
            slotRefs.current[index - 1]?.focus();
            event.preventDefault();
        } else if (event.key === 'ArrowLeft' && index > 0) {
            slotRefs.current[index - 1]?.focus();
            event.preventDefault();
        } else if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
            slotRefs.current[index + 1]?.focus();
            event.preventDefault();
        } else if (event.key === 'Escape' && countdown === null) {
            setIsGateOpen(false);
        }
    }

    function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
        event.preventDefault();
        const pastedCode = event.clipboardData
            .getData('text')
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase()
            .slice(0, CODE_LENGTH);

        if (!pastedCode) {
            return;
        }

        const nextSlots = Array(CODE_LENGTH).fill('');
        pastedCode.split('').forEach((character, index) => {
            nextSlots[index] = character;
        });
        updateSlots(nextSlots);
        slotRefs.current[Math.min(pastedCode.length, CODE_LENGTH - 1)]?.focus();
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (processing || countdown !== null) {
            return;
        }

        const enteredCode = slots.join('').toUpperCase();

        if (enteredCode.length !== CODE_LENGTH) {
            return;
        }

        setData('code', enteredCode);

        if (enteredCode !== accessCode.trim().toUpperCase()) {
            post('/director/access/confirm', {
                preserveScroll: true,
            });

            return;
        }

        hasSubmitted.current = false;
        setCountdown(3);
    }

    async function copyAccessCode() {
        if (!navigator.clipboard) {
            setClipboardMessage('Clipboard tidak tersedia');

            return;
        }

        try {
            await navigator.clipboard.writeText(accessCode);
            setClipboardMessage('Tersalin');
        } catch {
            setClipboardMessage('Tidak dapat menyalin');
        }
    }

    async function pasteAccessCode() {
        if (!navigator.clipboard) {
            setClipboardMessage('Clipboard tidak tersedia');

            return;
        }

        try {
            const pastedCode = (await navigator.clipboard.readText())
                .replace(/[^a-zA-Z0-9]/g, '')
                .toUpperCase()
                .slice(0, CODE_LENGTH);

            if (!pastedCode) {
                setClipboardMessage('Clipboard kosong');

                return;
            }

            const nextSlots = Array(CODE_LENGTH).fill('');
            pastedCode.split('').forEach((character, index) => {
                nextSlots[index] = character;
            });
            updateSlots(nextSlots);
            slotRefs.current[Math.min(pastedCode.length, CODE_LENGTH - 1)]?.focus();
            setClipboardMessage('');
        } catch {
            setClipboardMessage('Izin clipboard ditolak');
        }
    }

    function closeGate() {
        if (countdown !== null || processing) {
            return;
        }

        setIsGateOpen(false);
        updateSlots(Array(CODE_LENGTH).fill(''));
    }

    const isRedirecting = countdown !== null || processing;
    const isCurtainCovering = countdown !== null && countdown <= 1;

    return (
        <>
            <Head title="Konfirmasi Akses — AI Virtual Office">
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link
                    rel="preconnect"
                    href="https://fonts.gstatic.com"
                    crossOrigin="anonymous"
                />
                <link
                    href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
                    rel="stylesheet"
                />
            </Head>

            <div className="director-gate min-h-screen bg-[#F4F3EF] text-[#141413]">
                <div className="director-gate__grid" aria-hidden="true" />

                <header className="relative z-10 flex h-16 items-center justify-between border-b border-[#D9D6CE] bg-[#F4F3EF]/90 px-5 backdrop-blur sm:px-8">
                    <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
                        <span
                            className="h-1.5 w-1.5 rounded-full bg-[#D95D39]"
                            aria-hidden="true"
                        />
                        AI Virtual Office
                    </div>
                    <div
                        className="rounded-full border border-[#D9D6CE] bg-[#FBFAF8] px-3 py-1.5 font-mono text-[11px]"
                        aria-label="Waktu Indonesia Barat"
                    >
                        WIB {clock}
                    </div>
                </header>

                <main className="relative z-10 flex min-h-[calc(100vh-129px)] items-center justify-center px-5 py-12 sm:px-8">
                    <section className="director-gate__card w-full max-w-lg rounded-2xl border border-[#D9D6CE] bg-[#FBFAF8] p-7 shadow-[0_24px_70px_-38px_rgba(20,20,19,0.35)] sm:p-10">
                        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#1F5E43]/15 bg-[#1F5E43]/[0.06] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#1F5E43]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#1F5E43]" />
                            Login berhasil
                        </div>

                        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                            Sesi akun aktif
                        </h1>
                        <p className="mt-3 max-w-md text-sm leading-6 text-[#6E6D68]">
                            Halo, {userName}. Autentikasi awal selesai.
                            Konfirmasi kode akses untuk membuka ruang kerja
                            Director.
                        </p>

                        <div className="my-7 flex items-center justify-between border-y border-[#D9D6CE] py-4 text-sm">
                            <span className="text-[#6E6D68]">Ruang tujuan</span>
                            <span className="font-mono text-xs">/director</span>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setIsGateOpen(true);
                                window.setTimeout(
                                    () => slotRefs.current[0]?.focus(),
                                    100,
                                );
                            }}
                            className="w-full rounded-lg bg-[#141413] px-4 py-3 text-sm font-medium text-[#FBFAF8] transition hover:-translate-y-0.5 hover:bg-[#30302D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
                        >
                            Masukkan Kode Akses Director
                        </button>
                    </section>
                </main>

                <footer className="relative z-10 flex flex-col items-center justify-between gap-2 border-t border-[#D9D6CE] px-5 py-5 text-[10px] text-[#6E6D68] sm:flex-row sm:px-8">
                    <span>AI Virtual Office</span>
                    <span className="font-mono tracking-wider">
                        PRIVATE WORKSPACE · SECURE SESSION
                    </span>
                </footer>

                {isGateOpen && (
                    <div
                        className="director-gate__scrim fixed inset-0 z-40 flex items-center justify-center overflow-y-auto p-4 sm:p-6"
                        role="presentation"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget) {
                                closeGate();
                            }
                        }}
                    >
                        <section
                            className="director-gate__modal relative my-auto w-full max-w-lg rounded-2xl border border-[#D9D6CE] bg-[#FBFAF8] p-6 shadow-[0_30px_90px_-28px_rgba(20,20,19,0.48)] sm:p-8"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="gate-title"
                            aria-describedby="gate-description"
                        >
                            <div className="mb-6 flex items-center justify-between gap-3">
                                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D95D39]">
                                    Akses Terbatas
                                </span>
                                <button
                                    type="button"
                                    onClick={closeGate}
                                    disabled={isRedirecting}
                                    className="rounded-md px-2 py-1 text-xs text-[#6E6D68] transition hover:text-[#141413] disabled:opacity-50"
                                    aria-label="Tutup konfirmasi akses"
                                >
                                    Tutup
                                </button>
                            </div>

                            <div className="mb-6 rounded-xl border border-[#D9D6CE] bg-white p-4 sm:p-5">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#141413] font-mono text-sm text-white">
                                        {initials || 'AV'}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold">
                                            {userName}
                                        </p>
                                        <p className="text-xs text-[#6E6D68]">
                                            AI Virtual Office Member
                                        </p>
                                    </div>
                                    <span className="shrink-0 font-mono text-[10px] text-[#6E6D68]">
                                        ID ·{' '}
                                        {isCodeVisible
                                            ? accessCode
                                            : '••••••'}
                                    </span>
                                </div>
                                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#EEEDE8] pt-3">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setIsCodeVisible((visible) => !visible)
                                        }
                                        className="font-mono text-[10px] text-[#6E6D68] transition hover:text-[#141413]"
                                    >
                                        {isCodeVisible
                                            ? 'Sembunyikan kode'
                                            : 'Tampilkan kode'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={copyAccessCode}
                                        className="font-mono text-[10px] text-[#6E6D68] transition hover:text-[#141413]"
                                    >
                                        Salin kode
                                    </button>
                                    <button
                                        type="button"
                                        onClick={pasteAccessCode}
                                        className="font-mono text-[10px] text-[#6E6D68] transition hover:text-[#141413]"
                                    >
                                        Tempel kode
                                    </button>
                                    {clipboardMessage && (
                                        <span
                                            className="font-mono text-[10px] text-[#1F5E43]"
                                            role="status"
                                            aria-live="polite"
                                        >
                                            {clipboardMessage}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <h2
                                id="gate-title"
                                className="text-2xl font-semibold tracking-tight"
                            >
                                Kode Akses Director
                            </h2>
                            <p
                                id="gate-description"
                                className="mt-2 text-sm leading-6 text-[#6E6D68]"
                            >
                                Masukkan ulang 6 karakter pada pass untuk
                                melanjutkan ke <span className="font-mono">/director</span>.
                            </p>

                            <form onSubmit={submit} className="mt-6">
                                <div
                                    className="grid grid-cols-6 gap-2 sm:gap-3"
                                    role="group"
                                    aria-label="Enam karakter kode akses Director"
                                >
                                    {slots.map((value, index) => (
                                        <input
                                            key={index}
                                            ref={(element) => {
                                                slotRefs.current[index] = element;
                                            }}
                                            type="text"
                                            value={value}
                                            maxLength={1}
                                            inputMode="text"
                                            autoComplete={
                                                index === 0
                                                    ? 'one-time-code'
                                                    : 'off'
                                            }
                                            autoFocus={index === 0}
                                            aria-label={`Karakter ${index + 1}`}
                                            disabled={isRedirecting}
                                            onChange={(event) =>
                                                handleSlotChange(
                                                    index,
                                                    event.target.value,
                                                )
                                            }
                                            onKeyDown={(event) =>
                                                handleSlotKeyDown(event, index)
                                            }
                                            onPaste={handlePaste}
                                            className="director-gate__slot h-12 min-w-0 rounded-lg text-center font-mono text-lg uppercase outline-none disabled:opacity-60"
                                        />
                                    ))}
                                </div>

                                <div
                                    className="mt-3 min-h-5 text-xs"
                                    aria-live="polite"
                                >
                                    {countdown !== null ? (
                                        <p className="text-[#1F5E43]">
                                            Kode cocok. Mengirim konfirmasi
                                            dalam {countdown} detik...
                                        </p>
                                    ) : errors.code ? (
                                        <p className="text-red-700">
                                            {errors.code}
                                        </p>
                                    ) : (
                                        <p className="text-[#6E6D68]">
                                            {data.code.length}/{CODE_LENGTH}{' '}
                                            karakter
                                        </p>
                                    )}
                                </div>

                                <div className="director-gate__progress mt-1 h-1 overflow-hidden rounded-full bg-[#EEEDE8]">
                                    <div
                                        className="director-gate__progress-fill h-full bg-[#1F5E43]"
                                        style={{
                                            transform: `scaleX(${
                                                countdown === null
                                                    ? 0
                                                    : (3 - countdown) / 3
                                            })`,
                                        }}
                                    />
                                </div>

                                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                                    <button
                                        type="button"
                                        onClick={closeGate}
                                        disabled={isRedirecting}
                                        className="rounded-lg border border-[#D9D6CE] px-4 py-3 text-sm text-[#6E6D68] transition hover:bg-[#EEEDE8] disabled:opacity-50 sm:py-2.5"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={
                                            processing ||
                                            countdown !== null ||
                                            data.code.length !== CODE_LENGTH
                                        }
                                        className="rounded-lg bg-[#141413] px-5 py-3 text-sm font-medium text-[#FBFAF8] transition hover:bg-[#30302D] disabled:cursor-wait disabled:opacity-50 sm:py-2.5"
                                    >
                                        {processing
                                            ? 'Memverifikasi...'
                                            : countdown !== null
                                              ? `Menuju /director (${countdown})`
                                              : 'Verifikasi & Masuk'}
                                    </button>
                                </div>
                            </form>
                        </section>
                    </div>
                )}
            </div>

            <div
                className={`director-gate__curtain director-gate__curtain--accent ${isCurtainCovering ? 'is-covering' : ''}`}
                aria-hidden="true"
            />
            <div
                className={`director-gate__curtain director-gate__curtain--ink ${isCurtainCovering ? 'is-covering' : ''}`}
                aria-hidden="true"
            >
                <span className="director-gate__curtain-label">
                    Membuka /director
                </span>
            </div>

            <style>{`
                .director-gate {
                    font-family: Inter, system-ui, sans-serif;
                    -webkit-font-smoothing: antialiased;
                }
                .director-gate__grid {
                    position: fixed;
                    inset: 0;
                    pointer-events: none;
                    background-image:
                        linear-gradient(to right, rgba(20, 20, 19, .024) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(20, 20, 19, .024) 1px, transparent 1px);
                    background-size: 64px 64px;
                }
                .director-gate__card {
                    animation: director-card-in .56s cubic-bezier(.22, 1, .36, 1) both;
                }
                .director-gate__scrim {
                    background: rgba(20, 20, 19, .46);
                    backdrop-filter: blur(5px);
                    animation: director-scrim-in .24s ease both;
                }
                .director-gate__modal {
                    animation: director-modal-in .42s cubic-bezier(.22, 1, .36, 1) both;
                }
                .director-gate__slot {
                    border: 1px solid #d9d6ce;
                    background: #eeede8;
                    transition: background-color .2s, border-color .2s, box-shadow .2s;
                }
                .director-gate__slot:focus {
                    border-color: #141413;
                    background: #fbfaf8;
                    box-shadow: 0 0 0 4px rgba(20, 20, 19, .07);
                }
                .director-gate__progress-fill {
                    width: 100%;
                    transform-origin: left;
                    transition: transform 1s linear;
                }
                .director-gate__curtain {
                    position: fixed;
                    inset: 0;
                    z-index: 60;
                    pointer-events: none;
                    transform: translateY(100%);
                    transition: transform .62s cubic-bezier(.22, 1, .36, 1);
                }
                .director-gate__curtain--accent {
                    z-index: 60;
                    background: #d95d39;
                    transition-duration: .58s;
                }
                .director-gate__curtain--ink {
                    z-index: 61;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #141413;
                    transition-delay: .06s;
                }
                .director-gate__curtain.is-covering {
                    transform: translateY(0);
                }
                .director-gate__curtain-label {
                    color: #fbfaf8;
                    font-family: "JetBrains Mono", monospace;
                    font-size: 12px;
                    letter-spacing: .14em;
                    opacity: 0;
                    text-transform: uppercase;
                    transition: opacity .25s ease .2s;
                }
                .director-gate__curtain--ink.is-covering .director-gate__curtain-label {
                    opacity: .94;
                }
                @keyframes director-card-in {
                    from { opacity: 0; transform: translateY(14px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                @keyframes director-scrim-in {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes director-modal-in {
                    from { opacity: 0; transform: translateY(14px) scale(.975); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                @media (prefers-reduced-motion: reduce) {
                    .director-gate__card,
                    .director-gate__scrim,
                    .director-gate__modal {
                        animation-duration: .01ms;
                    }
                    .director-gate__curtain,
                    .director-gate__progress-fill {
                        transition-duration: .01ms;
                    }
                }
            `}</style>
        </>
    );
}
