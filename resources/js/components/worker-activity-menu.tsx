import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';
import { startVisibilityAwarePolling } from '../lib/visibility-aware-polling';
import type {
    WorkerActivitySnapshot,
    WorkerSnapshot,
    WorkerStatus,
    WorkerWorkPlanSnapshot,
} from '../lib/worker-activity';

const workerStatusLabels: Record<WorkerStatus, string> = {
    idle: 'Siap',
    queued: 'Antrean',
    waiting: 'Menunggu prasyarat',
    thinking: 'Berpikir',
    working: 'Mengerjakan',
    blocked: 'Terhambat',
    failed: 'Perlu dicek',
};

function formatDuration(seconds: number | null): string {
    if (seconds === null) {
        return 'Belum tercatat';
    }

    if (seconds < 60) {
        return `${seconds} dtk`;
    }

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return remainingSeconds === 0
        ? `${minutes} mnt`
        : `${minutes} mnt ${remainingSeconds} dtk`;
}

function formatTimestamp(value: string | null): string {
    if (value === null) {
        return 'Belum mulai';
    }

    return new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(value));
}

function statusStyle(status: WorkerStatus): string {
    if (status === 'thinking' || status === 'working') {
        return 'bg-[#e7f3e8] text-[#3d7754]';
    }

    if (status === 'failed' || status === 'blocked') {
        return 'bg-[#fbe9e6] text-[#a34c43]';
    }

    if (status === 'queued' || status === 'waiting') {
        return 'bg-[#fff3dd] text-[#92703a]';
    }

    return 'bg-[#edf1ed] text-[#62716a]';
}

