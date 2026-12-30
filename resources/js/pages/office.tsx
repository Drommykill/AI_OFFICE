import { Head } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { AgentInspectPanel } from '../components/agent-inspect-panel';
import { AtlasChatPanel } from '../components/AtlasChatPanel';
import { BrandMark } from '../components/brand-mark';
import { OfficeCanvas } from '../components/office-canvas';
import type { OfficeCanvasSelectedAgent } from '../components/office-canvas';
import { WorkerActivityMenu } from '../components/worker-activity-menu';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';
import { startVisibilityAwarePolling } from '../lib/visibility-aware-polling';
import type { OfficeActivitySnapshot } from '../lib/office-activity';

export default function Office() {
    const [selectedAgent, setSelectedAgent] =
        useState<OfficeCanvasSelectedAgent | null>(null);
    const [interactionFeedback, setInteractionFeedback] = useState<
        string | null
    >(null);
    const [isAtlasChatOpen, setIsAtlasChatOpen] = useState(false);
    const [activity, setActivity] = useState<OfficeActivitySnapshot | null>(
        null,
    );
    const [activityError, setActivityError] = useState<string | null>(null);

    useEffect(() => {
        let isMounted = true;

        const pollActivity = async () => {
            try {
                const response =
                    await atlasChatRequest<OfficeActivitySnapshot | null>(
                        '/office/activity',
                    );

                if (!isMounted) {
                    return;
                }

                setActivity(response.data);
                setActivityError(null);
            } catch (error: unknown) {
                if (isMounted) {
                    setActivityError(getAtlasChatErrorMessage(error));
                }
            }
        };

        const stopPolling = startVisibilityAwarePolling(
            pollActivity,
            5000,
            (error) => {
                if (isMounted) {
                    setActivityError(getAtlasChatErrorMessage(error));
                }
            },
        );

        return () => {
            isMounted = false;
            stopPolling();
        };
    }, []);

    const handleSelectedAgentChange = useCallback(
        (agent: OfficeCanvasSelectedAgent | null) => {
            setSelectedAgent(agent);
        },
        [],
    );

    const handleInteractionFeedback = useCallback((message: string) => {
        setInteractionFeedback(message);
    }, []);
    const activeTaskCount =
        activity?.work_plan?.tasks.filter(
            (task) =>
                task.status === 'pending' ||
                task.status === 'processing' ||
                task.status === 'blocked',
        ).length ?? 0;
    const processingTaskCount =
        activity?.work_plan?.tasks.filter(
            (task) => task.status === 'processing',
        ).length ?? 0;

    return (
        <>
            <Head title="AI Virtual Office" />
            <main className="atlas-view-enter min-h-screen bg-[radial-gradient(ellipse_at_top,#e3eee9_0%,#f4f4ef_48%,#f8f7f2_100%)] px-4 py-5 text-[#293b3d] sm:px-7 sm:py-8">
                <div className="mx-auto flex max-w-[1440px] flex-col gap-6">
                    <header className="flex flex-wrap items-center justify-between gap-5 rounded-[26px] border border-white/80 bg-white/85 px-5 py-4 shadow-[0_16px_50px_-35px_rgba(27,52,54,0.55)] backdrop-blur-xl sm:px-7 sm:py-5">
                        <div className="flex items-center gap-3">
                            <BrandMark className="h-12 w-12 text-[#4a7165]" />
                            <div>
                                <h1 className="text-xl font-semibold tracking-tight text-[#23383b] sm:text-2xl">
                                    AI Virtual Studio
                                </h1>
                                <p className="mt-1 text-xs text-[#6d7f7a] sm:text-sm">
                                    Ruang kerja hidup untuk tujuh spesialis AI
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <WorkerActivityMenu />
                            <span className="inline-flex items-center gap-2 rounded-full border border-[#d7e8dc] bg-[#f1f8f2] px-3 py-2 text-xs font-semibold text-[#4d765c]">
                                <span className="h-2 w-2 animate-pulse rounded-full bg-[#61a876]" />
                                {activeTaskCount > 0
                                    ? `${activeTaskCount} task aktif`
                                    : '7 agen siap'}
                            </span>
                            <button
                                type="button"
                                onClick={() =>
                                    setIsAtlasChatOpen((isOpen) => !isOpen)
                                }
                                aria-expanded={isAtlasChatOpen}
                                aria-controls={
                                    isAtlasChatOpen
                                        ? 'atlas-chat-panel'
                                        : undefined
                                }
                                className="rounded-xl bg-[#294d48] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#203f3b] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6c9c82]"
                            >
                                {isAtlasChatOpen
                                    ? 'Tutup Atlas Chat'
                                    : 'Chat dengan Atlas'}
                            </button>
                        </div>
                    </header>

                    <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
                        <div className="min-w-0 overflow-hidden rounded-[28px] border border-white/80 bg-white/70 p-2.5 shadow-[0_24px_70px_-38px_rgba(22,42,45,0.62)] sm:p-3">
                            <div className="flex flex-wrap items-center justify-between gap-3 px-3 pt-1 pb-3 sm:px-4">
                                <div>
                                    <p className="text-[10px] font-bold tracking-[0.18em] text-[#82918b] uppercase">
                                        Workspace · Live
                                    </p>
                                    <p className="mt-1 text-sm font-semibold text-[#2b4142]">
                                        {activity?.work_plan?.objective ??
                                            'Klik agen untuk melihat detail'}
                                    </p>
                                    {activityError ? (
                                        <p
                                            className="mt-1 max-w-[48rem] truncate text-[11px] text-[#a54c46]"
                                            title={activityError}
                                        >
                                            Sinkronisasi work plan gagal
                                        </p>
                                    ) : activity?.work_plan ? (
                                        <p className="mt-1 text-[11px] text-[#718078]">
                                            {processingTaskCount} tugas berjalan
                                            · {activeTaskCount} tugas aktif
                                        </p>
                                    ) : null}
                                </div>
                                <p className="rounded-full bg-[#f0f3ed] px-3 py-1.5 text-[11px] font-medium text-[#718078]">
                                    Klik lantai untuk memberi tujuan
                                </p>
                            </div>
                            <div className="office-canvas-viewport aspect-[8/5] min-h-0 w-full">
                                <OfficeCanvas
                                    activity={activity}
                                    onSelectedAgentChange={
                                        handleSelectedAgentChange
                                    }
                                    onInteractionFeedback={
                                        handleInteractionFeedback
                                    }
                                />
                            </div>
                        </div>

                        <AgentInspectPanel
                            agent={selectedAgent}
                            interactionFeedback={interactionFeedback}
                        />
                    </section>
                </div>
            </main>
            {isAtlasChatOpen && (
                <AtlasChatPanel onClose={() => setIsAtlasChatOpen(false)} />
            )}
        </>
    );
}
