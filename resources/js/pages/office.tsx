import { Head } from '@inertiajs/react';
import { useCallback, useState } from 'react';
import { AgentInspectPanel } from '../components/agent-inspect-panel';
import { AtlasChatPanel } from '../components/AtlasChatPanel';
import { OfficeCanvas } from '../components/office-canvas';
import type { OfficeCanvasSelectedAgent } from '../components/office-canvas';

export default function Office() {
    const [selectedAgent, setSelectedAgent] =
        useState<OfficeCanvasSelectedAgent | null>(null);
    const [interactionFeedback, setInteractionFeedback] = useState<
        string | null
    >(null);
    const [isAtlasChatOpen, setIsAtlasChatOpen] = useState(false);

    const handleSelectedAgentChange = useCallback(
        (agent: OfficeCanvasSelectedAgent | null) => {
            setSelectedAgent(agent);
        },
        [],
    );

    const handleInteractionFeedback = useCallback((message: string) => {
        setInteractionFeedback(message);
    }, []);

    return (
        <>
            <Head title="AI Virtual Office" />
            <main className="atlas-view-enter min-h-screen bg-[#f2e8cf] px-5 py-8 text-[#2e3047] sm:px-8">
                <div className="mx-auto flex max-w-7xl flex-col gap-6">
                    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2e3047]/15 bg-white/80 px-6 py-5">
                        <div>
                            <h1 className="text-xl font-semibold tracking-tight">
                                AI Virtual Office
                            </h1>
                            <p className="mt-1 text-sm text-[#2e3047]/65">
                                Kantor 2D · 32 × 20 tile · 16 px · 7 pekerja
                            </p>
                        </div>
                        <div className="flex items-center gap-4">
                            <span className="hidden text-sm text-[#2e3047]/60 sm:inline">
                                Interaksi lokal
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
                                className="rounded-lg bg-[#5aa9e6] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5aa9e6]/90"
                            >
                                {isAtlasChatOpen
                                    ? 'Tutup Atlas Chat'
                                    : 'Chat dengan Atlas'}
                            </button>
                        </div>
                    </header>

                    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
                        <div className="h-[min(72vh,760px)] min-h-[500px] w-full">
                            <OfficeCanvas
                                onSelectedAgentChange={
                                    handleSelectedAgentChange
                                }
                                onInteractionFeedback={
                                    handleInteractionFeedback
                                }
                            />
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
