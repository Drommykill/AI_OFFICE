import type {
    AgentInspection,
    AgentStatus,
} from '../game/config/office-config';

interface AgentInspectPanelProps {
    agent: AgentInspection | null;
    interactionFeedback: string | null;
}

const statusLabels: Record<AgentStatus, string> = {
    idle: 'Siap',
    walking: 'Berjalan',
    working: 'Bekerja',
    communicating: 'Berkomunikasi',
    waiting: 'Menunggu',
};

const statusColors: Record<AgentStatus, string> = {
    idle: '#4f8a5b',
    walking: '#5aa9e6',
    working: '#4f8a5b',
    communicating: '#f4c95d',
    waiting: '#879189',
};

export function AgentInspectPanel({
    agent,
    interactionFeedback,
}: AgentInspectPanelProps) {
    return (
        <aside
            className="flex flex-col gap-6 rounded-xl border border-[#2e3047]/15 bg-white/80 p-5 text-[#2e3047]"
            aria-label="Agent inspection"
        >
            {agent ? (
                <section aria-live="polite">
                    <p className="text-xs font-medium text-[#2e3047]/55">
                        Agent terpilih
                    </p>
                    <div className="mt-4 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-lg font-semibold">
                                {agent.displayName}
                            </h2>
                            <p
                                className="mt-1 text-sm font-medium"
                                style={{ color: agent.accentHex }}
                            >
                                {agent.roleTitle}
                            </p>
                        </div>
                        <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: agent.accentHex }}
                            aria-hidden="true"
                        />
                    </div>

                    <div className="mt-5 flex items-center gap-2 border-t border-[#2e3047]/10 pt-4 text-sm">
                        <span
                            className="h-2 w-2 rounded-full"
                            style={{
                                backgroundColor: statusColors[agent.status],
                            }}
                        />
                        {statusLabels[agent.status]}
                    </div>

                    <div className="mt-5 space-y-4 border-t border-[#2e3047]/10 pt-4">
                        <div>
                            <h3 className="text-xs font-semibold">
                                Tanggung jawab
                            </h3>
                            <p className="mt-2 text-sm leading-6 text-[#2e3047]/70">
                                {agent.summary}
                            </p>
                        </div>
                        <div>
                            <h3 className="text-xs font-semibold">
                                Aktivitas lokal
                            </h3>
                            <p className="mt-2 text-sm leading-6 text-[#2e3047]/70">
                                {agent.currentTaskHint}
                            </p>
                        </div>
                    </div>
                </section>
            ) : (
                <section className="py-2">
                    <p className="text-xs font-medium text-[#2e3047]/55">
                        Pilih pekerja
                    </p>
                    <p className="mt-3 text-sm leading-6 text-[#2e3047]/70">
                        Klik karakter di ruangan untuk melihat peran dan
                        aktivitasnya.
                    </p>
                </section>
            )}

            <section
                className="border-t border-[#2e3047]/10 pt-4"
                aria-live="polite"
            >
                <h3 className="text-xs font-semibold">Interaksi ruangan</h3>
                <p className="mt-2 text-sm leading-6 text-[#2e3047]/70">
                    {interactionFeedback ??
                        'Pilih pekerja, lalu klik lantai untuk memindahkannya.'}
                </p>
            </section>
        </aside>
    );
}
