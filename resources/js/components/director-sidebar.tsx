import { Link } from '@inertiajs/react';
import type { MouseEvent } from 'react';
import { BrandMark } from './brand-mark';
import { WorkspaceIcon } from './workspace-icon';

const navigation = [
    { label: 'Overview', href: '/director', icon: 'overview' },
    { label: 'AI Employees', href: '/employees', icon: 'employees' },
    { label: 'Manager Chat', href: '/manager', icon: 'chat' },
    { label: 'Ruang Rapat AI', href: '/meeting-room', icon: 'meetings' },
    { label: 'Task Management', href: '/tasks', icon: 'tasks' },
    { label: 'Projects', href: '/projects', icon: 'projects' },
    { label: 'Pantauan AI', href: '/ai-monitor', icon: 'monitor' },
    { label: 'Virtual Office', href: '/office', icon: 'office' },
] as const;

interface DirectorSidebarProps {
    activeRoute?: string;
    onNavigate: (href: string, label: string, event: MouseEvent) => void;
}

export function DirectorSidebar({
    activeRoute = '/director',
    onNavigate,
}: DirectorSidebarProps) {
    return (
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-[256px] flex-col border-r border-slate-800 bg-white lg:flex">
            <div className="flex h-[72px] items-center border-b border-slate-800 px-6">
                <div className="flex items-center gap-3">
                    <BrandMark className="h-10 w-10 text-[#5b7362]" />
                    <div>
                        <p className="text-sm font-semibold text-slate-100">
                            AI Virtual Company
                        </p>
                        <p className="text-xs text-slate-400">
                            Director workspace
                        </p>
                    </div>
                </div>
            </div>

            <nav className="flex-1 px-3 py-5" aria-label="Director navigation">
                <p className="mb-3 px-3 text-[9px] font-semibold tracking-[0.2em] text-slate-400 uppercase">
                    Workspace <span className="text-[#d6ac5f]">/ 01</span>
                </p>
                <div className="space-y-1">
                    {navigation.map((item) => {
                        const active = item.href === activeRoute;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={(event) =>
                                    onNavigate(item.href, item.label, event)
                                }
                                aria-current={active ? 'page' : undefined}
                                className={`workspace-nav-link ${active ? 'is-active' : ''}`}
                            >
                                <WorkspaceIcon name={item.icon} />
                                {item.label}
                            </Link>
                        );
                    })}
                </div>
            </nav>

            <div className="border-t border-slate-800 p-4">
                <div className="flex items-center gap-3 rounded-lg px-2 py-2">
                    <div className="grid h-9 w-9 place-items-center rounded-full border border-slate-800 bg-slate-900 text-xs font-semibold text-slate-300">
                        DR
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-200">
                            Director
                        </p>
                        <p className="text-xs text-slate-400">Administrator</p>
                    </div>
                </div>
            </div>
        </aside>
    );
}
