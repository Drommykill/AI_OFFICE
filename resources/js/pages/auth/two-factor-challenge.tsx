import { Head, useForm } from '@inertiajs/react';
import { useState } from 'react';

type ChallengeMode = 'code' | 'recovery';

export default function TwoFactorChallenge() {
    const [mode, setMode] = useState<ChallengeMode>('code');
    const { data, setData, post, processing, errors } = useForm({
        code: '',
        recovery_code: '',
    });

    function submit(event: React.FormEvent) {
        event.preventDefault();
        post('/two-factor-challenge');
    }

    function changeMode(nextMode: ChallengeMode) {
        setMode(nextMode);
        setData({
            code: '',
            recovery_code: '',
        });
    }

    const value = mode === 'code' ? data.code : data.recovery_code;

    return (
        <>
            <Head title="Verifikasi dua langkah — AI Virtual Office" />
            <main className="editorial-grid flex min-h-screen items-center justify-center bg-[#F4F3EF] px-5 py-10 text-[#141413]">
                <section className="w-full max-w-md rounded-2xl border border-black/10 bg-[#FAF9F6] p-6 shadow-[0_18px_40px_-18px_rgba(20,20,19,0.1)] sm:p-8">
                    <p className="font-mono text-[10px] uppercase tracking-[.18em] text-[#D95D39]">
                        Keamanan akun
                    </p>
                    <h1 className="mt-3 font-serif text-[34px] leading-tight tracking-tight">
                        Verifikasi dua langkah
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-[#72706A]">
                        {mode === 'code'
                            ? 'Masukkan kode dari aplikasi autentikator untuk menyelesaikan login.'
                            : 'Masukkan salah satu recovery code yang belum pernah digunakan.'}
                    </p>

                    <form onSubmit={submit} className="mt-6 space-y-4">
                        <div>
                            <label
                                htmlFor="two-factor-code"
                                className="mb-1.5 block text-xs font-medium"
                            >
                                {mode === 'code'
                                    ? 'Kode autentikator'
                                    : 'Recovery code'}
                            </label>
                            <input
                                id="two-factor-code"
                                type="text"
                                inputMode={mode === 'code' ? 'numeric' : 'text'}
                                autoComplete={
                                    mode === 'code' ? 'one-time-code' : 'off'
                                }
                                autoFocus
                                required
                                maxLength={mode === 'code' ? 6 : undefined}
                                value={value}
                                onChange={(event) =>
                                    setData(
                                        mode === 'code'
                                            ? 'code'
                                            : 'recovery_code',
                                        event.target.value.trim(),
                                    )
                                }
                                className="h-12 w-full rounded-lg border border-black/10 bg-[#ECEAE4] px-3 text-center font-mono text-sm tracking-[.2em] outline-none focus:border-[#141413] focus:bg-[#FAF9F6]"
                            />
                            {(errors.code || errors.recovery_code) && (
                                <p
                                    role="alert"
                                    className="mt-1.5 text-xs text-red-600"
                                >
                                    Kode tidak valid. Silakan coba lagi.
                                </p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={processing || value.length === 0}
                            className="h-11 w-full rounded-lg bg-[#141413] px-4 text-sm font-medium text-[#FAF9F6] transition hover:bg-[#30302D] disabled:cursor-wait disabled:opacity-50"
                        >
                            {processing ? 'Memverifikasi…' : 'Verifikasi dan masuk'}
                        </button>
                    </form>

                    <button
                        type="button"
                        onClick={() =>
                            changeMode(mode === 'code' ? 'recovery' : 'code')
                        }
                        className="mt-4 w-full text-center text-xs text-[#72706A] underline underline-offset-4 transition hover:text-[#141413]"
                    >
                        {mode === 'code'
                            ? 'Gunakan recovery code'
                            : 'Gunakan kode autentikator'}
                    </button>
                </section>
            </main>
        </>
    );
}
