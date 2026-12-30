export type WorkspaceIconName =
    | 'overview'
    | 'employees'
    | 'chat'
    | 'meetings'
    | 'tasks'
    | 'projects'
    | 'monitor'
    | 'office';

interface WorkspaceIconProps {
    name: WorkspaceIconName;
}

const iconPaths: Record<WorkspaceIconName, string> = {
    overview: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    employees:
        'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m6-9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm6-6.5a3.5 3.5 0 0 1 0 6.8m2 4.2a3.5 3.5 0 0 1 2 3.2V20',
    chat: 'M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.5-.7L4 20l1.4-3.5A7.2 7.2 0 0 1 4 12c0-4.1 3.6-7.5 8-7.5s8 3.1 8 7Z',
    meetings: 'M4 6h16v10H4zM8 16v4m8-4v4M7 10h3m4 0h3m-10 3h2m4 0h4',
    tasks: 'm5 12 4 4L19 6M4 4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4',
    projects: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    monitor:
        'M4 5h16v11H4zM8 20h8m-4-4v4m-5-9 2 2 4-4 3 3',
    office: 'M4 20V5l8-2v17m0-12 8-2v14M2 20h20M7 8h2m-2 4h2m-2 4h2m8-2h2m-2 4h2',
};

export function WorkspaceIcon({ name }: WorkspaceIconProps) {
    return (
        <svg
            aria-hidden="true"
            className="h-[18px] w-[18px] shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d={iconPaths[name]} />
        </svg>
    );
}
