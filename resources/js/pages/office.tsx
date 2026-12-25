import { Head } from '@inertiajs/react';
import { useCallback, useState } from 'react';
import { AtlasChatPanel } from '../components/AtlasChatPanel';
import { OfficeCanvas } from '../components/office-canvas';
import type { OfficeCanvasSelectedAgent } from '../components/office-canvas';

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
            <main className="atlas-view-enter min-h-screen bg-[#f2e8cf] p-4 text-[#2e3047] sm:p-6">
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
                                className="rounded-md bg-[#5aa9e6] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#5aa9e6]/90"
                            >
                                {isAtlasChatOpen
                                    ? 'Tutup Atlas Chat'
                                    : 'Chat dengan Atlas'}
                            </button>
                        </div>
                    </header>

                    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                        <div className="h-[72vh] min-h-[500px] w-full">
                            <OfficeCanvas
                                onSelectedAgentChange={
                                    handleSelectedAgentChange
                                }
                                onInteractionFeedback={
                                    handleInteractionFeedback
                                }
                            />
                        </div>

                        <aside className="rounded-xl border border-[#2e3047]/15 bg-white/80 p-4 text-[#2e3047]">
                            {selectedAgent ? (
                                <div>
                                    <p className="text-[10px] font-semibold tracking-[0.16em] text-[#5aa9e6] uppercase">
                                        Selected agent
                                    </p>
                                    <h2 className="mt-2 text-lg font-semibold">
                                        {selectedAgent.name}
                                    </h2>
                                    <p className="mt-1 text-sm text-[#2e3047]/70">
                                        {selectedAgent.role}
                                    </p>
                                    <div className="mt-4 flex items-center gap-2 rounded-md border border-[#2e3047]/10 bg-[#f2e8cf]/60 px-3 py-2 text-xs">
                                        <span
                                            className={
                                                selectedAgent.status ===
                                                'walking'
                                                    ? 'h-2 w-2 rounded-full bg-[#5aa9e6]'
                                                    : 'h-2 w-2 rounded-full bg-[#4f8a5b]'
                                            }
                                        />
                                        <span className="capitalize">
                                            {selectedAgent.status}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <p className="text-[10px] font-semibold tracking-[0.16em] text-[#2e3047]/50 uppercase">
                                        Selected agent
                                    </p>
                                    <p className="mt-3 text-sm leading-6 text-[#2e3047]/60">
                                        Click an agent in the office to view
                                        their status.
                                    </p>
                                </div>
                            )}

                            <div
                                className="mt-4 min-h-14 rounded-md border border-dashed border-[#2e3047]/15 px-3 py-3"
                                aria-live="polite"
                            >
                                <p className="text-[10px] font-semibold tracking-[0.12em] text-[#2e3047]/50 uppercase">
                                    Interaction
                                </p>
                                <p className="mt-1 text-xs leading-5 text-[#2e3047]/70">
                                    {interactionFeedback ??
                                        'Select an agent, then choose a floor tile.'}
                                </p>
                            </div>
                        </aside>
                    </section>
                </div>
            </main>
            {isAtlasChatOpen && (
                <AtlasChatPanel onClose={() => setIsAtlasChatOpen(false)} />
            )}
        </>
    );
}
