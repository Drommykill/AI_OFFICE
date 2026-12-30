import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startVisibilityAwarePolling } from '../../resources/js/lib/visibility-aware-polling';

describe('visibility-aware polling', () => {
    let fakeDocument: EventTarget;
    let setVisibility: (state: 'visible' | 'hidden') => void;

    beforeEach(() => {
        vi.useFakeTimers();
        fakeDocument = new EventTarget();
        let visibilityState: 'visible' | 'hidden' = 'visible';

        Object.defineProperty(fakeDocument, 'visibilityState', {
            get: () => visibilityState,
        });

        setVisibility = (state) => {
            visibilityState = state;
            fakeDocument.dispatchEvent(new Event('visibilitychange'));
        };

        vi.stubGlobal('document', fakeDocument);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('pauses while hidden and polls immediately when visible again', async () => {
        const poll = vi.fn(async () => {});
        const onError = vi.fn();
        const stop = startVisibilityAwarePolling(poll, 3000, onError);

        expect(poll).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(3000);
        expect(poll).toHaveBeenCalledTimes(2);

        setVisibility('hidden');
        await vi.advanceTimersByTimeAsync(30000);
        expect(poll).toHaveBeenCalledTimes(2);

        setVisibility('visible');
        expect(poll).toHaveBeenCalledTimes(3);
        expect(onError).not.toHaveBeenCalled();

        stop();
        await vi.advanceTimersByTimeAsync(30000);
        expect(poll).toHaveBeenCalledTimes(3);
    });

    it('stops polling when the callback reports completion', async () => {
        const poll = vi.fn(async () => false);
        const stop = startVisibilityAwarePolling(poll, 3000, vi.fn());

        expect(poll).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(30000);
        expect(poll).toHaveBeenCalledTimes(1);

        stop();
    });

    it('does not report an in-flight error after cleanup', async () => {
        let rejectPoll!: (error: Error) => void;
        const poll = vi.fn(
            () =>
                new Promise<void>((_resolve, reject) => {
                    rejectPoll = reject;
                }),
        );
        const onError = vi.fn();
        const stop = startVisibilityAwarePolling(poll, 3000, onError);

        stop();
        rejectPoll(new Error('request failed'));
        await vi.advanceTimersByTimeAsync(0);

        expect(onError).not.toHaveBeenCalled();
    });
});
