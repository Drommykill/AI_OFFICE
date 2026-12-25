import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';
import type {
    AtlasWorkPlan,
    AtlasChatMessage,
    AtlasConversation,
} from '../lib/atlas-chat-api';

interface AtlasChatPanelProps {
    onClose: () => void;
}

interface ConversationWorkPlanState {
    plans: AtlasWorkPlan[];
    selectedId: number | null;
    error: string | null;
}

export function AtlasChatPanel({ onClose }: AtlasChatPanelProps) {
    const [conversations, setConversations] = useState<AtlasConversation[]>([]);
    const [selectedConversationId, setSelectedConversationId] = useState<
        number | null
    >(null);
    const [messages, setMessages] = useState<AtlasChatMessage[]>([]);
    const [draft, setDraft] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoadingConversations, setIsLoadingConversations] = useState(true);
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);
    const [isCreatingConversation, setIsCreatingConversation] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [workPlansByConversation, setWorkPlansByConversation] = useState<
        Record<number, ConversationWorkPlanState>
    >({});
    const [isWorkPlanPanelOpen, setIsWorkPlanPanelOpen] = useState(false);
    const [isGeneratingWorkPlan, setIsGeneratingWorkPlan] = useState(false);
    const [updatingWorkPlanId, setUpdatingWorkPlanId] = useState<number | null>(
        null,
    );
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const activeWorkPlanState =
        selectedConversationId === null
            ? undefined
            : workPlansByConversation[selectedConversationId];
    const workPlans = activeWorkPlanState?.plans ?? [];
    const selectedWorkPlanId = activeWorkPlanState?.selectedId ?? null;
    const isLoadingWorkPlans =
        selectedConversationId !== null && activeWorkPlanState === undefined;
    const workPlanError = activeWorkPlanState?.error ?? null;
    const selectedWorkPlan =
        workPlans.find((workPlan) => workPlan.id === selectedWorkPlanId) ??
        null;

    useEffect(() => {
        let isMounted = true;

        atlasChatRequest<AtlasConversation[]>('/api/atlas/conversations')
            .then((response) => {
                if (!isMounted) {
                    return;
                }

                setConversations(response.data);

                if (response.data.length > 0) {
                    setSelectedConversationId(response.data[0].id);
                    setMessages(response.data[0].messages);
                }
            })
            .catch((loadError: unknown) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(loadError));
                }
            })
            .finally(() => {
                if (isMounted) {
                    setIsLoadingConversations(false);
                }
            });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (selectedConversationId === null) {
            return;
        }

        let isMounted = true;

        atlasChatRequest<AtlasWorkPlan[]>(
            `/api/atlas/conversations/${selectedConversationId}/work-plans`,
        )
            .then((response) => {
                if (!isMounted) {
                    return;
                }

                setWorkPlansByConversation((current) => ({
                    ...current,
                    [selectedConversationId]: {
                        plans: response.data,
                        selectedId: response.data[0]?.id ?? null,
                        error: null,
                    },
                }));
            })
            .catch((loadError: unknown) => {
                if (isMounted) {
                    setWorkPlansByConversation((current) => ({
                        ...current,
                        [selectedConversationId]: {
                            plans: [],
                            selectedId: null,
                            error: getAtlasChatErrorMessage(loadError),
                        },
                    }));
                }
            });

        return () => {
            isMounted = false;
        };
    }, [selectedConversationId]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [isSending, messages]);

    const openConversation = useCallback(async (conversationId: number) => {
        setSelectedConversationId(conversationId);
        setMessages([]);
        setIsLoadingMessages(true);
        setError(null);

        try {
            const response = await atlasChatRequest<AtlasConversation>(
                `/api/atlas/conversations/${conversationId}`,
            );
            setMessages(response.data.messages);
        } catch (loadError) {
            setError(getAtlasChatErrorMessage(loadError));
        } finally {
            setIsLoadingMessages(false);
        }
    }, []);

    async function createConversation() {
        setIsCreatingConversation(true);
        setError(null);

        try {
            const response = await atlasChatRequest<AtlasConversation>(
                '/api/atlas/conversations',
                'POST',
                {},
            );
            const conversation = response.data;

            setConversations((current) => [conversation, ...current]);
            setSelectedConversationId(conversation.id);
            setMessages(conversation.messages);
        } catch (createError) {
            setError(getAtlasChatErrorMessage(createError));
        } finally {
            setIsCreatingConversation(false);
        }
    }

    async function createWorkPlan() {
        if (!selectedConversationId || isGeneratingWorkPlan) {
            return;
        }

        setIsGeneratingWorkPlan(true);
        setIsWorkPlanPanelOpen(true);

        try {
            const response = await atlasChatRequest<AtlasWorkPlan>(
                `/api/atlas/conversations/${selectedConversationId}/work-plans`,
                'POST',
                {},
            );

            setWorkPlansByConversation((current) => {
                const conversationWorkPlans = current[
                    selectedConversationId
                ] ?? {
                    plans: [],
                    selectedId: null,
                    error: null,
                };

                return {
                    ...current,
                    [selectedConversationId]: {
                        plans: [response.data, ...conversationWorkPlans.plans],
                        selectedId: response.data.id,
                        error: null,
                    },
                };
            });
        } catch (generateError) {
            setWorkPlansByConversation((current) => {
                const conversationWorkPlans = current[
                    selectedConversationId
                ] ?? {
                    plans: [],
                    selectedId: null,
                    error: null,
                };

                return {
                    ...current,
                    [selectedConversationId]: {
                        ...conversationWorkPlans,
                        error: getAtlasChatErrorMessage(generateError),
                    },
                };
            });
        } finally {
            setIsGeneratingWorkPlan(false);
        }
    }

    async function updateWorkPlanStatus(
        workPlan: AtlasWorkPlan,
        action: 'approve' | 'reject',
    ) {
        setUpdatingWorkPlanId(workPlan.id);

        try {
            const response = await atlasChatRequest<AtlasWorkPlan>(
                `/api/work-plans/${workPlan.id}/${action}`,
                'POST',
                {},
            );

            setWorkPlansByConversation((current) => {
                const conversationWorkPlans = current[workPlan.conversation_id];

                if (!conversationWorkPlans) {
                    return current;
                }

                return {
                    ...current,
                    [workPlan.conversation_id]: {
                        ...conversationWorkPlans,
                        plans: conversationWorkPlans.plans.map(
                            (currentWorkPlan) =>
                                currentWorkPlan.id === response.data.id
                                    ? response.data
                                    : currentWorkPlan,
                        ),
                        error: null,
                    },
                };
            });
        } catch (updateError) {
            setWorkPlansByConversation((current) => {
                const conversationWorkPlans = current[workPlan.conversation_id];

                if (!conversationWorkPlans) {
                    return current;
                }

                return {
                    ...current,
                    [workPlan.conversation_id]: {
                        ...conversationWorkPlans,
                        error: getAtlasChatErrorMessage(updateError),
                    },
                };
            });
        } finally {
            setUpdatingWorkPlanId(null);
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const content = draft.trim();

        if (!selectedConversationId || content.length === 0 || isSending) {
            return;
        }

        setIsSending(true);
        setError(null);

        try {
            const response = await atlasChatRequest<{
                director_message: AtlasChatMessage;
                atlas_message: AtlasChatMessage;
            }>(
                `/api/atlas/conversations/${selectedConversationId}/messages`,
                'POST',
                { content },
            );
            const newMessages = [
                response.data.director_message,
                response.data.atlas_message,
            ];

            setMessages((current) => [...current, ...newMessages]);
            setConversations((current) =>
                current.map((conversation) =>
                    conversation.id === selectedConversationId
                        ? {
                              ...conversation,
                              messages: [
                                  ...conversation.messages,
                                  ...newMessages,
                              ],
                          }
                        : conversation,
                ),
            );
            setDraft('');
        } catch (sendError) {
            setError(getAtlasChatErrorMessage(sendError));
        } finally {
            setIsSending(false);
        }
    }

    return (
        <aside
            id="atlas-chat-panel"
            aria-label="Atlas Chat"
            className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-[440px] flex-col border-l border-[#2e3047]/20 bg-[#f2e8cf] text-[#2e3047] shadow-2xl"
        >
            <header className="flex items-center justify-between border-b border-[#2e3047]/15 bg-white/80 px-4 py-3">
                <div>
                    <p className="text-[10px] font-semibold tracking-[0.16em] text-[#5aa9e6] uppercase">
                        Manager AI
                    </p>
                    <h2 className="text-lg font-semibold">Atlas Chat</h2>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-md border border-[#2e3047]/20 px-3 py-1.5 text-sm transition hover:bg-[#2e3047]/5"
                    aria-label="Tutup Atlas Chat"
                >
                    Tutup
                </button>
            </header>

            <div className="flex items-center justify-between gap-3 border-b border-[#2e3047]/10 px-4 py-3">
                <p className="text-xs font-semibold tracking-wide uppercase">
                    Percakapan
                </p>
                <button
                    type="button"
                    onClick={() => void createConversation()}
                    disabled={isCreatingConversation}
                    className="rounded-md bg-[#2e3047] px-3 py-2 text-xs font-semibold text-[#f2e8cf] transition hover:bg-[#2e3047]/90 disabled:cursor-wait disabled:opacity-60"
                >
                    {isCreatingConversation
                        ? 'Membuat...'
                        : '+ Percakapan baru'}
                </button>
            </div>

            <div className="max-h-36 shrink-0 overflow-y-auto border-b border-[#2e3047]/10 px-3 py-2">
                {isLoadingConversations ? (
                    <p className="px-2 py-3 text-xs text-[#2e3047]/60">
                        Memuat percakapan...
                    </p>
                ) : conversations.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-[#2e3047]/60">
                        Belum ada percakapan. Mulai yang baru untuk berbicara
                        dengan Atlas.
                    </p>
                ) : (
                    <ul className="space-y-1">
                        {conversations.map((conversation) => (
                            <li key={conversation.id}>
                                <button
                                    type="button"
                                    aria-pressed={
                                        conversation.id ===
                                        selectedConversationId
                                    }
                                    onClick={() =>
                                        void openConversation(conversation.id)
                                    }
                                    className={`w-full rounded-md px-3 py-2 text-left text-xs transition ${
                                        conversation.id ===
                                        selectedConversationId
                                            ? 'bg-[#2e3047] text-[#f2e8cf]'
                                            : 'hover:bg-white/70'
                                    }`}
                                >
                                    {conversation.title ??
                                        `Percakapan #${conversation.id}`}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <section className="shrink-0 border-b border-[#2e3047]/10">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold tracking-wide uppercase">
                            Work Plan
                            {workPlans.length > 0 && (
                                <span className="ml-1.5 text-[#5aa9e6]">
                                    {workPlans.length}
                                </span>
                            )}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#2e3047]/55">
                            Persetujuan tidak menjalankan tugas.
                        </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                setIsWorkPlanPanelOpen((isOpen) => !isOpen)
                            }
                            aria-expanded={isWorkPlanPanelOpen}
                            disabled={!selectedConversationId}
                            className="rounded-md border border-[#2e3047]/15 px-2.5 py-1.5 text-[10px] font-medium transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isWorkPlanPanelOpen ? 'Tutup' : 'Daftar'}
                        </button>
                        <button
                            type="button"
                            onClick={() => void createWorkPlan()}
                            disabled={
                                !selectedConversationId || isGeneratingWorkPlan
                            }
                            className="rounded-md bg-[#2e3047] px-2.5 py-1.5 text-[10px] font-semibold text-[#f2e8cf] transition hover:bg-[#2e3047]/90 disabled:cursor-wait disabled:opacity-50"
                        >
                            {isGeneratingWorkPlan ? 'Menyusun...' : '+ Buat'}
                        </button>
                    </div>
                </div>

                {isWorkPlanPanelOpen && (
                    <div className="max-h-[min(34vh,300px)] space-y-3 overflow-y-auto px-3 pb-3">
                        {workPlanError && (
                            <p
                                role="alert"
                                className="rounded-md border border-red-800/20 bg-red-100 px-3 py-2 text-xs leading-5 text-red-900"
                            >
                                {workPlanError}
                            </p>
                        )}

                        {isLoadingWorkPlans ? (
                            <p className="px-1 py-2 text-xs text-[#2e3047]/60">
                                Memuat work plan...
                            </p>
                        ) : workPlans.length === 0 ? (
                            <p className="px-1 py-2 text-xs leading-5 text-[#2e3047]/60">
                                Belum ada work plan untuk percakapan ini.
                            </p>
                        ) : (
                            <ul className="space-y-1.5">
                                {workPlans.map((workPlan) => (
                                    <li key={workPlan.id}>
                                        <button
                                            type="button"
                                            aria-pressed={
                                                workPlan.id ===
                                                selectedWorkPlanId
                                            }
                                            onClick={() => {
                                                if (
                                                    selectedConversationId ===
                                                    null
                                                ) {
                                                    return;
                                                }

                                                setWorkPlansByConversation(
                                                    (current) => {
                                                        const conversationWorkPlans =
                                                            current[
                                                                selectedConversationId
                                                            ];

                                                        if (
                                                            !conversationWorkPlans
                                                        ) {
                                                            return current;
                                                        }

                                                        return {
                                                            ...current,
                                                            [selectedConversationId]:
                                                                {
                                                                    ...conversationWorkPlans,
                                                                    selectedId:
                                                                        workPlan.id,
                                                                },
                                                        };
                                                    },
                                                );
                                            }}
                                            className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs transition ${
                                                workPlan.id ===
                                                selectedWorkPlanId
                                                    ? 'bg-[#2e3047] text-[#f2e8cf]'
                                                    : 'bg-white/50 hover:bg-white/80'
                                            }`}
                                        >
                                            <span className="truncate">
                                                {workPlan.plan.objective}
                                            </span>
                                            <span className="shrink-0 text-[9px] uppercase opacity-70">
                                                {workPlan.status}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}

                        {selectedWorkPlan && (
                            <article className="space-y-3 rounded-md border border-[#2e3047]/10 bg-white/70 p-3">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="text-xs font-semibold">
                                            {selectedWorkPlan.plan.objective}
                                        </h3>
                                        <span className="shrink-0 rounded border border-[#2e3047]/15 px-1.5 py-0.5 text-[9px] uppercase">
                                            {selectedWorkPlan.status}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[10px] leading-4 text-[#2e3047]/60">
                                        {selectedWorkPlan.plan.requirements.join(
                                            ' · ',
                                        )}
                                    </p>
                                </div>

                                <section>
                                    <h4 className="text-[10px] font-semibold uppercase">
                                        Tasks
                                    </h4>
                                    <ol className="mt-1.5 space-y-1.5">
                                        {selectedWorkPlan.plan.tasks.map(
                                            (task) => (
                                                <li
                                                    key={task.id}
                                                    className="border-l border-[#5aa9e6]/60 pl-2 text-[10px] leading-4"
                                                >
                                                    <span className="font-medium">
                                                        {task.title}
                                                    </span>
                                                    <span className="ml-1 text-[#2e3047]/60">
                                                        / {task.assigned_role}
                                                    </span>
                                                    {task.depends_on.length >
                                                        0 && (
                                                        <span className="block text-[#2e3047]/55">
                                                            Depends on:{' '}
                                                            {task.depends_on.join(
                                                                ', ',
                                                            )}
                                                        </span>
                                                    )}
                                                </li>
                                            ),
                                        )}
                                    </ol>
                                </section>

                                <div className="grid gap-2 text-[10px] leading-4">
                                    <p>
                                        <span className="font-semibold">
                                            Output:{' '}
                                        </span>
                                        {selectedWorkPlan.plan.expected_outputs.join(
                                            ' · ',
                                        )}
                                    </p>
                                    <p>
                                        <span className="font-semibold">
                                            Kriteria:{' '}
                                        </span>
                                        {selectedWorkPlan.plan.acceptance_criteria.join(
                                            ' · ',
                                        )}
                                    </p>
                                </div>

                                {selectedWorkPlan.status === 'draft' && (
                                    <div className="flex justify-end gap-2 border-t border-[#2e3047]/10 pt-2">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void updateWorkPlanStatus(
                                                    selectedWorkPlan,
                                                    'reject',
                                                )
                                            }
                                            disabled={
                                                updatingWorkPlanId !== null
                                            }
                                            className="rounded-md border border-red-800/20 px-2.5 py-1.5 text-[10px] font-medium text-red-800 transition hover:bg-red-50 disabled:opacity-50"
                                        >
                                            {updatingWorkPlanId ===
                                            selectedWorkPlan.id
                                                ? 'Menyimpan...'
                                                : 'Reject'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void updateWorkPlanStatus(
                                                    selectedWorkPlan,
                                                    'approve',
                                                )
                                            }
                                            disabled={
                                                updatingWorkPlanId !== null
                                            }
                                            className="rounded-md bg-[#5aa9e6] px-2.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#5aa9e6]/90 disabled:opacity-50"
                                        >
                                            {updatingWorkPlanId ===
                                            selectedWorkPlan.id
                                                ? 'Menyimpan...'
                                                : 'Approve'}
                                        </button>
                                    </div>
                                )}
                            </article>
                        )}
                    </div>
                )}
            </section>

            {error && (
                <p
                    role="alert"
                    className="mx-4 mt-3 rounded-md border border-red-800/20 bg-red-100 px-3 py-2 text-xs leading-5 text-red-900"
                >
                    {error}
                </p>
            )}

            <div className="flex min-h-0 flex-1 flex-col">
                <div
                    className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
                    aria-live="polite"
                >
                    {isLoadingMessages ? (
                        <p className="text-center text-xs text-[#2e3047]/60">
                            Memuat riwayat pesan...
                        </p>
                    ) : messages.length === 0 ? (
                        <div className="flex h-full min-h-32 items-center justify-center text-center">
                            <p className="max-w-64 text-sm leading-6 text-[#2e3047]/60">
                                Pilih atau buat percakapan, lalu kirim pesan
                                kepada Atlas.
                            </p>
                        </div>
                    ) : (
                        messages.map((message) => {
                            const isDirector =
                                message.sender_type === 'director';

                            return (
                                <article
                                    key={message.id}
                                    className={`max-w-[90%] rounded-lg px-3 py-2.5 text-sm leading-6 ${
                                        isDirector
                                            ? 'ml-auto bg-[#2e3047] text-[#f2e8cf]'
                                            : 'mr-auto border border-[#2e3047]/10 bg-white/80'
                                    }`}
                                >
                                    <p className="mb-1 text-[10px] font-semibold tracking-wide uppercase opacity-70">
                                        {isDirector ? 'Director' : 'Atlas'}
                                    </p>
                                    <p className="whitespace-pre-wrap">
                                        {message.content}
                                    </p>
                                </article>
                            );
                        })
                    )}
                    {isSending && (
                        <p className="mr-auto max-w-[90%] rounded-lg border border-[#2e3047]/10 bg-white/80 px-3 py-2.5 text-xs leading-5 text-[#2e3047]/70">
                            Atlas sedang menyusun jawaban. Model lokal mungkin
                            memerlukan waktu; mohon tunggu.
                        </p>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                <form
                    onSubmit={(event) => void handleSubmit(event)}
                    className="border-t border-[#2e3047]/15 bg-white/70 p-3"
                >
                    <label htmlFor="atlas-message" className="sr-only">
                        Pesan untuk Atlas
                    </label>
                    <textarea
                        id="atlas-message"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={4000}
                        rows={3}
                        placeholder="Tulis pesan untuk Atlas..."
                        disabled={!selectedConversationId || isSending}
                        className="w-full resize-none rounded-md border border-[#2e3047]/20 bg-white px-3 py-2 text-sm outline-none placeholder:text-[#2e3047]/40 focus:border-[#5aa9e6] disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-[10px] text-[#2e3047]/55">
                            {draft.length}/4000
                        </span>
                        <button
                            type="submit"
                            disabled={
                                !selectedConversationId ||
                                draft.trim().length === 0 ||
                                isSending
                            }
                            className="rounded-md bg-[#5aa9e6] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5aa9e6]/90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSending ? 'Mengirim...' : 'Kirim'}
                        </button>
                    </div>
                </form>
            </div>
        </aside>
    );
}
