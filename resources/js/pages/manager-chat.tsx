import { Head } from '@inertiajs/react';
import { ManagerChatWindow } from '../components/manager-chat-window';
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
                        <p className="mb-1 text-[10px] font-semibold tracking-[0.18em] text-[#d6ac5f] uppercase">
                            Komunikasi Direktur
                        </p>
                        <h1 className="text-2xl font-semibold text-white sm:text-3xl">
                            Ruang Chat Atlas
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                            Diskusikan pekerjaan dan rencana bersama Manager AI.
                        </p>
                    </div>
                    <span className="hidden border border-[#d6ac5f]/30 bg-[#d6ac5f]/[0.06] px-2.5 py-1 text-[9px] font-semibold tracking-[0.12em] text-[#d6ac5f] uppercase sm:inline-flex">
                        Atlas / 01
                    </span>
                </section>

                <ManagerChatWindow />
            </DirectorLayout>
        </>
    );
}
