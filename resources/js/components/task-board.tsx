import { TaskCard } from './task-card';
import type { DemoTask, TaskStatus } from './task-card';

interface TaskBoardProps {
    tasks: DemoTask[];
    selectedTask: DemoTask;
    onViewDetails: (task: DemoTask) => void;
}

const columns: { status: TaskStatus; accent: string }[] = [
    { status: 'Pending', accent: 'bg-slate-500' },
    { status: 'In Progress', accent: 'bg-cyan-400' },
    { status: 'Review', accent: 'bg-amber-400' },
    { status: 'Completed', accent: 'bg-emerald-400' },
];

export function TaskBoard({
    tasks,
    selectedTask,
    onViewDetails,
}: TaskBoardProps) {
    return (
        <section
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Demo task board"
        >
            {columns.map((column) => {
                const columnTasks = tasks.filter(
                    (task) => task.status === column.status,
                );

                return (
                    <div
                        key={column.status}
                        className="min-w-0 rounded-lg border border-slate-800 bg-[#0d192a]"
                    >
                        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                            <div className="flex items-center gap-2">
                                <span
                                    className={`h-2 w-2 rounded-full ${column.accent}`}
                                />
                                <h2 className="text-xs font-semibold text-slate-300">
                                    {column.status}
                                </h2>
                            </div>
                            <span className="grid h-5 min-w-5 place-items-center rounded bg-slate-800 px-1.5 text-[10px] font-medium text-slate-500">
                                {columnTasks.length}
                            </span>
                        </div>

                        <div className="space-y-3 p-3">
                            {columnTasks.map((task) => (
                                <TaskCard
                                    key={task.id}
                                    task={task}
                                    selected={selectedTask.id === task.id}
                                    onViewDetails={onViewDetails}
                                />
                            ))}
                        </div>
                    </div>
                );
            })}
        </section>
    );
}
