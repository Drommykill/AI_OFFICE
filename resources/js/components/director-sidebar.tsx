import { Link } from '@inertiajs/react';
import type { MouseEvent } from 'react';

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
                    {navigation.map((item, index) => {
                        if ('disabled' in item && item.disabled) {
                            return (
                                <span
                                    key={item.label}
                                    aria-disabled="true"
                                    className="flex h-10 items-center gap-3 rounded-md px-3 text-[11px] text-slate-600"
                                >
                                    <span className="w-6 font-mono text-[9px] text-slate-700">
                                        —
                                    </span>
                                    <span>{item.label}</span>
                                    <span className="ml-auto text-[8px] tracking-[0.12em] uppercase">
                                        Soon
                                    </span>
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
                                onClick={(event) =>
                                    onNavigate(href, item.label, event)
                                }
                                aria-current={active ? 'page' : undefined}
                                style={{
                                    animationDelay: `${index * 55}ms`,
                                }}
                                className={`workspace-nav-link group ${active ? 'is-active' : ''}`}
                            >
                                <span
                                    aria-hidden="true"
                                    className="workspace-nav-link__wash"
                                />
                                <span className="relative w-6 font-mono text-[9px] text-[#d6ac5f]/70 transition-colors group-hover:text-[#f1d59c]">
                                    {String(index + 1).padStart(2, '0')}
                                </span>
                                <span className="relative flex-1">
                                    {item.label}
                                </span>
                                <span
                                    aria-hidden="true"
                                    className="relative text-sm text-[#d6ac5f] transition-transform duration-300 group-hover:translate-x-1"
                                >
                                    ↗
                                </span>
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
