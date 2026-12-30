import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { TaskBoard } from '../components/task-board';
import type { DemoTask } from '../components/task-card';
import { TaskDetailPanel } from '../components/task-detail-panel';
import { DirectorLayout } from '../layouts/director-layout';

const demoTasks: DemoTask[] = [
    {
        id: 'TASK-001',
        title: 'Prepare weekly office plan',
        description:
            'Outline priorities and delegate the first set of tasks for the office.',
        status: 'Pending',
        priority: 'High',
        assignee: 'Atlas',
        assigneeRole: 'Manager',
        dueDate: 'Today',
    },
    {
        id: 'TASK-002',
        title: 'Collect project requirements',
        description:
            'Summarize Director instructions and identify missing requirements.',
        status: 'Pending',
        priority: 'Medium',
        assignee: 'Nova',
        assigneeRole: 'Researcher',
        dueDate: 'Tomorrow',
    },
    {
        id: 'TASK-003',
        title: 'Build dashboard module',
        description:
            'Implement the selected Director Dashboard interface section.',
        status: 'In Progress',
        priority: 'High',
        assignee: 'Cipher',
        assigneeRole: 'Developer',
        dueDate: 'Today',
    },
    {
        id: 'TASK-004',
        title: 'Refine employee cards',
        description:
            'Improve spacing, hierarchy, and visual consistency for agent cards.',
        status: 'In Progress',
        priority: 'Medium',
        assignee: 'Pixel',
        assigneeRole: 'Designer',
        dueDate: 'Tomorrow',
    },
    {
        id: 'TASK-005',
        title: 'Review workspace metrics',
        description:
            'Analyze demo task counts and prepare a concise activity summary.',
        status: 'In Progress',
        priority: 'Low',
        assignee: 'Ledger',
        assigneeRole: 'Analyst',
        dueDate: 'Friday',
    },
    {
        id: 'TASK-006',
        title: 'Validate employee details',
        description:
            'Check responsive behavior and interaction of the employee detail panel.',
        status: 'Review',
        priority: 'High',
        assignee: 'Sentinel',
        assigneeRole: 'QA Tester',
        dueDate: 'Today',
    },
    {
        id: 'TASK-007',
        title: 'Document dashboard decisions',
        description:
            'Record the approved layout decisions and outstanding follow-up items.',
        status: 'Review',
        priority: 'Medium',
        assignee: 'Grace',
        assigneeRole: 'Secretary',
        dueDate: 'Tomorrow',
    },
    {
        id: 'TASK-008',
        title: 'Configure demo employee roster',
        description:
            'Confirm that the seven planned employee profiles are represented consistently.',
        status: 'Completed',
        priority: 'Medium',
        assignee: 'Atlas',
        assigneeRole: 'Manager',
        dueDate: 'Completed',
    },
    {
        id: 'TASK-009',
        title: 'Create Office integration notes',
        description:
            'Document the boundaries between the dashboard UI and Phaser M2 office.',
        status: 'Completed',
        priority: 'Low',
        assignee: 'Nova',
        assigneeRole: 'Researcher',
        dueDate: 'Completed',
    },
];

export default function Tasks() {
    const [selectedTask, setSelectedTask] = useState(demoTasks[0]);

    return (
        <>
            <Head title="Task Management" />
            <DirectorLayout
                activeRoute="/tasks"
                title="Task Management"
                subtitle="Demo task workspace"
            >
                <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="mb-1 text-xs font-medium tracking-[0.16em] text-cyan-400 uppercase">
                            Office tasks
                        </p>
                        <h1 className="text-2xl font-semibold text-slate-100 sm:text-3xl">
                            Task Management
                        </h1>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="rounded-md border border-slate-700 bg-slate-900/50 px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                            Demo
                        </span>
                        <span className="text-sm text-slate-500">
                            {demoTasks.length} tasks
                        </span>
                    </div>
                </section>

                <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
                    <TaskBoard
                        tasks={demoTasks}
                        selectedTask={selectedTask}
                        onViewDetails={setSelectedTask}
                    />
                    <TaskDetailPanel task={selectedTask} />
                </div>
            </DirectorLayout>
        </>
    );
}
