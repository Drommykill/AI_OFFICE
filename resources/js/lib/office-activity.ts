export type WorkPlanAgent =
    | 'atlas'
    | 'nova'
    | 'cipher'
    | 'pixel'
    | 'ledger'
    | 'sentinel'
    | 'grace';

export type OfficeTaskStatus =
    | 'pending'
    | 'processing'
    | 'completed'
    | 'failed'
    | 'blocked';

export interface OfficeActivityTask {
    id: number;
    task_key: string;
    title: string;
    assigned_agent: WorkPlanAgent;
    status: OfficeTaskStatus;
}

export type OfficeAgentDestination =
    | 'workstation'
    | 'meeting'
    | 'pantry'
    | 'research';

export interface OfficeAgentBehavior {
    action_id: string;
    destination: OfficeAgentDestination;
    partner: WorkPlanAgent | null;
    speech: string;
    created_at: number;
}

export interface OfficeWorkPlanSnapshot {
    id: number;
    status: 'approved' | 'processing';
    objective: string | null;
    tasks: OfficeActivityTask[];
}

export interface OfficeActivitySnapshot {
    work_plan: OfficeWorkPlanSnapshot | null;
    agents: Partial<Record<WorkPlanAgent, OfficeAgentBehavior | null>>;
}
