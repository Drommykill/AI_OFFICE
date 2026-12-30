import { Head, Link, useForm } from '@inertiajs/react';

export default function Register() {
    const { data, setData, post, processing, errors } = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    function submit(e: React.FormEvent) {
        e.preventDefault();
        post('/register');
    }

    return (
        <>
            <Head title="Register" />
            <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
                <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-8">
                    <div>
                        <h1 className="text-3xl font-bold">Buat Akun</h1>
                        <p className="mt-2 text-slate-400">Mulai gunakan AI Virtual Office</p>
                    </div>

                    <div>
                        <label className="mb-2 block text-sm">Nama</label>
                        <input value={data.name} onChange={e => setData('name', e.target.value)} required className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3" />
                        {errors.name && <p className="mt-1 text-sm text-red-400">{errors.name}</p>}
                    </div>

                    <div>
                        <label className="mb-2 block text-sm">Email</label>
                        <input type="email" value={data.email} onChange={e => setData('email', e.target.value)} required className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3" />
                        {errors.email && <p className="mt-1 text-sm text-red-400">{errors.email}</p>}
                    </div>

                    <div>
                        <label className="mb-2 block text-sm">Password</label>
                        <input type="password" value={data.password} onChange={e => setData('password', e.target.value)} required minLength={8} className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3" />
                        {errors.password && <p className="mt-1 text-sm text-red-400">{errors.password}</p>}
                    </div>

                    <div>
                        <label className="mb-2 block text-sm">Konfirmasi Password</label>
                        <input type="password" value={data.password_confirmation} onChange={e => setData('password_confirmation', e.target.value)} required className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3" />
                    </div>

                    <button disabled={processing} className="w-full rounded-lg bg-blue-600 p-3 font-semibold hover:bg-blue-500 disabled:opacity-50">
                        {processing ? 'Memproses...' : 'Daftar'}
                    </button>

                    <p className="text-center text-sm text-slate-400">
                        Sudah punya akun? <Link href="/login" className="text-blue-400">Login</Link>
                    </p>
                </form>
            </main>
        </>
    );
}
