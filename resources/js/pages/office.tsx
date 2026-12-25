import { Head } from '@inertiajs/react';
import { OfficeCanvas } from '../components/office-canvas';

const ROLES = [
    'Manager',
    'Researcher',
    'Developer',
    'Designer',
    'Analyst',
    'QA Tester',
    'Secretary',
] as const;

export default function Office() {
    return (
        <>
            <Head title="AI Virtual Office" />
            <main className="min-h-screen bg-[#f2e8cf] p-4 text-[#2e3047] sm:p-6">
                <div className="mx-auto flex max-w-6xl flex-col gap-4">
                    <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2e3047]/15 bg-white/80 px-4 py-3">
                        <div>
                            <h1 className="text-lg font-semibold tracking-tight">
                                AI Virtual Office
                            </h1>
                            <p className="text-xs text-[#2e3047]/75">
                                Milestone M2 — Visual kantor 2D pixel art (32x20
                                tile, 16px)
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {ROLES.map((role) => (
                                <span
                                    key={role}
                                    className="rounded-md bg-[#2e3047] px-2 py-0.5 text-[11px] font-medium text-[#f2e8cf]"
                                >
                                    {role}
                                </span>
                            ))}
                        </div>
                    </header>

                    <section className="h-[72vh] min-h-[500px] w-full">
                        <OfficeCanvas />
                    </section>
                </div>
            </main>
        </>
    );
}
