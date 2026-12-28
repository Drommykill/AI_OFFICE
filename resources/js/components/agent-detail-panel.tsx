import type { AgentProfile } from './agent-profile-card';

interface AgentDetailPanelProps {
    agent: AgentProfile;
}

export function AgentDetailPanel({ agent }: AgentDetailPanelProps) {
    return (
        <aside className="rounded-lg border border-slate-800 bg-[#0d192a] xl:sticky xl:top-[96px]">
            <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/[0.08] text-sm font-semibold text-cyan-300">
                    {agent.name
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)}
                </div>
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">
                        {agent.name}
                    </p>
                    <p className="text-xs text-cyan-400">{agent.role}</p>
                </div>
            </div>

            <div className="space-y-5 p-5">
                <section>
                    <h2 className="text-xs font-semibold text-slate-300">
                        Responsibilities
                    </h2>
                    <ul className="mt-3 space-y-2">
                        {agent.responsibilities.map((responsibility) => (
                            <li
                                key={responsibility}
                                className="border-l border-slate-700 pl-3 text-sm leading-5 text-slate-400"
                            >
                                {responsibility}
                            </li>
                        ))}
                    </ul>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-slate-300">
                        Planned Capabilities
                    </h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {agent.capabilities.map((capability) => (
                            <span
                                key={capability}
                                className="rounded-md border border-slate-700 bg-slate-900/50 px-2 py-1 text-[11px] text-slate-400"
                            >
                                {capability}
                            </span>
                        ))}
                    </div>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-slate-300">
                        Availability
                    </h2>
                    <div className="mt-3 flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/40 px-3 py-2">
                        <span
                            className={`h-2 w-2 rounded-full ${
                                agent.status === 'Connected'
                                    ? 'bg-emerald-400'
                                    : 'bg-slate-500'
                            }`}
                        />
                        <span
                            className={`text-sm ${
                                agent.status === 'Connected'
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                            }`}
                        >
                            {agent.status}
                        </span>
                    </div>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-slate-300">
                        2D Office Role
                    </h2>
                    <p className="mt-2 text-sm text-slate-400">
                        {agent.officeRole}
                    </p>
                </section>

                <section>
                    <h2 className="text-xs font-semibold text-slate-300">
                        Work History
                    </h2>
                    <div className="mt-3 rounded-md border border-dashed border-slate-800 px-3 py-5 text-center">
                        <p className="text-xs text-slate-600">
                            No work history available
                        </p>
                    </div>
                </section>
            </div>
        </aside>
    );
}
