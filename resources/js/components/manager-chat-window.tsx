import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { AGENT_BLUEPRINTS } from '../game/config/office-config';
import type { AgentRole } from '../game/config/office-config';
import { useAtlasConversationTitles } from '../hooks/use-atlas-conversation-titles';
import {
    atlasChatRequest,
    conversationNeedsAiTitle,
    getAtlasChatErrorMessage,
    getAtlasChatErrorTypeMessage,
    getConversationTitleLabel,
} from '../lib/atlas-chat-api';
import type {
    AtlasChatMessage,
    AtlasConversation,
    AtlasConversationTitle,
} from '../lib/atlas-chat-api';
import { startVisibilityAwarePolling } from '../lib/visibility-aware-polling';
import { BrandMark } from './brand-mark';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';
import { SuccessToast } from './success-toast';

type ChatAgentRole =
    'atlas' | 'nova' | 'cipher' | 'pixel' | 'ledger' | 'sentinel' | 'grace';

const chatRoleByOfficeRole: Record<AgentRole, ChatAgentRole> = {
    manager: 'atlas',
    researcher: 'nova',
    developer: 'cipher',
    designer: 'pixel',
    analyst: 'ledger',
    qa_tester: 'sentinel',
    secretary: 'grace',
};

const chatAgents = AGENT_BLUEPRINTS.map((agent) => ({
    id: chatRoleByOfficeRole[agent.id],
    displayName: agent.displayName,
    roleTitle: agent.roleTitle,
}));

