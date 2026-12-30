import type {
    AgentInspection,
    AgentStatus,
} from '../game/config/office-config';
import { AgentPixelAvatar } from './agent-pixel-avatar';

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
            className="flex min-h-[430px] flex-col gap-5 rounded-[26px] border border-white/80 bg-white/85 p-5 text-[#293b3d] shadow-[0_20px_55px_-38px_rgba(27,52,54,0.55)] backdrop-blur-xl sm:p-6"
            aria-label="Agent inspection"
        >
            {agent ? (
                <section aria-live="polite">
                    <p className="text-[10px] font-bold tracking-[0.17em] text-[#83918a] uppercase">
                        Profil spesialis
                    </p>
                    <div className="mt-4 rounded-[22px] border border-[#e7ece5] bg-gradient-to-br from-[#f7faf6] to-[#edf3ee] p-4">
                        <div className="flex items-center gap-3">
                            <AgentPixelAvatar
                                role={agent.role}
                                className="h-14 w-14 rounded-[18px] bg-[#304c50] p-1 shadow-sm ring-4 ring-white"
                            />
                            <div className="min-w-0">
                                <h2 className="truncate text-lg font-semibold tracking-tight text-[#263b3d]">
                                    {agent.displayName}
                                </h2>
                                <p
                                    className="mt-1 text-xs font-semibold"
                                    style={{ color: agent.accentHex }}
                                >
                                    {agent.roleTitle}
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-[#dfe8df] pt-3">
                            <span className="text-[11px] font-medium text-[#718078]">
                                Status saat ini
                            </span>
                            <span className="inline-flex items-center gap-2 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#40564c] shadow-sm">
                                <span
                                    className="h-2 w-2 rounded-full"
                                    style={{
                                        backgroundColor: statusColors[agent.status],
                                    }}
                                />
                                {statusLabels[agent.status]}
                            </span>
                        </div>
                    </div>

                    <div className="mt-5 space-y-3">
                        <div className="rounded-2xl border border-[#edf0eb] bg-white p-4">
                            <div className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#edf4ee] text-[10px] font-bold text-[#4d765c]">
                                    01
                                </span>
                                <h3 className="text-xs font-bold tracking-wide text-[#52655c] uppercase">
                                    Tanggung jawab
                                </h3>
                            </div>
                            <p className="mt-3 text-sm leading-6 text-[#66756e]">
                                {agent.summary}
                            </p>
                        </div>
                        <div className="rounded-2xl border border-[#edf0eb] bg-white p-4">
                            <div className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#f7f1e4] text-[10px] font-bold text-[#a67c36]">
                                    02
                                </span>
                                <h3 className="text-xs font-bold tracking-wide text-[#52655c] uppercase">
                                    Fokus aktivitas
                                </h3>
                            </div>
                            <p className="mt-3 text-sm leading-6 text-[#66756e]">
                                {agent.currentTaskHint}
                            </p>
                        </div>
                    </div>
                </section>
            ) : (
                <section className="flex flex-1 flex-col justify-center rounded-[22px] border border-dashed border-[#dce6dc] bg-gradient-to-b from-[#f8faf6] to-[#f1f5ef] p-5">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-lg font-bold text-[#60856c] shadow-sm">
                        07
                    </span>
                    <p className="mt-5 text-sm font-semibold text-[#3d5550]">
                        Pilih anggota tim
                    </p>
                    <p className="mt-2 text-sm leading-6 text-[#728078]">
                        Klik karakter di workspace untuk melihat peran, status,
                        dan fokus kerjanya.
                    </p>
                    <p className="mt-5 text-xs font-medium text-[#8b978f]">
                        7 spesialis · satu ruang kolaborasi
                    </p>
                </section>
            )}

            <section
                className="rounded-2xl bg-[#f2f5f0] p-4"
                aria-live="polite"
            >
                <h3 className="text-[10px] font-bold tracking-[0.15em] text-[#819087] uppercase">
                    Aktivitas workspace
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#63736b]">
                    {interactionFeedback ??
                        'Pilih anggota tim, lalu klik lantai untuk memindahkannya.'}
                </p>
            </section>
        </aside>
    );
}
