import { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ConfirmDeleteDialogProps {
    isOpen: boolean;
    title: string;
    description: string;
    isDeleting: boolean;
    confirmLabel?: string;
    errorMessage?: string | null;
    onConfirm: () => void;
    onCancel: () => void;
}

export function ConfirmDeleteDialog({
    isOpen,
    title,
    description,
    isDeleting,
    confirmLabel = 'Ya, hapus riwayat',
    errorMessage = null,
    onConfirm,
    onCancel,
}: ConfirmDeleteDialogProps) {
    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !isDeleting) {
                onCancel();
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isDeleting, isOpen, onCancel]);

    if (!isOpen) {
        return null;
    }

    if (typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <div
            className="delete-dialog-backdrop"
            role="presentation"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isDeleting) {
                    onCancel();
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="delete-dialog-title"
                aria-describedby="delete-dialog-description"
                className="delete-dialog-card"
            >
                <div className="grid h-11 w-11 place-items-center rounded-full border border-rose-300/25 bg-rose-400/10 text-lg text-rose-200">
                    !
                </div>
                <h2
                    id="delete-dialog-title"
                    className="mt-4 text-lg font-semibold text-white"
                >
                    {title}
                </h2>
                <p
                    id="delete-dialog-description"
                    className="mt-2 text-sm leading-6 text-slate-300"
                >
                    {description}
                </p>
                {errorMessage !== null && (
                    <p
                        role="alert"
                        className="mt-3 border border-rose-300/20 bg-rose-400/10 px-3 py-2 text-xs leading-5 text-rose-100"
                    >
                        {errorMessage}
                    </p>
                )}
                <div className="mt-6 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={isDeleting}
                        className="border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/5 disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={isDeleting}
                        className="border border-rose-300/20 bg-rose-400/15 px-4 py-2 text-xs font-semibold text-rose-100 transition hover:bg-rose-400/25 disabled:cursor-wait disabled:opacity-60"
                    >
                        {isDeleting ? 'Menghapus...' : confirmLabel}
                    </button>
                </div>
            </section>
        </div>,
        document.body,
    );
}
