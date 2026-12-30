import type { DemoTask, TaskPriority, TaskStatus } from './task-card';

interface TaskDetailPanelProps {
    task: DemoTask;
}

const statusStyles: Record<TaskStatus, string> = {
    Pending: 'border-slate-700 bg-slate-800/50 text-slate-400',
    'In Progress': 'border-cyan-400/30 bg-cyan-400/[0.08] text-cyan-300',
    Review: 'border-amber-400/30 bg-amber-400/[0.08] text-amber-300',
    Completed: 'border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-300',
};

const priorityStyles: Record<TaskPriority, string> = {
    Low: 'text-slate-400',
    Medium: 'text-cyan-300',
    High: 'text-amber-300',
    Critical: 'text-red-300',
};

export function TaskDetailPanel({ task }: TaskDetailPanelProps) {
    const initials = task.assignee
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2);

    return (
        <aside className="rounded-lg border border-slate-800 bg-[#0d192a] xl:sticky xl:top-[96px]">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
                <div>
                    <p className="text-[10px] font-medium tracking-[0.12em] text-slate-600 uppercase">
                        {task.id}
                    </p>
                    <h2 className="mt-1 text-sm font-semibold text-slate-100">
                        Task Details
                    </h2>
                </div>
                <span
                    className={`rounded border px-2 py-1 text-[10px] font-medium ${statusStyles[task.status]}`}
                >
                    {task.status}
                </span>
            </div>

            <div className="space-y-5 p-5">
                <section>
                    <h3 className="text-sm leading-5 font-semibold text-slate-100">
                        {task.title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-400">
                        {task.description}
                    </p>
                </section>

                <section className="grid grid-cols-2 gap-3">
                    <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
                        <p className="text-[10px] text-slate-600">Priority</p>
                        <p
                            className={`mt-1 text-sm font-semibold ${priorityStyles[task.priority]}`}
                        >
                            {task.priority}
                        </p>
                    </div>
                    <div className="rounded-md border border-slate-800 bg-slate-900/40 p-3">
                        <p className="text-[10px] text-slate-600">Due date</p>
                        <p className="mt-1 text-sm font-semibold text-slate-300">
                            {task.dueDate}
                        </p>
                    </div>
                </section>

                <section>
                    <p className="text-xs font-semibold text-slate-300">
                        Responsible Agent
                    </p>
                    <div className="mt-3 flex items-center gap-3 rounded-md border border-slate-800 bg-slate-900/40 p-3">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-cyan-400/20 bg-cyan-400/[0.08] text-xs font-semibold text-cyan-300">
                            {initials}
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-200">
                                {task.assignee}
                            </p>
                            <p className="text-xs text-slate-500">
                                {task.assigneeRole}
                            </p>
                        </div>
                    </div>
                </section>

                <div className="rounded-md border border-dashed border-slate-800 px-3 py-4">
                    <p className="text-[10px] font-medium tracking-[0.12em] text-slate-600 uppercase">
                        Demo task
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                        This task is local sample data and is not connected to
                        an AI workflow.
                    </p>
                </div>
            </div>
        </aside>
    );
}
