import { useState } from 'react';
import type { FormEvent } from 'react';

interface ManagerChatInputProps {
    onSend: (text: string) => void;
}

export function ManagerChatInput({ onSend }: ManagerChatInputProps) {
    const [draft, setDraft] = useState('');

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const text = draft.trim();

        if (!text) {
            return;
        }

        onSend(text);
        setDraft('');
    }

    return (
        <form
            onSubmit={handleSubmit}
            className="border-t border-slate-800 bg-[#0d192a] p-3 sm:p-4"
        >
            <div className="flex items-end gap-2">
                <label className="sr-only" htmlFor="manager-message">
                    Message Manager
                </label>
                <textarea
                    id="manager-message"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            event.currentTarget.form?.requestSubmit();
                        }
                    }}
                    rows={1}
                    placeholder="Write a message to Atlas..."
                    className="max-h-32 min-h-11 flex-1 resize-y rounded-md border border-slate-700 bg-slate-950/50 px-3 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-400/60"
                />
                <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="h-11 shrink-0 rounded-md bg-cyan-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-600"
                >
                    Send
                </button>
            </div>
        </form>
    );
}
