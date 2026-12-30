import { BrandMark } from './brand-mark';

interface DirectorHeaderProps {
    title?: string;
    subtitle?: string;
}

export function DirectorHeader({
    title = 'Overview',
    subtitle = 'Director workspace',
}: DirectorHeaderProps) {
    return (
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-slate-800/90 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
                <BrandMark className="h-9 w-9 shrink-0 text-[#5b7362] lg:hidden" />
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">
                        {title}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                        {subtitle}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <div className="hidden items-center gap-2 rounded-full border border-slate-800 bg-slate-50 px-3 py-2 text-xs text-slate-400 sm:flex">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    System operational
                </div>
                <div className="grid h-9 w-9 place-items-center rounded-full border border-slate-800 bg-slate-50 text-xs font-semibold text-slate-300">
                    DR
                </div>
            </div>
        </header>
    );
}
