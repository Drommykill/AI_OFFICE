import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { DirectorHeader } from '../components/director-header';
import { DirectorSidebar } from '../components/director-sidebar';
import type { WorkspaceIconName } from '../components/workspace-icon';
import { WorkspaceIcon } from '../components/workspace-icon';
import { useWorkspaceTransition } from '../components/workspace-transition';

const mobileNavigation = [
    { label: 'Overview', href: '/director', icon: 'overview' },
    { label: 'Employees', href: '/employees', icon: 'employees' },
    { label: 'Chat', href: '/manager', icon: 'chat' },
    { label: 'Meetings', href: '/meeting-room', icon: 'meetings' },
    { label: 'Tasks', href: '/tasks', icon: 'tasks' },
    { label: 'Projects', href: '/projects', icon: 'projects' },
    { label: 'Pantauan AI', href: '/ai-monitor', icon: 'monitor' },
    { label: 'Office', href: '/office', icon: 'office' },
] satisfies { label: string; href: string; icon: WorkspaceIconName }[];

interface DirectorLayoutProps {
    children: ReactNode;
    activeRoute?: string;
    title?: string;
    subtitle?: string;
}

export function DirectorLayout({
    children,
    activeRoute = '/director',
    title,
    subtitle,
}: DirectorLayoutProps) {
    const navigateWithTransition = useWorkspaceTransition();

    return (
        <div className="min-h-screen bg-[#f7f8f6] text-slate-100">
            <DirectorSidebar
                activeRoute={activeRoute}
                onNavigate={navigateWithTransition}
            />

            <div className="min-h-screen lg:pl-[256px]">
                <DirectorHeader title={title} subtitle={subtitle} />
                <nav
                    className="workspace-mobile-nav flex gap-1 overflow-x-auto border-b border-slate-800 bg-white px-3 py-2 lg:hidden"
                    aria-label="Workspace navigation"
                >
                    {mobileNavigation.map((item) => {
                        const active = item.href === activeRoute;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={(event) =>
                                    navigateWithTransition(
                                        item.href,
                                        item.label,
                                        event,
                                    )
                                }
                                aria-current={active ? 'page' : undefined}
                                className={`workspace-mobile-nav__link flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors ${
                                    active
                                        ? 'bg-[#edf1ed] font-semibold text-[#405748]'
                                        : 'text-slate-400 hover:bg-slate-50 hover:text-slate-100'
                                }`}
                            >
                                <WorkspaceIcon name={item.icon} />
                                <span className="workspace-mobile-nav__label">
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}
                </nav>
                <main className="px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
                    <div className="atlas-view-enter mx-auto max-w-[1440px]">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