export function ManagerChatWindow() {
    const [selectedAgentRole, setSelectedAgentRole] =
        useState<ChatAgentRole>('atlas');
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
    const [activeView, setActiveView] = useState<'chat' | 'history'>('chat');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [conversationToDelete, setConversationToDelete] =
        useState<AtlasConversation | null>(null);
    const [isDeletingConversation, setIsDeletingConversation] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<
        'checking' | 'connected' | 'offline'
    >('checking');
    const selectedAgent = chatAgents.find(
        (agent) => agent.id === selectedAgentRole,
    );

    if (selectedAgent === undefined) {
        throw new Error('The selected chat agent is not configured.');
    }

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const pendingMessageKey = messages
        .filter(
            (message) =>
                message.conversation_id === selectedConversationId &&
                (message.status === 'pending' ||
                    message.status === 'processing'),
        )
        .map((message) => message.id)
        .join(',');
    const activeConversation = conversations.find(
        (conversation) => conversation.id === selectedConversationId,
    );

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

        atlasChatRequest<AtlasConversation[]>(
            `/atlas/conversations?agent_role=${encodeURIComponent(selectedAgentRole)}`,
        )
            .then((response) => {
                if (!isMounted) {
                    return;
                }

                setConversations(response.data);
                setConnectionStatus('connected');

                if (response.data.length > 0) {
                    setSelectedConversationId(response.data[0].id);
                    setMessages(response.data[0].messages);
                }
            })
            .catch((loadError: unknown) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(loadError));
                    setConnectionStatus('offline');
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
    }, [selectedAgentRole]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [isSending, messages]);

    useEffect(() => {
        if (selectedConversationId === null || pendingMessageKey === '') {
            return;
        }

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
                            `/atlas/conversations/${selectedConversationId}/messages/${messageId}`,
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
                        conversation.id === selectedConversationId
                            ? {
                                  ...conversation,
                                  messages: updatedMessages.reduce(
                                      (existing, message) => {
                                          const index = existing.findIndex(
                                              (currentMessage) =>
                                                  currentMessage.id ===
                                                  message.id,
                                          );

                                          return index === -1
                                              ? [...existing, message]
                                              : existing.map(
                                                    (
                                                        currentMessage,
                                                        currentIndex,
                                                    ) =>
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
            (pollError) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(pollError));
                }
            },
        );

        return () => {
            isMounted = false;
            stopPolling();
        };
    }, [pendingMessageKey, selectedConversationId]);

    async function openConversation(conversationId: number) {
        setSelectedConversationId(conversationId);
        setActiveView('chat');
        setIsMenuOpen(false);
        setMessages([]);
        setIsLoadingMessages(true);
        setError(null);

        try {
            const response = await atlasChatRequest<AtlasConversation>(
                `/atlas/conversations/${conversationId}`,
            );

            setConnectionStatus('connected');
            setMessages(response.data.messages);
        } catch (loadError) {
            setError(getAtlasChatErrorMessage(loadError));
        } finally {
            setIsLoadingMessages(false);
        }
    }

    async function createConversation() {
        setIsCreatingConversation(true);
        setError(null);
        setActiveView('chat');
        setIsMenuOpen(false);

        try {
            const response = await atlasChatRequest<AtlasConversation>(
                '/atlas/conversations',
                'POST',
                { agent_role: selectedAgentRole },
            );
            const conversation = response.data;

            setConnectionStatus('connected');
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

            setConnectionStatus('connected');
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
        <section className="relative flex h-[min(76vh,860px)] min-h-[580px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-white shadow-sm">
            <header className="flex items-center justify-between border-b border-slate-800 bg-white/95 px-4 py-4 backdrop-blur-xl sm:px-6">
                <div className="flex items-center gap-3">
                    <BrandMark className="h-11 w-11 text-[#5b7362]" />
                    <div>
                        <p className="text-[9px] font-semibold tracking-[0.2em] text-[#5b7362] uppercase">
                            {selectedAgent.roleTitle} · AI Virtual Company
                        </p>
                        <h2 className="mt-0.5 text-base font-semibold text-slate-100 sm:text-lg">
                            Ruang {selectedAgent.displayName}{' '}
                            <span className="text-slate-500">/</span> Percakapan
                            langsung
                        </h2>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <span
                        className={`hidden items-center gap-2 text-[9px] font-semibold tracking-[0.12em] uppercase sm:inline-flex ${
                            connectionStatus === 'connected'
                                ? 'text-emerald-300'
                                : connectionStatus === 'offline'
                                  ? 'text-rose-300'
                                  : 'text-[#5b7362]'
                        }`}
                        role="status"
                    >
                        <span
                            className={`h-1.5 w-1.5 rounded-full ${
                                connectionStatus === 'connected'
                                    ? 'bg-emerald-300'
                                    : connectionStatus === 'offline'
                                      ? 'bg-rose-300'
                                      : 'animate-pulse bg-[#5b7362]'
                            }`}
                        />
                        {connectionStatus === 'connected'
                            ? 'SERVER SIAP'
                            : connectionStatus === 'offline'
                              ? 'API TERPUTUS'
                              : 'MENGHUBUNGKAN'}
                    </span>
                    <button
                        type="button"
                        onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
                        aria-expanded={isMenuOpen}
                        aria-controls="manager-chat-menu"
                        className="border border-slate-800 px-3 py-2 text-[10px] font-semibold tracking-[0.14em] text-slate-200 transition-colors hover:border-[#5b7362] hover:text-[#5b7362]"
                    >
                        {isMenuOpen ? 'TUTUP ×' : 'MENU ☰'}
                    </button>
                </div>
            </header>

            <nav
                className="flex gap-1.5 overflow-x-auto border-b border-slate-800 px-3 py-2.5 sm:px-5"
                aria-label="Pilih AI untuk diajak bicara"
            >
                {chatAgents.map((agent) => {
                    const isSelected = agent.id === selectedAgentRole;

                    return (
                        <button
                            key={agent.id}
                            type="button"
                            onClick={() => {
                                if (agent.id === selectedAgentRole) {
                                    return;
                                }

                                setSelectedAgentRole(agent.id);
                                setActiveView('chat');
                                setDraft('');
                                setConversations([]);
                                setSelectedConversationId(null);
                                setMessages([]);
                                setIsLoadingConversations(true);
                                setIsLoadingMessages(false);
                                setConnectionStatus('checking');
                                setError(null);
                                setIsMenuOpen(false);
                            }}
                            aria-pressed={isSelected}
                            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs transition-colors ${
                                isSelected
                                    ? 'bg-[#edf1ed] font-semibold text-[#405748]'
                                    : 'text-slate-400 hover:bg-slate-50 hover:text-slate-100'
                            }`}
                        >
                            <span
                                className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold ${
                                    isSelected
                                        ? 'bg-[#405748] text-white'
                                        : 'bg-slate-900 text-slate-400'
                                }`}
                            >
                                {agent.displayName.slice(0, 1)}
                            </span>
                            {agent.displayName}
                        </button>
                    );
                })}
            </nav>

            <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-50 px-4 py-3 sm:px-6">
                <div>
                    <p className="text-[9px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
                        {activeView === 'chat'
                            ? `01 / RUANG ${selectedAgent.displayName.toUpperCase()}`
                            : '02 / ARSIP PERCAKAPAN'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                        {activeView === 'chat'
                            ? 'Tanya, rencanakan, dan koordinasikan pekerjaan.'
                            : `${conversations.length} percakapan tersimpan`}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => void createConversation()}
                    disabled={isCreatingConversation}
                    className="shrink-0 border border-[#5b7362]/50 px-3 py-2 text-[10px] font-semibold tracking-wide text-[#5b7362] transition-colors hover:bg-[#edf1ed] disabled:cursor-wait disabled:opacity-50"
                >
                    {isCreatingConversation ? 'MEMBUAT...' : '+ SESI BARU'}
                </button>
            </div>

            {error && (
                <p
                    role="alert"
                    className="mx-4 mt-3 rounded-md border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-xs leading-5 text-rose-200 sm:mx-6"
                >
                    {error}
                </p>
            )}

            {activeView === 'history' ? (
                <section
                    key="history"
                    className="atlas-view-enter min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6"
                    aria-label="Arsip percakapan"
                >
                    {isLoadingConversations ? (
                        <p className="py-12 text-center text-xs text-slate-500">
                            Memuat arsip...
                        </p>
                    ) : conversations.length === 0 ? (
                        <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                            <h3 className="text-xl font-semibold text-slate-100">
                                Belum ada arsip
                            </h3>
                            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">
                                Sesi bersama {selectedAgent.displayName} akan
                                tersimpan di sini.
                            </p>
                        </div>
                    ) : (
                        <div className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2">
                            {conversations.map((conversation, index) => {
                                const lastMessage =
                                    conversation.messages[
                                        conversation.messages.length - 1
                                    ];

                                return (
                                    <article
                                        key={conversation.id}
                                        style={
                                            {
                                                '--menu-item-delay': `${Math.min(index, 6) * 55}ms`,
                                            } as CSSProperties
                                        }
                                        className="atlas-view-enter group relative isolate overflow-hidden rounded-xl border border-slate-800 bg-white text-left transition-[transform,border-color,background-color] duration-300 ease-out before:absolute before:inset-0 before:-z-10 before:origin-left before:scale-x-0 before:bg-[#edf1ed] before:transition-transform before:duration-300 before:ease-out hover:-translate-y-0.5 hover:border-[#5b7362] hover:text-[#29322c] hover:before:scale-x-100"
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void openConversation(
                                                    conversation.id,
                                                )
                                            }
                                            className="w-full p-4 pr-14 text-left"
                                        >
                                            <span className="text-[9px] font-semibold tracking-[0.16em] text-[#5b7362] uppercase transition-colors group-hover:text-[#29322c]/70">
                                                {String(index + 1).padStart(
                                                    2,
                                                    '0',
                                                )}{' '}
                                                / SESI{' '}
                                                {selectedAgent.displayName.toUpperCase()}
                                            </span>
                                            <span className="mt-3 block truncate text-lg font-semibold text-slate-100 transition-colors group-hover:text-[#29322c]">
                                                {getConversationTitleLabel(
                                                    conversation,
                                                )}
                                            </span>
                                            <span className="mt-2 block min-h-10 text-xs leading-5 text-slate-400 transition-colors group-hover:text-[#29322c]/75">
                                                {lastMessage?.content ??
                                                    'Belum ada pesan di percakapan ini.'}
                                            </span>
                                            <span className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-[9px] font-semibold tracking-[0.12em] text-slate-500 uppercase transition-colors group-hover:border-[#29322c]/20 group-hover:text-[#29322c]/70">
                                                <span>
                                                    {
                                                        conversation.messages
                                                            .length
                                                    }{' '}
                                                    PESAN
                                                </span>
                                                <span>BUKA ↗</span>
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setError(null);
                                                setConversationToDelete(
                                                    conversation,
                                                );
                                            }}
                                            aria-label={`Hapus riwayat ${getConversationTitleLabel(conversation)}`}
                                            className="absolute top-3 right-3 z-10 grid h-8 w-8 place-items-center rounded-full border border-rose-300/20 bg-white/80 text-rose-200 opacity-100 transition hover:border-rose-200/50 hover:bg-rose-400/15 sm:opacity-0 sm:group-hover:opacity-100"
                                        >
                                            ×
                                        </button>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>
            ) : (
                <section
                    key="chat"
                    className="atlas-view-enter flex min-h-0 flex-1 flex-col"
                    aria-label={`Percakapan dengan ${selectedAgent.displayName}`}
                >
                    <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5 sm:px-6">
                        <div className="min-w-0">
                            <p className="text-[9px] font-semibold tracking-[0.14em] text-[#5b7362] uppercase">
                                Percakapan aktif
                            </p>
                            <p className="truncate text-xs text-slate-300">
                                {activeConversation
                                    ? getConversationTitleLabel(
                                          activeConversation,
                                      )
                                    : 'Belum ada sesi aktif'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setActiveView('history')}
                            disabled={conversations.length === 0}
                            className="shrink-0 text-[9px] font-semibold tracking-wide text-slate-400 transition-colors hover:text-[#5b7362] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            LIHAT ARSIP ↗
                        </button>
                    </div>

                    <div
                        className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6"
                        aria-live="polite"
                    >
                        {isLoadingConversations || isLoadingMessages ? (
                            <p className="py-10 text-center text-xs text-slate-500">
                                Membuka ruang {selectedAgent.displayName}...
                            </p>
                        ) : messages.length === 0 ? (
                            <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
                                <BrandMark className="h-14 w-14 text-[#5b7362]" />
                                <h3 className="mt-4 text-xl font-semibold text-slate-100">
                                    Mulai percakapan
                                </h3>
                                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">
                                    {selectedAgent.displayName} adalah{' '}
                                    {selectedAgent.roleTitle.toLowerCase()} di
                                    tim virtual. Kirim pertanyaan atau hal yang
                                    ingin Anda kerjakan bersama.
                                </p>
                                {!selectedConversationId && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            void createConversation()
                                        }
                                        className="mt-5 rounded-full border border-[#5b7362]/50 px-4 py-2 text-[10px] font-semibold tracking-wide text-[#5b7362] transition-colors hover:bg-[#edf1ed]"
                                    >
                                        BUAT PERCAKAPAN PERTAMA
                                    </button>
                                )}
                            </div>
                        ) : (
                            messages.map((message) => {
                                const isDirector =
                                    message.sender_type === 'director';
                                const time = new Intl.DateTimeFormat('id-ID', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                }).format(new Date(message.created_at));

                                return (
                                    <article
                                        key={message.id}
                                        className={`flex ${
                                            isDirector
                                                ? 'justify-end'
                                                : 'justify-start'
                                        }`}
                                    >
                                        <div className="flex max-w-[88%] flex-col sm:max-w-[76%]">
                                            <div
                                                className={`rounded-2xl border px-4 py-3 text-sm leading-6 ${
                                                    isDirector
                                                        ? 'rounded-br-md border-[#5b7362]/20 bg-[#edf1ed] text-slate-100'
                                                        : 'rounded-bl-md border-slate-800 bg-slate-50 text-slate-200'
                                                }`}
                                            >
                                                <p className="mb-1 text-[9px] font-semibold tracking-[0.14em] text-[#5b7362] uppercase">
                                                    {isDirector
                                                        ? 'Director'
                                                        : `${chatAgents.find((agent) => agent.id === message.agent_role)?.displayName ?? selectedAgent.displayName} · AI`}
                                                </p>
                                                <p className="whitespace-pre-wrap">
                                                    {message.content}
                                                </p>
                                                {message.status === 'pending' ||
                                                message.status ===
                                                    'processing' ? (
                                                    <p
                                                        className="mt-2 text-xs leading-5 text-[#5b7362]"
                                                        role="status"
                                                    >
                                                        {message.status ===
                                                        'pending'
                                                            ? `Pesan diterima. ${selectedAgent.displayName} segera membalas.`
                                                            : `${selectedAgent.displayName} sedang menyusun balasan.`}
                                                    </p>
                                                ) : message.status ===
                                                  'failed' ? (
                                                    <p
                                                        className="mt-2 text-xs leading-5 text-rose-300"
                                                        role="alert"
                                                    >
                                                        {getAtlasChatErrorTypeMessage(
                                                            message.error_type,
                                                        )}
                                                    </p>
                                                ) : null}
                                            </div>
                                            <span
                                                className={`mt-1 px-1 text-[9px] text-slate-500 ${
                                                    isDirector
                                                        ? 'text-right'
                                                        : 'text-left'
                                                }`}
                                            >
                                                {time}
                                            </span>
                                        </div>
                                    </article>
                                );
                            })
                        )}
                        {pendingMessageKey !== '' && (
                            <p
                                className="mr-auto flex max-w-[88%] items-center gap-3 rounded-2xl rounded-bl-md border border-slate-800 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-400"
                                role="status"
                            >
                                <span
                                    className="flex items-center gap-1"
                                    aria-hidden="true"
                                >
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5b7362]" />
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5b7362]/70 [animation-delay:120ms]" />
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5b7362]/40 [animation-delay:240ms]" />
                                </span>
                                {selectedAgent.displayName} sedang mengetik
                            </p>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    <form
                        onSubmit={(event) => void handleSubmit(event)}
                        className="border-t border-slate-800 bg-slate-50 p-3 sm:p-4"
                    >
                        <label htmlFor="manager-message" className="sr-only">
                            Pesan untuk {selectedAgent.displayName}
                        </label>
                        <div className="flex items-end gap-2">
                            <textarea
                                id="manager-message"
                                value={draft}
                                onChange={(event) =>
                                    setDraft(event.target.value)
                                }
                                onKeyDown={(event) => {
                                    if (
                                        event.key === 'Enter' &&
                                        !event.shiftKey
                                    ) {
                                        event.preventDefault();
                                        event.currentTarget.form?.requestSubmit();
                                    }
                                }}
                                maxLength={4000}
                                rows={2}
                                placeholder={`Tulis pesan untuk ${selectedAgent.displayName}...`}
                                disabled={!selectedConversationId || isSending}
                                className="max-h-32 min-h-12 flex-1 resize-y border border-slate-700 bg-slate-950/60 px-3 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-[#5b7362]/70 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                            <button
                                type="submit"
                                disabled={
                                    !selectedConversationId ||
                                    !draft.trim() ||
                                    isSending
                                }
                                className="h-12 shrink-0 bg-[#5b7362] px-4 text-[10px] font-semibold tracking-wide text-white transition-colors hover:bg-[#4a6251] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                            >
                                {isSending ? 'MENUNGGU...' : 'KIRIM ↗'}
                            </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                            <p className="text-[9px] text-slate-500">
                                Enter untuk kirim · Shift+Enter untuk baris baru
                            </p>
                            <span className="text-[9px] text-slate-500">
                                {draft.length}/4000
                            </span>
                        </div>
                    </form>
                </section>
            )}

            <nav
                id="manager-chat-menu"
                aria-label="Menu Manager Chat"
                aria-hidden={!isMenuOpen}
                className={`atlas-menu-overlay ${isMenuOpen ? 'is-open' : ''}`}
            >
                <div className="mx-auto w-full max-w-2xl">
                    <p className="mb-3 text-[9px] font-semibold tracking-[0.2em] text-[#5b7362] uppercase">
                        {selectedAgent.displayName} · {selectedAgent.roleTitle}
                    </p>
                    <h3 className="mb-7 text-3xl font-semibold text-slate-100 sm:text-4xl">
                        Pilih ruang kerja
                    </h3>
                    {[
                        {
                            id: 'chat' as const,
                            number: '01',
                            title: `Ruang ${selectedAgent.displayName}`,
                            detail: `Lanjutkan percakapan dengan ${selectedAgent.roleTitle}.`,
                        },
                        {
                            id: 'history' as const,
                            number: '02',
                            title: 'Arsip percakapan',
                            detail: 'Buka kembali sesi dan pesan sebelumnya.',
                        },
                    ].map((item, index) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                                setActiveView(item.id);
                                setIsMenuOpen(false);
                            }}
                            aria-current={
                                activeView === item.id ? 'page' : undefined
                            }
                            style={
                                {
                                    '--menu-item-delay': `${300 + index * 70}ms`,
                                } as CSSProperties
                            }
                            className="atlas-menu-item group relative isolate grid w-full grid-cols-[44px_1fr_auto] items-baseline gap-2 border-b border-slate-800 px-3 py-4 text-left text-slate-100 hover:pl-6 hover:text-[#29322c] sm:py-5"
                        >
                            <span
                                aria-hidden="true"
                                className="absolute inset-0 -z-10 origin-left scale-x-0 bg-[#5b7362] transition-transform duration-500 ease-[cubic-bezier(0.7,0,0.2,1)] group-hover:scale-x-100"
                            />
                            <span className="font-mono text-xs opacity-60">
                                {item.number}
                            </span>
                            <span>
                                <span className="block text-xl font-semibold sm:text-2xl">
                                    {item.title}
                                </span>
                                <span className="mt-1 block text-xs text-current/65">
                                    {item.detail}
                                </span>
                            </span>
                            <span className="text-lg text-[#5b7362] transition-transform group-hover:translate-x-1 group-hover:text-[#29322c]">
                                ↗
                            </span>
                        </button>
                    ))}
                </div>
            </nav>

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
        </section>
    );
}
