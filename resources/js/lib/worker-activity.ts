export type WorkerRole =
    | 'atlas'
    | 'nova'
    | 'cipher'
    | 'pixel'
    | 'ledger'
    | 'sentinel'
    | 'grace';

export type WorkerStatus =
    | 'idle'
    | 'queued'
    | 'waiting'
    | 'thinking'
    | 'working'
    | 'blocked'
    | 'failed';

export interface WorkerSnapshot {
    role: WorkerRole;
    name: string;
    model: string;
    status: WorkerStatus;
    focus: string | null;
    queue: string | null;
    started_at: string | null;
    elapsed_seconds: number | null;
    queue_wait_seconds: number | null;
    eta_seconds: number | null;
    eta_basis: 'history' | 'baseline' | null;
    last_reply_duration_seconds: number | null;
    last_reply_duration_kind: 'ai' | 'end_to_end' | null;
    error_type: string | null;
}

export interface WorkerTaskSnapshot {
    id: number;
    title: string;
    assigned_agent: WorkerRole;
    status: string;
    summary: string | null;
    duration_seconds: number | null;
    duration_kind: 'ai' | 'end_to_end' | null;
    error_message: string | null;
    files: string[];
}

export interface WorkerWorkPlanSnapshot {
    id: number;
    objective: string;
    status: string;
    progress: {
        completed: number;
        total: number;
    };
    tasks: WorkerTaskSnapshot[];
}

export interface WorkerActivitySnapshot {
    workers: Record<WorkerRole, WorkerSnapshot>;
    work_plans: WorkerWorkPlanSnapshot[];
    updated_at: string;
}
