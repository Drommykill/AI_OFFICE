type PollCallback = () => Promise<boolean | void>;

export function startVisibilityAwarePolling(
    poll: PollCallback,
    intervalMs: number,
    onError: (error: unknown) => void,
): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isStopped = false;
    let isPolling = false;

    const stop = () => {
        isStopped = true;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
    };

    const schedule = () => {
        if (isStopped || document.visibilityState === 'hidden') {
            return;
        }

        timer = setTimeout(() => {
            timer = undefined;
            void pollNow();
        }, intervalMs);
    };

    const pollNow = async () => {
        if (
            isStopped ||
            isPolling ||
            document.visibilityState === 'hidden'
        ) {
            return;
        }

        isPolling = true;
        let shouldContinue = true;

        try {
            shouldContinue = (await poll()) !== false;
        } catch (error: unknown) {
            if (!isStopped) {
                onError(error);
            }
        } finally {
            isPolling = false;

            if (shouldContinue) {
                schedule();
            } else {
                stop();
            }
        }
    };

    const handleVisibilityChange = () => {
        clearTimeout(timer);
        timer = undefined;

        if (document.visibilityState === 'visible') {
            void pollNow();
        }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (document.visibilityState !== 'hidden') {
        void pollNow();
    }

    return stop;
}
