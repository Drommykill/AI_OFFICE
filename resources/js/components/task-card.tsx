export type TaskStatus = 'Pending' | 'In Progress' | 'Review' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface DemoTask {
    id: string;
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    assignee: string;
    assigneeRole: string;
    dueDate: string;
}

interface TaskCardProps {
    task: DemoTask;
    selected: boolean;
    onViewDetails: (task: DemoTask) => void;
}

const priorityStyles: Record<TaskPriority, string> = {
    Low: 'border-slate-700 text-slate-400',
    Medium: 'border-cyan-400/30 bg-cyan-400/[0.06] text-cyan-300',
    High: 'border-amber-400/30 bg-amber-400/[0.06] text-amber-300',
    Critical: 'border-red-400/30 bg-red-400/[0.06] text-red-300',
};

export function TaskCard({ task, selected, onViewDetails }: TaskCardProps) {
    const initials = task.assignee
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2);

    return (
        <article
            className={
                selected
                    ? 'rounded-lg border border-cyan-400/60 bg-slate-900/80 p-4'
                    : 'rounded-lg border border-slate-800 bg-slate-900/50 p-4 transition-colors hover:border-slate-700'
            }
        >
            <div className="flex items-start justify-between gap-3">
                <p className="text-[10px] font-medium tracking-[0.12em] text-slate-600 uppercase">
                    {task.id}
                </p>
                <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-medium ${priorityStyles[task.priority]}`}
                >
                    {task.priority}
                </span>
            </div>

            <h3 className="mt-3 text-sm leading-5 font-semibold text-slate-100">
                {task.title}
            </h3>
            <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
                {task.description}
            </p>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-800 pt-3">
                <div className="flex min-w-0 items-center gap-2">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-slate-700 bg-slate-800 text-[9px] font-semibold text-cyan-300">
                        {initials}
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-300">
                            {task.assignee}
                        </p>
                        <p className="truncate text-[10px] text-slate-600">
                            {task.assigneeRole}
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => onViewDetails(task)}
                    className="shrink-0 rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] font-medium text-slate-400 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
                >
                    Details
                </button>
            </div>
        </article>
    );
}
