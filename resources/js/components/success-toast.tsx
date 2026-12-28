import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface SuccessToastProps {
    message: string | null;
    onClose: () => void;
}

export function SuccessToast({ message, onClose }: SuccessToastProps) {
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (message === null) {
            return;
        }

        const timeoutId = window.setTimeout(() => onCloseRef.current(), 4500);

        return () => window.clearTimeout(timeoutId);
    }, [message]);

    if (message === null) {
        return null;
    }

    if (typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <div
            className="success-toast"
            role="status"
            aria-live="polite"
            aria-atomic="true"
        >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-sm text-emerald-300">
                ✓
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-[9px] font-bold tracking-[0.16em] text-emerald-300 uppercase">
                    Berhasil
                </span>
                <span className="mt-0.5 block text-xs text-white">
                    {message}
                </span>
            </span>
            <button
                type="button"
                onClick={onClose}
                className="px-1 text-slate-400 transition hover:text-white"
                aria-label="Tutup notifikasi"
            >
                ×
            </button>
        </div>,
        document.body,
    );
}
