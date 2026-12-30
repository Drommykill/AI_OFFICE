import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { ConfirmDeleteDialog } from '../components/confirm-delete-dialog';
import { ProjectArtifactEditor } from '../components/project-artifact-editor';
import type { ProjectArtifactEditorArtifact } from '../components/project-artifact-editor';
import { DirectorLayout } from '../layouts/director-layout';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';
import { renderProjectVideo } from '../lib/project-video-renderer';

type ProjectArtifact = ProjectArtifactEditorArtifact;

interface ProjectTask {
    id: number;
    task_key: string;
    title: string;
    assigned_agent: string;
    depends_on: string[];
    status: string;
    output_summary: string | null;
    evidence: string[];
    assumptions: string[];
    error_message: string | null;
    artifact: ProjectArtifact | null;
    additional_artifacts: ProjectArtifact[];
    archive_url: string | null;
    video_render_url: string | null;
    artifact_error: string | null;
}

interface Project {
    id: number;
    title: string;
    conversation_title: string | null;
    objective: string | null;
    requirements: string[];
    expected_outputs: string[];
    acceptance_criteria: string[];
    status: string;
    report: string | null;
    error_message: string | null;
    retry_required: boolean;
    retry_url: string;
    delete_url: string;
    created_at: string | null;
    tasks: ProjectTask[];
}

interface ProjectsPageProps {
    projects: Project[];
    pagination: {
        current_page: number;
        last_page: number;
        total: number;
    };
}

const agentNames: Record<string, string> = {
    atlas: 'Atlas',
    nova: 'Nova',
    cipher: 'Cipher',
    pixel: 'Pixel',
    ledger: 'Ledger',
    sentinel: 'Sentinel',
    grace: 'Grace',
};

const statusLabels: Record<string, string> = {
    pending: 'Menunggu',
    processing: 'Dikerjakan',
    draft: 'Perlu persetujuan',
    approved: 'Disetujui',
    summarizing: 'Menyusun ringkasan',
    reporting: 'Menyusun laporan',
    completed: 'Selesai',
    rejected: 'Ditolak',
    failed: 'Gagal',
    blocked: 'Terblokir',
};

const statusClasses: Record<string, string> = {
    completed: 'bg-[#e8f0e8] text-[#405748]',
    processing: 'bg-[#e9eff7] text-[#405d7b]',
    approved: 'bg-[#e9eff7] text-[#405d7b]',
    summarizing: 'bg-[#e9eff7] text-[#405d7b]',
    reporting: 'bg-[#e9eff7] text-[#405d7b]',
    failed: 'bg-[#fae8e6] text-[#944c45]',
    rejected: 'bg-[#f2ecea] text-[#715d58]',
    blocked: 'bg-[#f5eedc] text-[#79663a]',
};

function formatStatus(status: string): string {
    return (
        statusLabels[status] ??
        status
            .replace(/_/g, ' ')
            .replace(/^\w/, (letter) => letter.toUpperCase())
    );
}

function formatAgent(agent: string): string {
    return (
        agentNames[agent] ??
        agent
            .replace(/_/g, ' ')
            .replace(/^\w/, (letter) => letter.toUpperCase())
    );
}