function WorkerCard({ worker }: { worker: WorkerSnapshot }) {
    const estimateLabel =
        worker.eta_basis === 'history'
            ? 'perkiraan dari histori'
            : 'perkiraan awal';

    return (
        <article className="rounded-2xl border border-white/70 bg-white/70 p-3.5 shadow-[0_8px_24px_-22px_rgba(27,52,54,0.35)] backdrop-blur-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf4ee] text-xs font-bold tracking-wide text-[#416857]">
                        {worker.role.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-[#2b4140]">
                            {worker.name}
                        </h3>
                        <p className="truncate text-[10px] text-[#85918a]">
                            {worker.model}
                        </p>
                    </div>
                </div>
                <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle(worker.status)}`}
                >
                    {workerStatusLabels[worker.status]}
                </span>
            </div>
            <p className="mt-3 min-h-5 truncate text-xs text-[#60716a]">
                {worker.focus ?? 'Tidak ada pekerjaan aktif'}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#89958e]">
                {worker.status === 'thinking' || worker.status === 'working' ? (
                    <>
                        <span>
                            Mulai {formatTimestamp(worker.started_at)} ·
                            berjalan {formatDuration(worker.elapsed_seconds)}
                        </span>
                        <span>
                            Sisa ~{formatDuration(worker.eta_seconds)} (
                            {estimateLabel})
                        </span>
                    </>
                ) : worker.status === 'queued' ||
                  worker.status === 'waiting' ? (
                    <span>
                        {worker.status === 'waiting'
                            ? 'Menunggu prasyarat task'
                            : `Menunggu ${formatDuration(worker.queue_wait_seconds)} · antrean ${worker.queue ?? 'aktif'} · ETA belum tersedia`}
                    </span>
                ) : worker.status === 'failed' ? (
                    <span>
                        {worker.error_type ?? 'Periksa detail tugas terakhir'}
                    </span>
                ) : (
                    <span>{worker.queue ?? 'Tidak ada antrean aktif'}</span>
                )}
            </div>
            {worker.last_reply_duration_seconds !== null && (
                <p className="mt-2 text-[10px] text-[#687970]">
                    Balasan terakhir:{' '}
                    {formatDuration(worker.last_reply_duration_seconds)}
                    {worker.last_reply_duration_kind === 'ai'
                        ? ' (waktu model)'
                        : ' (dari pesan dikirim hingga dibalas)'}
                </p>
            )}
        </article>
    );
}

function WorkPlanCard({ plan }: { plan: WorkerWorkPlanSnapshot }) {
    const progress =
        plan.progress.total === 0
            ? 0
            : Math.round((plan.progress.completed / plan.progress.total) * 100);

    return (
        <article className="rounded-2xl border border-white/70 bg-white/70 p-4 backdrop-blur-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="line-clamp-2 text-sm font-semibold text-[#2b4140]">
                        {plan.objective}
                    </h3>
                    <p className="mt-1 text-[10px] text-[#87938c]">
                        Work plan #{plan.id} · {plan.status}
                    </p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-[#507762]">
                    {plan.progress.completed}/{plan.progress.total}
                </span>
            </div>
            <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#edf1ed]"
                role="progressbar"
                aria-label={`Progres ${plan.objective}`}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <div
                    className="h-full rounded-full bg-[#6c9c7d] transition-[width] duration-500"
                    style={{ width: `${progress}%` }}
                />
            </div>
            <ul className="mt-3 space-y-2.5">
                {plan.tasks.map((task) => (
                    <li
                        key={task.id}
                        className="border-t border-[#eef1ed] pt-2.5 first:border-0 first:pt-0"
                    >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <span className="text-xs font-medium text-[#52645c]">
                                {task.title}
                            </span>
                            <span className="text-[10px] text-[#89958e]">
                                {task.assigned_agent} · {task.status}
                                {task.status === 'completed' &&
                                task.duration_seconds !== null
                                    ? ` · ${formatDuration(task.duration_seconds)} ${task.duration_kind === 'ai' ? '(AI)' : '(total, termasuk antrean)'}`
                                    : task.status === 'completed'
                                      ? ' · durasi belum tercatat'
                                      : ''}
                            </span>
                        </div>
                        {task.summary !== null && (
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#7b8981]">
                                {task.summary}
                            </p>
                        )}
                        {task.files.length > 0 && (
                            <p className="mt-1.5 text-[10px] font-medium break-all text-[#527966]">
                                File: {task.files.join(', ')}
                            </p>
                        )}
                        {task.error_message !== null && (
                            <p className="mt-1 text-[10px] text-[#a34c43]">
                                {task.error_message}
                            </p>
                        )}
                    </li>
                ))}
            </ul>
        </article>
    );
}

export function WorkerActivityMenu({
    mode = 'drawer',
}: {
    mode?: 'drawer' | 'page';
}) {
    const isPage = mode === 'page';
    const [isOpen, setIsOpen] = useState(isPage);
    const [isMounted, setIsMounted] = useState(isPage);
    const [isVisible, setIsVisible] = useState(isPage);
    const [snapshot, setSnapshot] = useState<WorkerActivitySnapshot | null>(
        null,
    );
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        let isMountedEffect = true;

        if (!isOpen) {
            return () => {
                isMountedEffect = false;
            };
        }

        const refresh = async () => {
            setIsLoading(true);

            try {
                const response =
                    await atlasChatRequest<WorkerActivitySnapshot>(
                        '/worker-activity',
                    );

                if (isMountedEffect) {
                    setSnapshot(response.data);
                    setError(null);
                }
            } catch (requestError: unknown) {
                if (isMountedEffect) {
                    setError(getAtlasChatErrorMessage(requestError));
                }
            } finally {
                if (isMountedEffect) {
                    setIsLoading(false);
                }
            }
        };

        const stopPolling = startVisibilityAwarePolling(
            refresh,
            15000,
            (requestError) => {
                if (isMountedEffect) {
                    setError(getAtlasChatErrorMessage(requestError));
                }
            },
        );

        return () => {
            isMountedEffect = false;
            stopPolling();
        };
    }, [isOpen, refreshKey]);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        let animationFrame: number | undefined;

        if (isOpen) {
            animationFrame = requestAnimationFrame(() => {
                setIsMounted(true);
                animationFrame = requestAnimationFrame(() =>
                    setIsVisible(true),
                );
            });
        } else {
            animationFrame = requestAnimationFrame(() => setIsVisible(false));
            timer = setTimeout(() => setIsMounted(false), 220);
        }

        return () => {
            clearTimeout(timer);

            if (animationFrame !== undefined) {
                cancelAnimationFrame(animationFrame);
            }
        };
    }, [isOpen]);

    const workers = snapshot === null ? [] : Object.values(snapshot.workers);
    const activityPanel = (
        <div
            className={
                isPage
                    ? 'w-full'
                    : `fixed inset-0 z-[100] flex items-center justify-center bg-[#142320]/30 p-2 backdrop-blur-sm transition-opacity duration-200 sm:p-6 ${isVisible ? 'opacity-100' : 'opacity-0'}`
            }
            onClick={isPage ? undefined : () => setIsOpen(false)}
        >
            {!isPage && (
                <button
                    type="button"
                    aria-label="Tutup aktivitas AI"
                    className="absolute inset-0 h-full w-full cursor-default"
                    onClick={() => setIsOpen(false)}
                />
            )}
            <aside
                id="worker-activity-dialog"
                role={isPage ? undefined : 'dialog'}
                aria-modal={isPage ? undefined : true}
                aria-labelledby="worker-activity-title"
                className={
                    isPage
                        ? 'flex h-[min(78vh,900px)] min-h-[480px] w-full flex-col overflow-hidden rounded-2xl border border-[#e4e9e2] bg-[#f7f8f4] shadow-[0_20px_60px_-40px_rgba(10,25,21,0.4)]'
                        : `relative z-10 flex h-[min(88vh,820px)] w-[min(390px,calc(100vw-1rem))] flex-col overflow-hidden rounded-[38px] border-[6px] border-[#29443e] bg-[#f7f8f4]/90 shadow-[0_24px_80px_-28px_rgba(10,25,21,0.52)] backdrop-blur-2xl transition-[transform,opacity] duration-300 ease-out ${isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`
                }
                onClick={
                    isPage ? undefined : (event) => event.stopPropagation()
                }
            >
                {!isPage && (
                    <div className="relative flex h-8 shrink-0 items-center justify-between bg-[#29443e] px-4 text-[9px] font-semibold tracking-[0.12em] text-white/75">
                        <span>AI OFFICE</span>
                        <span
                            aria-hidden="true"
                            className="absolute left-1/2 top-1/2 h-1 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/35"
                        />
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#8fe0a2]" />
                            LIVE
                        </span>
                    </div>
                )}
                <header className="flex items-start justify-between gap-4 border-b border-white/70 bg-white/45 px-5 py-4 backdrop-blur-xl sm:px-7">
                    <div>
                        <p className="text-[10px] font-bold tracking-[0.18em] text-[#819087] uppercase">
                            Monitor kerja
                        </p>
                        <h2
                            id="worker-activity-title"
                            className="mt-1 text-xl font-semibold tracking-tight text-[#263b39]"
                        >
                            Aktivitas AI
                        </h2>
                        <p className="mt-1 text-xs text-[#76847b]">
                            Status workspace, progres, estimasi, dan file hasil.
                        </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                setRefreshKey((current) => current + 1)
                            }
                            disabled={isLoading}
                            className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#557362] transition hover:bg-[#f1f6f1] disabled:opacity-50"
                        >
                            {isLoading ? 'Memuat…' : 'Perbarui'}
                        </button>
                        {!isPage && (
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                aria-label="Tutup menu aktivitas"
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eef2ed] text-lg text-[#63736a] transition hover:bg-[#e4ebe4]"
                            >
                                ×
                            </button>
                        )}
                    </div>
                </header>
                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-7">
                    {error !== null && (
                        <div
                            role="alert"
                            className="rounded-xl border border-[#f1d0ca] bg-[#fff4f1] px-4 py-3 text-xs leading-relaxed text-[#9a4f45]"
                        >
                            Gagal memuat status AI: {error}
                        </div>
                    )}
                    {snapshot === null && error === null ? (
                        <p className="rounded-2xl border border-[#e4e9e3] bg-white p-5 text-sm text-[#738078]">
                            Memuat status worker…
                        </p>
                    ) : snapshot !== null ? (
                        <>
                            <section>
                                <div className="mb-3 flex items-end justify-between gap-3">
                                    <div>
                                        <h3 className="text-sm font-bold text-[#344a43]">
                                            Tujuh worker
                                        </h3>
                                        <p className="mt-0.5 text-[10px] text-[#87938b]">
                                            ETA hanya ditampilkan saat pekerjaan
                                            benar-benar berjalan.
                                        </p>
                                    </div>
                                    <span className="text-[10px] text-[#89958e]">
                                        {isLoading
                                            ? 'Memperbarui…'
                                            : `Diperbarui ${formatTimestamp(snapshot.updated_at)}`}
                                    </span>
                                </div>
                                <div className="grid gap-2.5 sm:grid-cols-2">
                                    {workers.map((worker) => (
                                        <WorkerCard
                                            key={worker.role}
                                            worker={worker}
                                        />
                                    ))}
                                </div>
                            </section>

                            <section>
                                <div className="mb-3 flex items-end justify-between gap-3">
                                    <div>
                                        <h3 className="text-sm font-bold text-[#344a43]">
                                            Work plan dan hasil
                                        </h3>
                                        <p className="mt-0.5 text-[10px] text-[#87938b]">
                                            Durasi model dicatat untuk hasil
                                            baru. Data lama memakai waktu total
                                            task, termasuk waktu antre.
                                        </p>
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    {snapshot.work_plans.map((plan) => (
                                        <WorkPlanCard
                                            key={plan.id}
                                            plan={plan}
                                        />
                                    ))}
                                    {snapshot.work_plans.length === 0 && (
                                        <p className="rounded-2xl border border-dashed border-[#d9e2da] bg-white/70 p-5 text-sm text-[#7c8981]">
                                            Belum ada work plan tersimpan.
                                        </p>
                                    )}
                                </div>
                            </section>

                            <p className="rounded-xl border border-[#e4e9e3] bg-white/70 px-4 py-3 text-[10px] leading-relaxed text-[#87938b]">
                                Model tidak melatih ulang bobotnya otomatis.
                                Riwayat chat dan hasil work plan tetap tersimpan
                                sebagai konteks kerja; itu bukan machine
                                learning atau fine-tuning.
                            </p>
                        </>
                    ) : null}
                </div>
            </aside>
        </div>
    );

    return (
        <>
            {!isPage && (
                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    aria-expanded={isOpen}
                    aria-controls="worker-activity-dialog"
                    className="rounded-xl border border-[#d6e5d9] bg-[#f3f8f3] px-3.5 py-2.5 text-sm font-semibold text-[#416857] transition hover:-translate-y-0.5 hover:bg-[#eaf3eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6c9c82]"
                >
                    Durasi & status
                </button>
            )}
            {isMounted &&
                (isPage
                    ? activityPanel
                    : typeof document !== 'undefined'
                      ? createPortal(activityPanel, document.body)
                      : null)}
        </>
    );
}
