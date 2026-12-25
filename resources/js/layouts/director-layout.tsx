import type { ReactNode } from 'react';
import { DirectorHeader } from '../components/director-header';
import { DirectorSidebar } from '../components/director-sidebar';
import { useWorkspaceTransition } from '../components/workspace-transition';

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
        <div className="min-h-screen bg-[#09111f] text-slate-100">
            <DirectorSidebar
                activeRoute={activeRoute}
                onNavigate={navigateWithTransition}
            />

            <div className="min-h-screen lg:pl-[248px]">
                <DirectorHeader title={title} subtitle={subtitle} />
                <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
                    <div className="atlas-view-enter mx-auto max-w-[1600px]">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
