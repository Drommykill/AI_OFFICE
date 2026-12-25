import { Link } from '@inertiajs/react';

const navigation = [
    { label: 'Overview', href: '/director' },
    { label: 'AI Employees', href: '/employees' },
    { label: 'Manager Chat', href: '/manager' },
    { label: 'Task Management', href: '/tasks' },
    { label: 'Virtual Office', href: '/office' },
    { label: 'Workspace', disabled: true },
    { label: 'Settings', disabled: true },
] as const;

interface DirectorSidebarProps {
    activeRoute?: string;
}

export function DirectorSidebar({
    activeRoute = '/director',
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
                <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-600 uppercase">
                    Workspace
                </p>
                <div className="space-y-1">
                    {navigation.map((item) => {
                        if ('disabled' in item && item.disabled) {
                            return (
                                <span
                                    key={item.label}
                                    aria-disabled="true"
                                    className="flex h-10 items-center rounded-md px-3 text-sm text-slate-600"
                                >
                                    {item.label}
                                </span>
                            );
                        }

                        const href = 'href' in item ? item.href : undefined;
                        const active = href === activeRoute;

                        if (!href) {
                            return null;
                        }

                        return (
                            <Link
                                key={item.label}
                                href={href}
                                className={
                                    active
                                        ? 'flex h-10 items-center rounded-md border-l-2 border-cyan-400 bg-cyan-400/[0.08] px-3 text-sm font-medium text-cyan-200'
                                        : 'flex h-10 items-center rounded-md px-3 text-sm text-slate-400 transition-colors hover:bg-slate-800/50 hover:text-slate-200'
                                }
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
