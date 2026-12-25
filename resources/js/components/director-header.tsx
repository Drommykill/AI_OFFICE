interface DirectorHeaderProps {
    title?: string;
    subtitle?: string;
}

export function DirectorHeader({
    title = 'Overview',
    subtitle = 'Director workspace',
}: DirectorHeaderProps) {
    return (
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-slate-800/90 bg-[#09111f]/95 px-4 backdrop-blur sm:px-6 lg:px-8">
            <div>
                <p className="text-sm font-semibold text-slate-100">{title}</p>
                <p className="text-xs text-slate-500">{subtitle}</p>
            </div>

            <div className="flex items-center gap-3">
                <div className="hidden items-center gap-2 rounded-md border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-400 sm:flex">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]" />
                    System operational
                </div>
                <div className="grid h-9 w-9 place-items-center rounded-full border border-slate-700 bg-slate-800 text-xs font-semibold text-slate-200">
                    DR
                </div>
            </div>
        </header>
    );
}
