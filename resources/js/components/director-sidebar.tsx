import { Link } from '@inertiajs/react';
import type { MouseEvent } from 'react';

const navigation = [
    { label: 'Overview', href: '/director' },
    { label: 'AI Employees', href: '/employees' },
    { label: 'Manager Chat', href: '/manager' },
    { label: 'Ruang Rapat AI', href: '/meeting-room' },
    { label: 'Task Management', href: '/tasks' },
    { label: 'Virtual Office', href: '/office' },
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
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-slate-800/90 bg-[#0b1526] lg:flex">
            <div className="flex h-[72px] items-center border-b border-slate-800/90 px-6">
                <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-sm font-semibold text-cyan-300">
                        AV
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-white">
                            AI Virtual Office
                        </p>
                        <p className="text-xs text-slate-500">
                            Director Console
                        </p>
                    </div>
                </div>
            </div>

            <nav className="flex-1 px-3 py-5" aria-label="Director navigation">
                <p className="mb-3 px-3 text-[9px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
                    Workspace <span className="text-[#d6ac5f]">/ 01</span>
                </p>
                <div className="space-y-1.5">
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
                                {item.label}
                            </Link>
                        );
                    })}
                </div>
            </nav>

            <div className="border-t border-slate-800/90 p-4">
                <div className="flex items-center gap-3 rounded-lg px-2 py-2">
                    <div className="grid h-8 w-8 place-items-center rounded-full bg-slate-700 text-xs font-semibold text-slate-200">
                        DR
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-200">
                            Director
                        </p>
                        <p className="text-xs text-slate-500">Administrator</p>
                    </div>
                </div>
            </div>
        </aside>
    );
}
