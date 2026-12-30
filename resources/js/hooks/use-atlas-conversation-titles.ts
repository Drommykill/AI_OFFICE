import { useEffect, useRef } from 'react';
import {
    atlasChatRequest,
    conversationNeedsAiTitle,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';
import { startVisibilityAwarePolling } from '../lib/visibility-aware-polling';
import type {
    AtlasConversation,
    AtlasConversationTitle,
} from '../lib/atlas-chat-api';

interface UseAtlasConversationTitlesOptions {
    conversations: AtlasConversation[];
    onTitlesUpdated: (titles: AtlasConversationTitle[]) => void;
    onError: (message: string) => void;
}

export function useAtlasConversationTitles({
    conversations,
    onTitlesUpdated,
    onError,
}: UseAtlasConversationTitlesOptions): void {
    const requestedIds = useRef(new Set<number>());
    const candidates = conversations.filter(
        (conversation) =>
            conversation.messages.length > 0 &&
            conversationNeedsAiTitle(conversation) &&
            conversation.title_status !== 'completed',
    );
    const candidateIds = candidates.map(({ id }) => id);
    const candidateKey = candidateIds.join(',');
    const requestKey = candidates
        .filter(
            ({ title_status }) =>
                title_status === 'idle' || title_status === 'failed',
        )
        .map(({ id }) => id)
        .join(',');

    useEffect(() => {
        if (candidateKey === '') {
            return;
        }

        const ids = candidateKey.split(',').map(Number);
        const requestIds = new Set(
            requestKey === '' ? [] : requestKey.split(',').map(Number),
        );
        let isMounted = true;

        async function refreshTitles() {
            const results = await Promise.allSettled(
                ids.map(async (id): Promise<AtlasConversationTitle> => {
                    if (requestIds.has(id) && !requestedIds.current.has(id)) {
                        requestedIds.current.add(id);

                        try {
                            await atlasChatRequest<AtlasConversationTitle>(
                                `/atlas/conversations/${id}/title`,
                                'POST',
                                {},
                            );
                        } catch (requestError) {
                            requestedIds.current.delete(id);

                            throw requestError;
                        }
                    }

                    const response =
                        await atlasChatRequest<AtlasConversationTitle>(
                            `/atlas/conversations/${id}/title`,
                        );

                    return response.data;
                }),
            );

            if (!isMounted) {
                return;
            }

            const titles = results.flatMap((result) =>
                result.status === 'fulfilled' ? [result.value] : [],
            );

            for (const result of results) {
                if (result.status === 'rejected') {
                    onError(getAtlasChatErrorMessage(result.reason));
                }
            }

            if (titles.length > 0) {
                onTitlesUpdated(titles);
            }

            return (
                results.some((result) => result.status === 'rejected') ||
                titles.some(
                    ({ title_status }) =>
                        title_status === 'pending' ||
                        title_status === 'processing' ||
                        title_status === 'idle',
                )
            );
        }

        const stopPolling = startVisibilityAwarePolling(
            refreshTitles,
            5000,
            (error) => onError(getAtlasChatErrorMessage(error)),
        );

        return () => {
            isMounted = false;
            stopPolling();
        };
    }, [candidateKey, onError, onTitlesUpdated, requestKey]);
}
