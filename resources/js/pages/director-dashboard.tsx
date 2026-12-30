import { Head } from '@inertiajs/react';
import { OfficeCanvas } from '../components/office-canvas';
import { DirectorLayout } from '../layouts/director-layout';

const employeeRoles = [
    'Manager',
    'Researcher',
    'Developer',
    'Designer',
    'Analyst',
    'QA Tester',
    'Secretary',
];

const demoActivity = [
    {
        time: '09:42',
        title: 'Manager assigned a research brief',
        detail: 'Priority task created for Researcher',
    },
    {
        time: '09:28',
        title: 'Developer completed UI implementation',
        detail: 'Build status is ready for review',
    },
    {
        time: '09:10',
        title: 'QA Tester opened a defect report',
        detail: 'Office preview needs visual verification',
    },
];

export default function DirectorDashboard() {
    return (
        <>
            <Head title="Director Dashboard" />
            <DirectorLayout>
                <section className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="mb-1 text-xs font-medium tracking-[0.16em] text-cyan-400 uppercase">
                            Director overview
                        </p>
                        <h1 className="text-2xl font-semibold text-slate-100 sm:text-3xl">
                            Good morning, Director
                        </h1>
                    </div>
                    <p className="text-sm text-slate-500">
                        Demo workspace data
                    </p>
                </section>

                <section className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 p-6">
                        <p className="text-xs font-medium text-slate-500">
                            Demo AI Employees
                        </p>
                        <div className="mt-3 flex items-end justify-between">
                            <p className="text-3xl font-semibold text-slate-100">
                                7
                            </p>
                            <p className="text-xs font-medium text-emerald-400">
                                Sample roster
                            </p>
                        </div>
                    </article>

                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 p-6">
                        <p className="text-xs font-medium text-slate-500">
                            Demo Tasks Today
                        </p>
                        <div className="mt-3 flex items-end justify-between">
                            <p className="text-3xl font-semibold text-slate-100">
                                12
                            </p>
                            <p className="text-xs font-medium text-cyan-400">
                                4 sample tasks in progress
                            </p>
                        </div>
                    </article>

                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 p-6">
                        <p className="text-xs font-medium text-slate-500">
                            Demo Completion
                        </p>
                        <div className="mt-3 flex items-end justify-between">
                            <p className="text-3xl font-semibold text-slate-100">
                                68%
                            </p>
                            <p className="text-xs font-medium text-emerald-400">
                                Sample statistic
                            </p>
                        </div>
                    </article>

                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 p-6">
                        <p className="text-xs font-medium text-slate-500">
                            Office Status
                        </p>
                        <div className="mt-3 flex items-end justify-between">
                            <p className="text-lg font-semibold text-slate-100">
                                Preview
                            </p>
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]" />
                        </div>
                    </article>
                </section>

                <section className="grid gap-8 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.45fr)]">
                    <article className="min-w-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/80">
                        <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-4">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-100">
                                    Virtual Office Preview
                                </h2>
                                <p className="mt-1 text-xs text-slate-500">
                                    Interactive 2D workspace preview
                                </p>
                            </div>
                            <a
                                href="/office"
                                className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
                            >
                                Open Office
                            </a>
                        </div>
                        <div className="h-[420px] min-h-[420px] p-3 sm:h-[500px] sm:min-h-[500px]">
                            <OfficeCanvas />
                        </div>
                    </article>

                    <div className="grid content-start gap-8">
                        <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80">
                            <div className="border-b border-slate-700/70 px-5 py-4">
                                <h2 className="text-sm font-semibold text-slate-100">
                                    AI Employees
                                </h2>
                                <p className="mt-1 text-xs text-slate-500">
                                    Demo team roster
                                </p>
                            </div>
                            <div className="divide-y divide-slate-800/80">
                                {employeeRoles.map((role) => (
                                    <div
                                        key={role}
                                        className="flex items-center gap-3 px-5 py-3"
                                    >
                                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-slate-800 text-[10px] font-semibold text-cyan-300">
                                            {role
                                                .split(' ')
                                                .map((part) => part[0])
                                                .join('')}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm text-slate-200">
                                                {role}
                                            </p>
                                        </div>
                                        <span className="flex items-center gap-1.5 text-xs text-slate-500">
                                            <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                                            Planned
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </article>

                        <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80">
                            <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-4">
                                <div>
                                    <h2 className="text-sm font-semibold text-slate-100">
                                        Recent Activity
                                    </h2>
                                    <p className="mt-1 text-xs text-slate-500">
                                        Demo events
                                    </p>
                                </div>
                            </div>
                            <div className="divide-y divide-slate-800/80">
                                {demoActivity.map((activity) => (
                                    <div
                                        key={`${activity.time}-${activity.title}`}
                                        className="px-5 py-4"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <p className="text-sm leading-5 text-slate-300">
                                                {activity.title}
                                            </p>
                                            <time className="shrink-0 text-[11px] text-slate-600">
                                                {activity.time}
                                            </time>
                                        </div>
                                        <p className="mt-1 text-xs text-slate-500">
                                            {activity.detail}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </article>
                    </div>
                </section>

                <section className="mt-8 grid gap-5 sm:grid-cols-3">
                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 px-5 py-4">
                        <p className="text-xs text-slate-500">
                            Demo In Progress
                        </p>
                        <p className="mt-2 text-xl font-semibold text-cyan-300">
                            4
                        </p>
                    </article>
                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 px-5 py-4">
                        <p className="text-xs text-slate-500">
                            Demo Pending Review
                        </p>
                        <p className="mt-2 text-xl font-semibold text-amber-300">
                            3
                        </p>
                    </article>
                    <article className="rounded-2xl border border-slate-700/70 bg-slate-900/80 px-5 py-4">
                        <p className="text-xs text-slate-500">
                            Demo Completed Today
                        </p>
                        <p className="mt-2 text-xl font-semibold text-emerald-400">
                            5
                        </p>
                    </article>
                </section>
            </DirectorLayout>
        </>
    );
}
