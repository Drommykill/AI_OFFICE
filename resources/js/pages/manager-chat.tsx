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
                subtitle="Atlas · Demo conversation"
            >
                <section className="mb-5 flex items-end justify-between gap-4">
                    <div>
                        <p className="mb-1 text-xs font-medium tracking-[0.16em] text-cyan-400 uppercase">
                            Director communication
                        </p>
                        <h1 className="text-2xl font-semibold text-white sm:text-3xl">
                            Atlas Manager Chat
                        </h1>
                    </div>
                    <span className="hidden rounded-md border border-slate-700 bg-slate-900/50 px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase sm:inline-flex">
                        Demo
                    </span>
                </section>

                <ManagerChatWindow />
            </DirectorLayout>
        </>
    );
}