function StatusBadge({ status }: { status: string }) {
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                statusClasses[status] ?? 'bg-[#f0f1ed] text-[#5c645c]'
            }`}
        >
            {formatStatus(status)}
        </span>
    );
}

function ProjectTaskRow({
    task,
    isRendering,
    isRenderLocked,
    renderProgress,
    renderError,
    onRenderVideo,
}: {
    task: ProjectTask;
    isRendering: boolean;
    isRenderLocked: boolean;
    renderProgress: number;
    renderError: string | null;
    onRenderVideo: () => void;
}) {
    return (
        <li className="grid gap-4 border-t border-[#29322c]/10 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#29322c]">
                        {task.title}
                    </h3>
                    <StatusBadge status={task.status} />
                </div>
                <p className="mt-1 text-xs text-[#717970]">
                    {formatAgent(task.assigned_agent)}
                    {task.depends_on.length > 0
                        ? ` · Prasyarat: ${task.depends_on.join(', ')}`
                        : ''}
                </p>
                {task.output_summary && (
                    <p className="mt-3 max-w-3xl text-sm leading-6 text-[#525c53]">
                        {task.output_summary}
                    </p>
                )}
                {task.video_render_url && (
                    <div className="mt-4 max-w-md">
                        <button
                            type="button"
                            onClick={onRenderVideo}
                            disabled={isRenderLocked}
                            className="rounded-lg bg-[#293c43] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1d2e34] disabled:cursor-wait disabled:opacity-60"
                        >
                            {isRendering
                                ? `Merender MP4… ${renderProgress}%`
                                : task.artifact === null
                                  ? 'Render video vertikal (90 detik)'
                                  : 'Render ulang video vertikal (90 detik)'}
                        </button>
                        {isRendering && (
                            <div
                                aria-label={`Progres render ${renderProgress}%`}
                                aria-valuemax={100}
                                aria-valuemin={0}
                                aria-valuenow={renderProgress}
                                className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#29322c]/10"
                                role="progressbar"
                            >
                                <div
                                    className="h-full rounded-full bg-[#62b9a1] transition-[width]"
                                    style={{ width: `${renderProgress}%` }}
                                />
                            </div>
                        )}
                        {renderError && (
                            <p role="alert" className="mt-2 text-xs text-[#944c45]">
                                {renderError}
                            </p>
                        )}
                    </div>
                )}
                {task.error_message && (
                    <p role="alert" className="mt-3 text-sm text-[#944c45]">
                        {task.error_message}
                    </p>
                )}
                {task.artifact_error && (
                    <p role="alert" className="mt-3 text-sm text-[#944c45]">
                        {task.artifact_error}
                    </p>
                )}
                {(task.evidence.length > 0 || task.assumptions.length > 0) && (
                    <details className="mt-3 text-xs text-[#626c63]">
                        <summary className="w-fit cursor-pointer font-medium">
                            Bukti dan asumsi
                        </summary>
                        {task.evidence.length > 0 && (
                            <ul className="mt-2 list-inside list-disc space-y-1">
                                {task.evidence.map((item, index) => (
                                    <li key={`${task.id}-evidence-${index}`}>
                                        {item}
                                    </li>
                                ))}
                            </ul>
                        )}
                        {task.assumptions.length > 0 && (
                            <ul className="mt-2 list-inside list-disc space-y-1">
                                {task.assumptions.map((item, index) => (
                                    <li key={`${task.id}-assumption-${index}`}>
                                        Asumsi: {item}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </details>
                )}
            </div>

        </li>
    );
}

function ProjectFiles({
    tasks,
    onPreview,
}: {
    tasks: ProjectTask[];
    onPreview: (artifact: ProjectArtifact) => void;
}) {
    const files = tasks.flatMap((task) =>
        [
            ...(task.artifact === null
                ? []
                : [{ task, artifact: task.artifact }]),
            ...task.additional_artifacts.map((artifact) => ({ task, artifact })),
        ],
    );
    const archives = tasks.filter(
        (task) => task.archive_url !== null && task.additional_artifacts.length > 0,
    );

    return (
        <section className="mt-6 rounded-xl border border-[#29322c]/10 bg-[#f7f8f6] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-[#29322c]">
                        File hasil kerja
                    </h3>
                    <p className="mt-1 text-xs text-[#717970]">
                        Preview, edit, lalu unduh file yang sudah ditinjau.
                    </p>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#53664f]">
                    {files.length} file
                </span>
            </div>
            {archives.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                    {archives.map((task) => (
                        <a
                            key={task.id}
                            href={task.archive_url!}
                            className="rounded-lg border border-[#29322c]/10 bg-white px-3 py-2 text-xs font-medium text-[#405748] transition hover:bg-[#eff2ec]"
                        >
                            Unduh folder {formatAgent(task.assigned_agent)} (.zip)
                        </a>
                    ))}
                </div>
            )}

            {files.length > 0 ? (
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {files.map(({ task, artifact }) => (
                        <li key={`${task.id}-${artifact.path}`}>
                            <button
                                type="button"
                                onClick={() => onPreview(artifact)}
                                className="group flex w-full items-start gap-3 rounded-xl border border-[#29322c]/10 bg-white p-3 text-left transition hover:border-[#405748]/30 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b7362]"
                            >
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#eff2ec] text-[#53664f]">
                                    <svg
                                        aria-hidden="true"
                                        className="h-5 w-5"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.6"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        <path d="M6 3.75h8l4 4v12.5H6zM14 4v4h4M9 13h6m-6 3h6" />
                                    </svg>
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold text-[#29322c]">
                                        {artifact.name}
                                    </span>
                                    <span className="mt-1 block truncate text-[11px] text-[#717970]">
                                        {formatAgent(task.assigned_agent)} ·{' '}
                                        {artifact.media_type}
                                    </span>
                                    <span className="mt-2 block text-[11px] font-medium text-[#53664f] group-hover:text-[#29322c]">
                                        Preview & edit · unduh
                                    </span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-4 rounded-lg border border-dashed border-[#29322c]/15 bg-white px-4 py-5 text-xs leading-5 text-[#717970]">
                    File akan muncul di sini setelah agen menghasilkan artifact
                    yang lolos validasi.
                </p>
            )}
        </section>
    );
}

function ProjectCard({
    project,
    initiallyOpen,
    onPreview,
    onDelete,
    onRetry,
    onRenderVideo,
    isRetrying,
    retryError,
    renderingTaskId,
    renderProgress,
    renderErrorTaskId,
    renderError,
}: {
    project: Project;
    initiallyOpen: boolean;
    onPreview: (artifact: ProjectArtifact) => void;
    onDelete: (project: Project) => void;
    onRetry: (project: Project) => void;
    onRenderVideo: (project: Project, task: ProjectTask) => void;
    isRetrying: boolean;
    retryError: string | null;
    renderingTaskId: number | null;
    renderProgress: number;
    renderErrorTaskId: number | null;
    renderError: string | null;
}) {
    const completedTasks = project.tasks.filter(
        (task) => task.status === 'completed',
    ).length;
    const downloadableArtifacts = project.tasks.filter(
        (task) => task.artifact !== null,
    ).length + project.tasks.reduce(
        (total, task) => total + task.additional_artifacts.length,
        0,
    );

    return (
        <details
            open={initiallyOpen}
            className="group rounded-2xl border border-[#29322c]/10 bg-white px-5 shadow-[0_8px_32px_rgba(41,50,44,0.035)] sm:px-7"
        >
            <summary className="flex cursor-pointer list-none flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:py-6">
                <div className="flex min-w-0 items-start gap-4">
                    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#eff2ec] text-xs font-semibold text-[#53664f]">
                        {String(project.id).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold text-[#29322c] sm:text-lg">
                            {project.title}
                        </h2>
                        <p className="mt-1 text-xs text-[#717970]">
                            {project.created_at
                                ? new Intl.DateTimeFormat('id-ID', {
                                      dateStyle: 'medium',
                                  }).format(new Date(project.created_at))
                                : 'Tanggal belum tersedia'}
                            {' · '}
                            {completedTasks}/{project.tasks.length} tugas
                            selesai
                            {' · '}
                            {downloadableArtifacts} file
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 pl-13 sm:pl-0">
                    <StatusBadge status={project.status} />
                    <svg
                        aria-hidden="true"
                        className="h-4 w-4 text-[#858e85] transition-transform group-open:rotate-180"
                        viewBox="0 0 20 20"
                        fill="none"
                    >
                        <path
                            d="m5 7.5 5 5 5-5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </div>
            </summary>

            <div className="border-t border-[#29322c]/10 pb-6">
                {project.error_message && (
                    <p role="alert" className="mt-5 text-sm text-[#944c45]">
                        {project.error_message}
                    </p>
                )}

                <div className="flex justify-end pt-4">
                    {(project.retry_required || project.status === 'failed') && (
                        <div className="mr-auto">
                            <button
                                type="button"
                                onClick={() => onRetry(project)}
                                disabled={isRetrying}
                                className="rounded-lg bg-[#405748] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#33463a] disabled:cursor-wait disabled:opacity-60"
                            >
                                {isRetrying
                                    ? 'Menyiapkan perbaikan…'
                                    : project.retry_required
                                      ? 'Perbaiki file'
                                      : project.tasks.length > 0 &&
                                          project.tasks.every(
                                              (task) =>
                                                  task.status === 'completed',
                                          )
                                        ? 'Coba lagi laporan akhir'
                                        : 'Coba lagi task gagal'}
                            </button>
                            {retryError && (
                                <p role="alert" className="mt-2 text-xs text-[#944c45]">
                                    {retryError}
                                </p>
                            )}
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => onDelete(project)}
                        disabled={
                            !['draft', 'completed', 'rejected', 'failed'].includes(
                                project.status,
                            )
                        }
                        title={
                            ['draft', 'completed', 'rejected', 'failed'].includes(
                                project.status,
                            )
                                ? undefined
                                : 'Proyek yang sedang berjalan tidak dapat dihapus.'
                        }
                        className="rounded-lg border border-[#944c45]/20 px-3 py-2 text-xs font-semibold text-[#944c45] transition hover:bg-[#fae8e6] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Hapus proyek dan seluruh hasil
                    </button>
                </div>

                {(project.requirements.length > 0 ||
                    project.expected_outputs.length > 0 ||
                    project.acceptance_criteria.length > 0) && (
                    <div className="grid gap-5 py-5 text-sm sm:grid-cols-3">
                        {[
                            ['Kebutuhan', project.requirements],
                            ['Hasil yang diharapkan', project.expected_outputs],
                            ['Kriteria selesai', project.acceptance_criteria],
                        ].map(([heading, items]) =>
                            Array.isArray(items) && items.length > 0 ? (
                                <section key={heading as string}>
                                    <h3 className="text-[10px] font-semibold tracking-[0.14em] text-[#858e85] uppercase">
                                        {heading}
                                    </h3>
                                    <ul className="mt-2 space-y-1.5 text-xs leading-5 text-[#626c63]">
                                        {items.map((item, index) => (
                                            <li
                                                key={`${heading}-${index}`}
                                                className="flex gap-2"
                                            >
                                                <span aria-hidden="true">
                                                    ·
                                                </span>
                                                <span>{item}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ) : null,
                        )}
                    </div>
                )}

                {project.tasks.length > 0 ? (
                    <ul>
                        {project.tasks.map((task) => {
                            const isRendering = renderingTaskId === task.id;

                            return (
                                <ProjectTaskRow
                                    key={task.id}
                                    task={task}
                                    isRendering={isRendering}
                                    isRenderLocked={renderingTaskId !== null}
                                    renderProgress={
                                        isRendering ? renderProgress : 0
                                    }
                                    renderError={
                                        renderErrorTaskId === task.id
                                            ? renderError
                                            : null
                                    }
                                    onRenderVideo={() =>
                                        onRenderVideo(project, task)
                                    }
                                />
                            );
                        })}
                    </ul>
                ) : (
                    <p className="py-6 text-sm text-[#717970]">
                        Belum ada sub-tugas yang dibuat.
                    </p>
                )}

                <ProjectFiles tasks={project.tasks} onPreview={onPreview} />

                {project.report && (
                    <section className="mt-4 rounded-xl bg-[#f7f8f6] p-4 sm:p-5">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-[#858e85] uppercase">
                            Laporan akhir Atlas
                        </p>
                        <p className="mt-2 text-sm leading-6 whitespace-pre-wrap text-[#525c53]">
                            {project.report}
                        </p>
                    </section>
                )}
            </div>
        </details>
    );
}

export default function Projects({ projects, pagination }: ProjectsPageProps) {
    const [activeArtifact, setActiveArtifact] =
        useState<ProjectArtifact | null>(null);
    const [projectToDelete, setProjectToDelete] = useState<Project | null>(
        null,
    );
    const [isDeletingProject, setIsDeletingProject] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [retryingProjectId, setRetryingProjectId] = useState<number | null>(
        null,
    );
    const [retryErrorProjectId, setRetryErrorProjectId] = useState<
        number | null
    >(null);
    const [retryError, setRetryError] = useState<string | null>(null);
    const [renderingTaskId, setRenderingTaskId] = useState<number | null>(
        null,
    );
    const [renderProgress, setRenderProgress] = useState(0);
    const [renderErrorTaskId, setRenderErrorTaskId] = useState<number | null>(
        null,
    );
    const [renderError, setRenderError] = useState<string | null>(null);
    const [voiceOverFile, setVoiceOverFile] = useState<File | null>(null);
    const fileCount = projects.reduce(
        (total, project) =>
            total +
                project.tasks.reduce(
                    (taskTotal, task) =>
                        taskTotal +
                        (task.artifact === null ? 0 : 1) +
                        task.additional_artifacts.length,
                    0,
                ),
        0,
    );

    async function deleteProject() {
        if (projectToDelete === null) {
            return;
        }

        setIsDeletingProject(true);
        setDeleteError(null);

        try {
            await atlasChatRequest<{ id: number }>(
                projectToDelete.delete_url,
                'DELETE',
            );
            window.location.reload();
        } catch (error) {
            setDeleteError(getAtlasChatErrorMessage(error));
            setIsDeletingProject(false);
        }
    }

    async function retryProject(project: Project) {
        setRetryingProjectId(project.id);
        setRetryErrorProjectId(null);
        setRetryError(null);

        try {
            await atlasChatRequest<{ id: number }>(project.retry_url, 'POST');
            window.location.reload();
        } catch (error) {
            setRetryError(getAtlasChatErrorMessage(error));
            setRetryErrorProjectId(project.id);
            setRetryingProjectId(null);
        }
    }

    async function renderVideo(project: Project, task: ProjectTask) {
        if (task.video_render_url === null || renderingTaskId !== null) {
            return;
        }

        setRenderingTaskId(task.id);
        setRenderProgress(0);
        setRenderErrorTaskId(null);
        setRenderError(null);

        try {
            const video = await renderProjectVideo({
                title: project.conversation_title ?? project.title,
                objective: project.objective ?? project.title,
                durationSeconds: 90,
                ...(voiceOverFile === null ? {} : { voiceOver: voiceOverFile }),
                onProgress: setRenderProgress,
            });

            await atlasChatRequest<{ name: string; size_bytes: number }>(
                task.video_render_url,
                'POST',
                video,
            );
            window.location.reload();
        } catch (error) {
            setRenderError(getAtlasChatErrorMessage(error));
            setRenderErrorTaskId(task.id);
            setRenderingTaskId(null);
        }
    }

    return (
        <>
            <Head title="Projects" />
            <DirectorLayout
                activeRoute="/projects"
                title="Projects"
                subtitle="Kolaborasi AI, progres kerja, dan hasil yang dapat diunduh"
            >
                <section className="mb-8 flex flex-col gap-5 border-b border-[#29322c]/10 pb-7 sm:flex-row sm:items-end sm:justify-between">
                    <div className="max-w-2xl">
                        <p className="mb-2 text-[10px] font-semibold tracking-[0.18em] text-[#778477] uppercase">
                            Ruang hasil kerja
                        </p>
                        <h1 className="text-3xl font-semibold tracking-tight text-[#29322c] sm:text-4xl">
                            Projects
                        </h1>
                        <p className="mt-3 text-sm leading-6 text-[#717970]">
                            Satu tempat untuk melihat rencana Atlas, kontribusi
                            tim AI, laporan akhir, dan file hasilnya.
                        </p>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                        <div>
                            <p className="text-2xl font-semibold text-[#29322c]">
                                {pagination.total}
                            </p>
                            <p className="text-xs text-[#858e85]">
                                Total proyek
                            </p>
                        </div>
                        <div className="h-9 w-px bg-[#29322c]/10" />
                        <div>
                            <p className="text-2xl font-semibold text-[#29322c]">
                                {fileCount}
                            </p>
                            <p className="text-xs text-[#858e85]">
                                File di halaman ini
                            </p>
                        </div>
                        <Link
                            href="/manager"
                            className="hidden rounded-lg bg-[#405748] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#33463a] sm:inline-flex"
                        >
                            Mulai proyek
                        </Link>
                    </div>
                </section>

                <section className="mb-6 rounded-xl border border-[#29322c]/10 bg-white p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
                    <div>
                        <p className="text-sm font-semibold text-[#29322c]">
                            Voice-over (opsional)
                        </p>
                        <p className="mt-1 text-xs leading-5 text-[#717970]">
                            Pilih audio VO Bahasa Indonesia untuk dicampur dengan backsound saat render.
                            Tanpa file, video tetap memakai musik instrumental.
                        </p>
                    </div>
                    <label className="mt-3 block text-xs font-medium text-[#53664f] sm:mt-0">
                        <span className="sr-only">Pilih audio voice-over</span>
                        <input
                            type="file"
                            accept="audio/*"
                            onChange={(event) =>
                                setVoiceOverFile(event.currentTarget.files?.[0] ?? null)
                            }
                            className="max-w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#eff2ec] file:px-3 file:py-2 file:font-semibold file:text-[#405748]"
                        />
                    </label>
                </section>

                {projects.length > 0 ? (
                    <div className="space-y-4">
                        {projects.map((project, index) => (
                            <ProjectCard
                                key={project.id}
                                project={project}
                                initiallyOpen={index === 0}
                                onPreview={setActiveArtifact}
                                onDelete={(projectToRemove) => {
                                    setDeleteError(null);
                                    setProjectToDelete(projectToRemove);
                                }}
                                onRetry={(projectToRepair) =>
                                    void retryProject(projectToRepair)
                                }
                                onRenderVideo={(projectToRender, taskToRender) =>
                                    void renderVideo(projectToRender, taskToRender)
                                }
                                isRetrying={retryingProjectId === project.id}
                                retryError={
                                    retryErrorProjectId === project.id
                                        ? retryError
                                        : null
                                }
                                renderingTaskId={renderingTaskId}
                                renderProgress={renderProgress}
                                renderErrorTaskId={renderErrorTaskId}
                                renderError={renderError}
                            />
                        ))}
                    </div>
                ) : (
                    <section className="rounded-2xl border border-dashed border-[#29322c]/20 bg-white px-6 py-16 text-center">
                        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#eff2ec] text-[#53664f]">
                            <svg
                                aria-hidden="true"
                                className="h-6 w-6"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5zM4 7.5l8 4.5m8-4.5-8 4.5m0 0V21m-4-15 8 4.5" />
                            </svg>
                        </span>
                        <h2 className="mt-5 text-lg font-semibold text-[#29322c]">
                            Belum ada proyek
                        </h2>
                        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#717970]">
                            Minta Atlas memecah pekerjaan menjadi beberapa
                            tugas. Setelah rencana disetujui, progres tim dan
                            hasilnya akan terkumpul di sini.
                        </p>
                        <Link
                            href="/manager"
                            className="mt-6 inline-flex rounded-lg bg-[#405748] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#33463a]"
                        >
                            Buka chat Atlas
                        </Link>
                    </section>
                )}

                {pagination.last_page > 1 && (
                    <nav
                        aria-label="Navigasi halaman proyek"
                        className="mt-7 flex items-center justify-between border-t border-[#29322c]/10 pt-5 text-sm"
                    >
                        {pagination.current_page > 1 ? (
                            <Link
                                href={`/projects?page=${pagination.current_page - 1}`}
                                className="font-medium text-[#53664f] hover:text-[#29322c]"
                            >
                                ← Sebelumnya
                            </Link>
                        ) : (
                            <span className="text-[#a1a8a0]">← Sebelumnya</span>
                        )}
                        <span className="text-xs text-[#858e85]">
                            Halaman {pagination.current_page} dari{' '}
                            {pagination.last_page}
                        </span>
                        {pagination.current_page < pagination.last_page ? (
                            <Link
                                href={`/projects?page=${pagination.current_page + 1}`}
                                className="font-medium text-[#53664f] hover:text-[#29322c]"
                            >
                                Berikutnya →
                            </Link>
                        ) : (
                            <span className="text-[#a1a8a0]">Berikutnya →</span>
                        )}
                    </nav>
                )}
            </DirectorLayout>
            {activeArtifact && (
                <ProjectArtifactEditor
                    artifact={activeArtifact}
                    onClose={() => setActiveArtifact(null)}
                />
            )}
            <ConfirmDeleteDialog
                isOpen={projectToDelete !== null}
                title="Hapus proyek?"
                description="Work plan, seluruh task, artifact, dan laporan proyek ini akan dihapus permanen. Tindakan ini tidak dapat dibatalkan."
                isDeleting={isDeletingProject}
                confirmLabel="Ya, hapus proyek"
                errorMessage={deleteError}
                onConfirm={() => void deleteProject()}
                onCancel={() => {
                    setProjectToDelete(null);
                    setDeleteError(null);
                }}
            />
        </>
    );
}
