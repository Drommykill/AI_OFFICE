export interface AgentProfile {
    id: string;
    name: string;
    role: string;
    officeRole:
        | 'manager'
        | 'researcher'
        | 'developer'
        | 'designer'
        | 'analyst'
        | 'qa_tester'
        | 'secretary';
    description: string;
    capabilities: string[];
    responsibilities: string[];
    status: 'Connected' | 'Terkonfigurasi, belum bertugas';
}

interface AgentProfileCardProps {
    agent: AgentProfile;
    selected: boolean;
    onViewDetails: (agent: AgentProfile) => void;
}

export function AgentProfileCard({
    agent,
    selected,
    onViewDetails,
}: AgentProfileCardProps) {
    const initials = agent.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2);

    return (
        <article
            className={
                selected
                    ? 'rounded-lg border border-cyan-400/60 bg-[#0d192a] p-5 shadow-[0_0_0_1px_rgba(34,211,238,0.08)]'
                    : 'rounded-lg border border-slate-800 bg-[#0d192a] p-5 transition-colors hover:border-slate-700'
            }
        >
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/[0.08] text-sm font-semibold text-cyan-300">
                        {initials}
                    </div>
                    <div className="min-w-0">
                        <h2 className="truncate text-sm font-semibold text-slate-100">
                            {agent.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-cyan-400">
                            {agent.role}
                        </p>
                    </div>
                </div>

                <span
                    className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium ${
                        agent.status === 'Connected'
                            ? 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-300'
                            : 'border-slate-700/80 bg-slate-900/50 text-slate-400'
                    }`}
                >
                    <span
                        className={`h-1.5 w-1.5 rounded-full ${
                            agent.status === 'Connected'
                                ? 'bg-emerald-400'
                                : 'bg-slate-500'
                        }`}
                    />
                    {agent.status}
                </span>
            </div>

            <p className="mt-4 min-h-[60px] text-sm leading-5 text-slate-400">
                {agent.description}
            </p>

            <button
                type="button"
                onClick={() => onViewDetails(agent)}
                className="mt-5 w-full rounded-md border border-slate-700 bg-slate-900/40 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
            >
                View Details
            </button>
        </article>
    );
}
