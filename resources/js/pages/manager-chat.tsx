import { Head } from '@inertiajs/react';
import { ManagerChatWindow } from '../components/manager-chat-window';
import { WorkerActivityMenu } from '../components/worker-activity-menu';
import { DirectorLayout } from '../layouts/director-layout';

export default function ManagerChat() {
    return (
        <>
            <Head title="Manager Chat" />
            <DirectorLayout
                activeRoute="/manager"
                title="Manager Chat"
                subtitle="Atlas · Manager AI Virtual Office"
            >
                <section className="mb-5 flex items-end justify-between gap-4">
                    <div>
                        <p className="mb-1 text-[10px] font-semibold tracking-[0.18em] text-[#5b7362] uppercase">
                            Komunikasi Direktur
                        </p>
                        <h1 className="text-2xl font-semibold text-slate-100 sm:text-3xl">
                            Ruang Chat Atlas
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                            Diskusikan pekerjaan dan rencana bersama Manager AI.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <WorkerActivityMenu />
                        <span className="hidden border border-[#5b7362]/30 bg-[#5b7362]/[0.06] px-2.5 py-1 text-[9px] font-semibold tracking-[0.12em] text-[#5b7362] uppercase sm:inline-flex">
                            Atlas / 01
                        </span>
                    </div>
                </section>

                <ManagerChatWindow />
            </DirectorLayout>
        </>
    );
}
