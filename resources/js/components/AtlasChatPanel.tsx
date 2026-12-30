import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useAtlasConversationTitles } from '../hooks/use-atlas-conversation-titles';
import {
    atlasChatRequest,
    AtlasChatRequestError,
    conversationNeedsAiTitle,
    getAtlasChatErrorMessage,
    getAtlasChatErrorTypeMessage,
    getConversationTitleLabel,
} from '../lib/atlas-chat-api';
import type {
    AtlasWorkPlan,
    AtlasChatMessage,
    AtlasConversation,
    AtlasConversationTitle,
} from '../lib/atlas-chat-api';
import { startVisibilityAwarePolling } from '../lib/visibility-aware-polling';
import { BrandMark } from './brand-mark';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';
import { SuccessToast } from './success-toast';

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
    const [conversationToDelete, setConversationToDelete] =
        useState<AtlasConversation | null>(null);
    const [isDeletingConversation, setIsDeletingConversation] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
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
    const pendingMessageKey = messages
        .filter(
            (message) =>
                message.conversation_id === selectedConversationId &&
                (message.status === 'pending' ||
                    message.status === 'processing'),
        )
        .map((message) => message.id)
        .join(',');
    const pendingWorkPlanKey = workPlans
        .filter(
            (workPlan) =>
                workPlan.status === 'pending' ||
                workPlan.status === 'processing' ||
                workPlan.status === 'approved' ||
                workPlan.status === 'summarizing' ||
                workPlan.status === 'reporting',
        )
        .map((workPlan) => workPlan.id)
        .join(',');
    const updateConversationTitles = useCallback(
        (titles: AtlasConversationTitle[]) => {
            const titleById = new Map(
                titles.map(({ id, title, title_status }) => [
                    id,
                    { title, title_status },
                ]),
            );

            setConversations((current) =>
                current.map((conversation) => {
                    const title = titleById.get(conversation.id);

                    return title === undefined
                        ? conversation
                        : { ...conversation, ...title };
                }),
            );
        },
        [],
    );
    const handleTitleError = useCallback((message: string) => {
        setError(message);
    }, []);

    useAtlasConversationTitles({
        conversations,
        onTitlesUpdated: updateConversationTitles,
        onError: handleTitleError,
    });

    useEffect(() => {
        let isMounted = true;

        atlasChatRequest<AtlasConversation[]>('/atlas/conversations')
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
        if (selectedConversationId === null || pendingMessageKey === '') {
            return;
        }

        const conversationId = selectedConversationId;
        let isMounted = true;
        const messageIds = pendingMessageKey.split(',').map(Number);

        async function pollMessages() {
            try {
                const updates = await Promise.all(
                    messageIds.map((messageId) =>
                        atlasChatRequest<{
                            message: AtlasChatMessage;
                            reply: AtlasChatMessage | null;
                        }>(
                            `/atlas/conversations/${conversationId}/messages/${messageId}`,
                        ),
                    ),
                );

                if (!isMounted) {
                    return;
                }

                const updatedMessages = updates.flatMap((response) =>
                    response.data.reply === null
                        ? [response.data.message]
                        : [response.data.message, response.data.reply],
                );

                setMessages((current) => {
                    const byId = new Map(
                        current.map((message) => [message.id, message]),
                    );

                    for (const message of updatedMessages) {
                        byId.set(message.id, message);
                    }

                    return [...byId.values()].sort(
                        (left, right) => left.id - right.id,
                    );
                });
                setConversations((current) =>
                    current.map((conversation) =>
                        conversation.id === conversationId
                            ? {
                                  ...conversation,
                                  messages: updatedMessages.reduce(
                                      (existing, message) => {
                                          const index = existing.findIndex(
                                              (currentMessage) =>
                                                  currentMessage.id ===
                                                  message.id,
                                          );

                                          if (index === -1) {
                                              return [...existing, message];
                                          }

                                          return existing.map(
                                              (currentMessage, currentIndex) =>
                                                  currentIndex === index
                                                      ? message
                                                      : currentMessage,
                                          );
                                      },
                                      conversation.messages,
                                  ),
                              }
                            : conversation,
                    ),
                );
            } catch (pollError) {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(pollError));
                }
            }
        }

        const stopPolling = startVisibilityAwarePolling(
            pollMessages,
            3000,
            (error) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(error));
                }
            },
        );

        return () => {
            isMounted = false;
            stopPolling();
        };
    }, [pendingMessageKey, selectedConversationId]);

    useEffect(() => {
        if (selectedConversationId === null) {
            return;
        }

        let isMounted = true;

        atlasChatRequest<AtlasWorkPlan[]>(
            `/atlas/conversations/${selectedConversationId}/work-plans`,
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
        if (selectedConversationId === null || pendingWorkPlanKey === '') {
            return;
        }

        const conversationId = selectedConversationId;
        let isMounted = true;
        const workPlanIds = pendingWorkPlanKey.split(',').map(Number);

        async function pollWorkPlans() {
            try {
                const updates = await Promise.all(
                    workPlanIds.map((workPlanId) =>
                        atlasChatRequest<AtlasWorkPlan>(
                            `/work-plans/${workPlanId}`,
                        ),
                    ),
                );

                if (!isMounted) {
                    return;
                }

                setWorkPlansByConversation((current) => {
                    const state = current[conversationId] ?? {
                        plans: [],
                        selectedId: null,
                        error: null,
                    };
                    const updatedPlans = new Map(
                        updates.map(({ data }) => [data.id, data]),
                    );

                    return {
                        ...current,
                        [conversationId]: {
                            ...state,
                            plans: state.plans.map(
                                (workPlan) =>
                                    updatedPlans.get(workPlan.id) ?? workPlan,
                            ),
                        },
                    };
                });
            } catch (pollError) {
                if (
                    isMounted &&
                    pollError instanceof AtlasChatRequestError &&
                    pollError.status === 404
                ) {
                    try {
                        const response = await atlasChatRequest<
                            AtlasWorkPlan[]
                        >(`/atlas/conversations/${conversationId}/work-plans`);

                        if (!isMounted) {
                            return;
                        }

                        setWorkPlansByConversation((current) => {
                            const state = current[conversationId];

                            if (state === undefined) {
                                return current;
                            }

                            const selectedId =
                                state.selectedId !== null &&
                                response.data.some(
                                    (workPlan) =>
                                        workPlan.id === state.selectedId,
                                )
                                    ? state.selectedId
                                    : (response.data[0]?.id ?? null);

                            return {
                                ...current,
                                [conversationId]: {
                                    ...state,
                                    plans: response.data,
                                    selectedId,
                                    error: null,
                                },
                            };
                        });
                    } catch (refreshError) {
                        if (isMounted) {
                            setWorkPlansByConversation((current) => {
                                const state = current[conversationId];

                                return state
                                    ? {
                                          ...current,
                                          [conversationId]: {
                                              ...state,
                                              error: getAtlasChatErrorMessage(
                                                  refreshError,
                                              ),
                                          },
                                      }
                                    : current;
                            });
                        }
                    }
                } else if (isMounted) {
                    setWorkPlansByConversation((current) => {
                        const state = current[conversationId];

                        return state
                            ? {
                                  ...current,
                                  [conversationId]: {
                                      ...state,
                                      error: getAtlasChatErrorMessage(
                                          pollError,
                                      ),
                                  },
                              }
                            : current;
                    });
                }
            }
        }

        const stopPolling = startVisibilityAwarePolling(
            pollWorkPlans,
            3000,
            (error) => {
                if (isMounted) {
                    setWorkPlansByConversation((current) => {
                        const state = current[conversationId];

                        return state
                            ? {
                                  ...current,
                                  [conversationId]: {
                                      ...state,
                                      error: getAtlasChatErrorMessage(error),
                                  },
                              }
                            : current;
                    });
                }
            },
        );

        return () => {
            isMounted = false;
            stopPolling();
        };
    }, [pendingWorkPlanKey, selectedConversationId]);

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
                `/atlas/conversations/${conversationId}`,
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
                '/atlas/conversations',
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

    async function deleteConversation() {
        if (conversationToDelete === null || isDeletingConversation) {
            return;
        }

        const deletedConversationId = conversationToDelete.id;
        setIsDeletingConversation(true);
        setError(null);

        try {
            await atlasChatRequest<{ deleted: boolean }>(
                `/atlas/conversations/${deletedConversationId}`,
                'DELETE',
            );

            const remainingConversations = conversations.filter(
                (conversation) => conversation.id !== deletedConversationId,
            );
            setConversations(remainingConversations);
            setWorkPlansByConversation((current) => {
                const next = { ...current };
                delete next[deletedConversationId];

                return next;
            });

            if (selectedConversationId === deletedConversationId) {
                const nextConversation = remainingConversations[0];
                setSelectedConversationId(nextConversation?.id ?? null);
                setMessages(nextConversation?.messages ?? []);
                setIsLoadingMessages(false);
            }

            setConversationToDelete(null);
            setToastMessage('Riwayat chat berhasil dihapus.');
        } catch (deleteError) {
            setError(getAtlasChatErrorMessage(deleteError));
        } finally {
            setIsDeletingConversation(false);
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
                `/atlas/conversations/${selectedConversationId}/work-plans`,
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
        action: 'approve' | 'reject' | 'retry',
    ) {
        setUpdatingWorkPlanId(workPlan.id);

        try {
            const response = await atlasChatRequest<AtlasWorkPlan>(
                `/work-plans/${workPlan.id}/${action}`,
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
            const response = await atlasChatRequest<AtlasChatMessage>(
                `/atlas/conversations/${selectedConversationId}/messages`,
                'POST',
                { content },
            );
            const newMessages = [response.data];

            setMessages((current) => [...current, ...newMessages]);
            setConversations((current) =>
                current.map((conversation) =>
                    conversation.id === selectedConversationId
                        ? {
                              ...conversation,
                              title_status: conversationNeedsAiTitle(
                                  conversation,
                              )
                                  ? 'pending'
                                  : conversation.title_status,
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
            className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-[440px] flex-col border-l border-[#29322c]/20 bg-[#f7f8f6] text-[#29322c] shadow-2xl"
        >
            <header className="flex items-center justify-between border-b border-[#29322c]/15 bg-white/80 px-4 py-3">
                <div className="flex items-center gap-3">
                    <BrandMark className="h-9 w-9 text-[#5b7362]" />
                    <div>
                        <p className="text-[10px] font-semibold tracking-[0.16em] text-[#5b7362] uppercase">
                            Manager AI
                        </p>
                        <h2 className="text-lg font-semibold">Atlas Chat</h2>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-md border border-[#29322c]/20 px-3 py-1.5 text-sm transition hover:bg-[#29322c]/5"
                    aria-label="Tutup Atlas Chat"
                >
                    Tutup
                </button>
            </header>

            <div className="flex items-center justify-between gap-3 border-b border-[#29322c]/10 px-4 py-3">
                <p className="text-xs font-semibold tracking-wide uppercase">
                    Percakapan
                </p>
                <button
                    type="button"
                    onClick={() => void createConversation()}
                    disabled={isCreatingConversation}
                    className="rounded-md bg-[#29322c] px-3 py-2 text-xs font-semibold text-[#f7f8f6] transition hover:bg-[#29322c]/90 disabled:cursor-wait disabled:opacity-60"
                >
                    {isCreatingConversation
                        ? 'Membuat...'
                        : '+ Percakapan baru'}
                </button>
            </div>

            <div className="max-h-36 shrink-0 overflow-y-auto border-b border-[#29322c]/10 px-3 py-2">
                {isLoadingConversations ? (
                    <p className="px-2 py-3 text-xs text-[#29322c]/60">
                        Memuat percakapan...
                    </p>
                ) : conversations.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-[#29322c]/60">
                        Belum ada percakapan. Mulai yang baru untuk berbicara
                        dengan Atlas.
                    </p>
                ) : (
                    <ul className="space-y-1">
                        {conversations.map((conversation) => (
                            <li
                                key={conversation.id}
                                className={`group flex items-center gap-1 rounded-md transition ${
                                    conversation.id === selectedConversationId
                                        ? 'bg-[#29322c] text-[#f7f8f6]'
                                        : 'hover:bg-white/70'
                                }`}
                            >
                                <button
                                    type="button"
                                    aria-pressed={
                                        conversation.id ===
                                        selectedConversationId
                                    }
                                    onClick={() =>
                                        void openConversation(conversation.id)
                                    }
                                    className="min-w-0 flex-1 truncate rounded-md px-3 py-2 text-left text-xs"
                                >
                                    {getConversationTitleLabel(conversation)}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setError(null);
                                        setConversationToDelete(conversation);
                                    }}
                                    aria-label={`Hapus riwayat ${getConversationTitleLabel(conversation)}`}
                                    className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded border border-rose-300/20 text-xs text-rose-700 opacity-100 transition hover:border-rose-400/50 hover:bg-rose-100 sm:opacity-0 sm:group-hover:opacity-100"
                                >
                                    ×
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <section className="shrink-0 border-b border-[#29322c]/10">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold tracking-wide uppercase">
                            Work Plan
                            {workPlans.length > 0 && (
                                <span className="ml-1.5 text-[#5b7362]">
                                    {workPlans.length}
                                </span>
                            )}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#29322c]/55">
                            Persetujuan menjalankan sub-task terisolasi; tidak
                            mengubah file secara otomatis.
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
                            className="rounded-md border border-[#29322c]/15 px-2.5 py-1.5 text-[10px] font-medium transition hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isWorkPlanPanelOpen ? 'Tutup' : 'Daftar'}
                        </button>
                        <button
                            type="button"
                            onClick={() => void createWorkPlan()}
                            disabled={
                                !selectedConversationId || isGeneratingWorkPlan
                            }
                            className="rounded-md bg-[#29322c] px-2.5 py-1.5 text-[10px] font-semibold text-[#f7f8f6] transition hover:bg-[#29322c]/90 disabled:cursor-wait disabled:opacity-50"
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
                            <p className="px-1 py-2 text-xs text-[#29322c]/60">
                                Memuat work plan...
                            </p>
                        ) : workPlans.length === 0 ? (
                            <p className="px-1 py-2 text-xs leading-5 text-[#29322c]/60">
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
                                                    ? 'bg-[#29322c] text-[#f7f8f6]'
                                                    : 'bg-white/50 hover:bg-white/80'
                                            }`}
                                        >
                                            <span className="truncate">
                                                {workPlan.plan?.objective ??
                                                    (workPlan.status ===
                                                    'failed'
                                                        ? 'Work plan gagal'
                                                        : 'Atlas sedang menyusun...')}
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
                            <article className="space-y-3 rounded-md border border-[#29322c]/10 bg-white/70 p-3">
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="text-xs font-semibold">
                                            {selectedWorkPlan.plan?.objective ??
                                                (selectedWorkPlan.status ===
                                                'failed'
                                                    ? 'Work plan gagal'
                                                    : 'Atlas sedang menyusun work plan...')}
                                        </h3>
                                        <span className="shrink-0 rounded border border-[#29322c]/15 px-1.5 py-0.5 text-[9px] uppercase">
                                            {selectedWorkPlan.status}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[10px] leading-4 text-[#29322c]/60">
                                        {selectedWorkPlan.plan?.requirements.join(
                                            ' · ',
                                        )}
                                    </p>
                                </div>

                                {selectedWorkPlan.plan ? (
                                    <>
                                        <section>
                                            <h4 className="text-[10px] font-semibold uppercase">
                                                Tasks
                                            </h4>
                                            <ol className="mt-1.5 space-y-1.5">
                                                {selectedWorkPlan.plan.tasks.map(
                                                    (task) => (
                                                        <li
                                                            key={task.id}
                                                            className="border-l border-[#5b7362]/60 pl-2 text-[10px] leading-4"
                                                        >
                                                            <span className="font-medium">
                                                                {task.title}
                                                            </span>
                                                            <span className="ml-1 text-[#29322c]/60">
                                                                /{' '}
                                                                {
                                                                    task.assigned_role
                                                                }
                                                            </span>
                                                            {task.depends_on
                                                                .length > 0 && (
                                                                <span className="block text-[#29322c]/55">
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
                                    </>
                                ) : selectedWorkPlan.status === 'failed' ? (
                                    <p
                                        role="alert"
                                        className="text-xs leading-5 text-red-800"
                                    >
                                        {selectedWorkPlan.error_message ??
                                            getAtlasChatErrorTypeMessage(
                                                selectedWorkPlan.error_type,
                                            )}
                                    </p>
                                ) : (
                                    <p className="text-xs text-[#29322c]/60">
                                        {selectedWorkPlan.status ===
                                            'summarizing' ||
                                        selectedWorkPlan.status === 'reporting'
                                            ? 'Atlas sedang merangkum hasil untuk Director.'
                                            : 'Permintaan masuk antrean. Model lokal mungkin memerlukan waktu.'}
                                    </p>
                                )}

                                {selectedWorkPlan.tasks.length > 0 && (
                                    <section className="space-y-2 border-t border-[#29322c]/10 pt-2">
                                        <h4 className="text-[10px] font-semibold uppercase">
                                            Eksekusi sub-task
                                        </h4>
                                        <ul className="space-y-2">
                                            {selectedWorkPlan.tasks.map(
                                                (task) => (
                                                    <li
                                                        key={task.id}
                                                        className="rounded border border-[#29322c]/10 bg-white/70 p-2 text-[10px] leading-4"
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-semibold">
                                                                {task.title}
                                                            </span>
                                                            <span className="shrink-0 uppercase">
                                                                {
                                                                    task.assigned_agent
                                                                }
                                                                {' / '}
                                                                {task.status}
                                                            </span>
                                                        </div>
                                                        {task.output_summary && (
                                                            <p className="mt-1">
                                                                {
                                                                    task.output_summary
                                                                }
                                                            </p>
                                                        )}
                                                        {task.error_message && (
                                                            <p
                                                                role="alert"
                                                                className="mt-1 text-red-800"
                                                            >
                                                                {
                                                                    task.error_message
                                                                }
                                                            </p>
                                                        )}
                                                        {task.artifact_payload && (
                                                            <details className="mt-1">
                                                                <summary className="cursor-pointer font-semibold">
                                                                    Artifact
                                                                    payload:{' '}
                                                                    {
                                                                        task
                                                                            .artifact_payload
                                                                            .name
                                                                    }
                                                                </summary>
                                                                <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap">
                                                                    {
                                                                        task
                                                                            .artifact_payload
                                                                            .content
                                                                    }
                                                                </pre>
                                                            </details>
                                                        )}
                                                    </li>
                                                ),
                                            )}
                                        </ul>
                                    </section>
                                )}

                                {selectedWorkPlan.report && (
                                    <section className="border-t border-[#29322c]/10 pt-2">
                                        <h4 className="text-[10px] font-semibold uppercase">
                                            Laporan Atlas untuk Director
                                        </h4>
                                        <p className="mt-1 text-xs leading-5 whitespace-pre-wrap">
                                            {selectedWorkPlan.report}
                                        </p>
                                    </section>
                                )}

                                {selectedWorkPlan.status === 'draft' &&
                                    selectedWorkPlan.plan !== null && (
                                        <div className="flex justify-end gap-2 border-t border-[#29322c]/10 pt-2">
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
                                                className="rounded-md bg-[#5b7362] px-2.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#5b7362]/90 disabled:opacity-50"
                                            >
                                                {updatingWorkPlanId ===
                                                selectedWorkPlan.id
                                                    ? 'Menyimpan...'
                                                    : 'Approve'}
                                            </button>
                                        </div>
                                    )}

                                {selectedWorkPlan.status === 'failed' &&
                                    selectedWorkPlan.tasks.some(
                                        (task) =>
                                            task.status === 'failed' ||
                                            task.status === 'blocked',
                                    ) && (
                                        <div className="flex justify-end border-t border-[#29322c]/10 pt-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void updateWorkPlanStatus(
                                                        selectedWorkPlan,
                                                        'retry',
                                                    )
                                                }
                                                disabled={
                                                    updatingWorkPlanId !== null
                                                }
                                                className="rounded-md bg-[#5b7362] px-2.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#5b7362]/90 disabled:opacity-50"
                                            >
                                                {updatingWorkPlanId ===
                                                selectedWorkPlan.id
                                                    ? 'Menyiapkan ulang...'
                                                    : 'Coba ulang task gagal'}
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
                        <p className="text-center text-xs text-[#29322c]/60">
                            Memuat riwayat pesan...
                        </p>
                    ) : messages.length === 0 ? (
                        <div className="flex h-full min-h-32 items-center justify-center text-center">
                            <p className="max-w-64 text-sm leading-6 text-[#29322c]/60">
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
                                            ? 'ml-auto bg-[#29322c] text-[#f7f8f6]'
                                            : 'mr-auto border border-[#29322c]/10 bg-white/80'
                                    }`}
                                >
                                    <p className="mb-1 text-[10px] font-semibold tracking-wide uppercase opacity-70">
                                        {isDirector ? 'Director' : 'Atlas'}
                                    </p>
                                    <p className="whitespace-pre-wrap">
                                        {message.content}
                                    </p>
                                    {message.status === 'pending' ||
                                    message.status === 'processing' ? (
                                        <p className="mt-2 text-xs leading-5 opacity-75">
                                            {message.status === 'pending'
                                                ? 'Menunggu worker antrean. Model lokal mungkin memerlukan waktu.'
                                                : 'Atlas sedang menyusun jawaban. Mohon tunggu.'}
                                        </p>
                                    ) : message.status === 'failed' ? (
                                        <p
                                            role="alert"
                                            className="mt-2 text-xs leading-5 text-red-200"
                                        >
                                            {message.error_message ??
                                                getAtlasChatErrorTypeMessage(
                                                    message.error_type,
                                                )}
                                        </p>
                                    ) : null}
                                </article>
                            );
                        })
                    )}
                    {isSending && (
                        <p className="mr-auto max-w-[90%] rounded-lg border border-[#29322c]/10 bg-white/80 px-3 py-2.5 text-xs leading-5 text-[#29322c]/70">
                            Atlas sedang menyusun jawaban. Model lokal mungkin
                            memerlukan waktu; mohon tunggu.
                        </p>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                <form
                    onSubmit={(event) => void handleSubmit(event)}
                    className="border-t border-[#29322c]/15 bg-white/70 p-3"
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
                        className="w-full resize-none rounded-md border border-[#29322c]/20 bg-white px-3 py-2 text-sm outline-none placeholder:text-[#29322c]/40 focus:border-[#5b7362] disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-[10px] text-[#29322c]/55">
                            {draft.length}/4000
                        </span>
                        <button
                            type="submit"
                            disabled={
                                !selectedConversationId ||
                                draft.trim().length === 0 ||
                                isSending
                            }
                            className="rounded-md bg-[#5b7362] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5b7362]/90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSending ? 'Mengirim...' : 'Kirim'}
                        </button>
                    </div>
                </form>
            </div>
            <ConfirmDeleteDialog
                isOpen={conversationToDelete !== null}
                title="Yakin ingin menghapus riwayat chat ini?"
                description={`“${conversationToDelete ? getConversationTitleLabel(conversationToDelete) : ''}” beserta seluruh pesan dan work plan terkait akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
                isDeleting={isDeletingConversation}
                errorMessage={error}
                onConfirm={() => void deleteConversation()}
                onCancel={() => setConversationToDelete(null)}
            />
            <SuccessToast
                message={toastMessage}
                onClose={() => setToastMessage(null)}
            />
        </aside>
    );
}
