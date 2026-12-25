import { useState } from 'react';
import { ManagerChatInput } from './manager-chat-input';
import { ManagerMessageBubble } from './manager-message-bubble';
import type { ManagerChatMessage } from './manager-message-bubble';

const demoMessages: ManagerChatMessage[] = [
    {
        id: 1,
        sender: 'manager',
        text: 'Demo conversation started. Atlas is available as a planned Manager profile for this interface.',
        time: '09:30',
    },
    {
        id: 2,
        sender: 'director',
        text: 'Prepare a high-level plan for the next office tasks.',
        time: '09:31',
    },
];

export function ManagerChatWindow() {
    const [messages, setMessages] =
        useState<ManagerChatMessage[]>(demoMessages);

    function handleSend(text: string) {
        setMessages((currentMessages) => [
            ...currentMessages,
            {
                id: Date.now(),
                sender: 'director',
                text,
                time: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                }),
            },
        ]);
    }

    return (
        <section className="flex h-[calc(100vh-190px)] min-h-[560px] flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#0d192a]">
            <header className="flex items-center justify-between border-b border-slate-800 px-4 py-4 sm:px-5">
                <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/[0.08] text-sm font-semibold text-cyan-300">
                        AT
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-semibold text-slate-100">
                                Atlas
                            </h2>
                            <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                                Demo
                            </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Manager · Not Connected
                        </p>
                    </div>
                </div>

                {messages.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setMessages([])}
                        className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
                    >
                        Clear
                    </button>
                )}
            </header>

            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
                {messages.length === 0 ? (
                    <div className="flex h-full min-h-[360px] items-center justify-center text-center">
                        <div className="max-w-sm">
                            <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/[0.08] text-sm font-semibold text-cyan-300">
                                AT
                            </div>
                            <h3 className="mt-4 text-sm font-semibold text-slate-200">
                                Start a demo conversation
                            </h3>
                            <p className="mt-2 text-xs leading-5 text-slate-500">
                                This local interface is ready for Director
                                messages. Atlas is not connected to an AI
                                backend.
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-5">
                        {messages.map((message) => (
                            <ManagerMessageBubble
                                key={message.id}
                                message={message}
                            />
                        ))}
                    </div>
                )}
            </div>

            <ManagerChatInput onSend={handleSend} />
        </section>
    );
}
