import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { AgentDetailPanel } from '../components/agent-detail-panel';
import { AgentProfileCard } from '../components/agent-profile-card';
import type { AgentProfile } from '../components/agent-profile-card';
import { DirectorLayout } from '../layouts/director-layout';

const agents: AgentProfile[] = [
    {
        id: 'atlas',
        name: 'Atlas',
        role: 'Manager',
        officeRole: 'manager',
        description:
            'Receives instructions from the Director, builds plans, divides tasks, coordinates agents, and prepares reports.',
        responsibilities: [
            'Receive Director instructions',
            'Create plans',
            'Divide and coordinate tasks',
            'Prepare reports',
        ],
        capabilities: [
            'Planning',
            'Task delegation',
            'Coordination',
            'Reporting',
        ],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
    {
        id: 'nova',
        name: 'Nova',
        role: 'Researcher',
        officeRole: 'researcher',
        description:
            'Searches for information, analyzes requirements, and collects supporting references.',
        responsibilities: [
            'Search information',
            'Analyze requirements',
            'Collect references',
        ],
        capabilities: [
            'Research',
            'Requirement analysis',
            'Reference collection',
        ],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
    {
        id: 'cipher',
        name: 'Cipher',
        role: 'Developer',
        officeRole: 'developer',
        description:
            'Creates websites, writes code, and develops application features.',
        responsibilities: ['Create websites', 'Write code', 'Develop features'],
        capabilities: ['Web development', 'Coding', 'Feature implementation'],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
    {
        id: 'pixel',
        name: 'Pixel',
        role: 'Designer',
        officeRole: 'designer',
        description:
            'Designs UI/UX, layouts, color systems, and the overall user experience.',
        responsibilities: [
            'Design UI/UX',
            'Define layouts and colors',
            'Improve user experience',
        ],
        capabilities: [
            'UI/UX design',
            'Layout',
            'Color systems',
            'Prototyping',
        ],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
    {
        id: 'ledger',
        name: 'Ledger',
        role: 'Analyst',
        officeRole: 'analyst',
        description:
            'Analyzes data, requirements, and work results to produce actionable insights.',
        responsibilities: [
            'Analyze data',
            'Review requirements',
            'Evaluate work results',
        ],
        capabilities: [
            'Data analysis',
            'Requirement analysis',
            'Result evaluation',
        ],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
    {
        id: 'sentinel',
        name: 'Sentinel',
        role: 'QA Tester',
        officeRole: 'qa_tester',
        description:
            'Tests features, finds bugs, and verifies the quality of completed work.',
        responsibilities: ['Test features', 'Find bugs', 'Check quality'],
        capabilities: ['Feature testing', 'Bug detection', 'Quality assurance'],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
    {
        id: 'grace',
        name: 'Grace',
        role: 'Secretary',
        officeRole: 'secretary',
        description:
            'Records decisions, documents work, and prepares organized reports.',
        responsibilities: [
            'Record decisions',
            'Document work',
            'Prepare reports',
        ],
        capabilities: [
            'Meeting records',
            'Documentation',
            'Report preparation',
        ],
        status: 'Terkonfigurasi; runtime belum diverifikasi',
    },
];

export default function AIEmployees() {
    const [selectedAgent, setSelectedAgent] = useState(agents[0]);

    return (
        <>
            <Head title="AI Employees" />
            <DirectorLayout
                activeRoute="/employees"
                title="AI Employees"
                subtitle="Agent directory"
            >
                <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="mb-1 text-xs font-medium tracking-[0.16em] text-cyan-400 uppercase">
                            Agent directory
                        </p>
                        <h1 className="text-2xl font-semibold text-slate-100 sm:text-3xl">
                            AI Employees
                        </h1>
                    </div>
                    <p className="text-sm text-slate-500">
                        {agents.length} agents in the planned office roster
                    </p>
                </section>

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <section
                        className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3"
                        aria-label="AI employee profiles"
                    >
                        {agents.map((agent) => (
                            <AgentProfileCard
                                key={agent.id}
                                agent={agent}
                                selected={selectedAgent.id === agent.id}
                                onViewDetails={setSelectedAgent}
                            />
                        ))}
                    </section>

                    <AgentDetailPanel agent={selectedAgent} />
                </div>
            </DirectorLayout>
        </>
    );
}
