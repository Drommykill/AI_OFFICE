import { Head } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { BrandMark } from '../components/brand-mark';
import { ConfirmDeleteDialog } from '../components/confirm-delete-dialog';
import { SuccessToast } from '../components/success-toast';
import { DirectorLayout } from '../layouts/director-layout';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';
import { startVisibilityAwarePolling } from '../lib/visibility-aware-polling';

type MeetingStatus = 'running' | 'awaiting_director' | 'completed' | 'failed';

type MeetingMessageStatus =
    'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

interface MeetingMessage {
    id: number;
    meeting_id: number;
    round: number;
    turn_order: number;
    speaker_type: 'director' | 'agent';
    speaker_key: string | null;
    kind: 'instruction' | 'response' | 'summary';
    status: MeetingMessageStatus;
    content: string;
    model: string | null;
    error_type: string | null;
    error_message: string | null;
    created_at: string;
    completed_at: string | null;
}

interface Meeting {
    id: number;
    title: string;
    objective: string;
    status: MeetingStatus;
    rounds_completed: number;
    messages_count?: number;
    error_type: string | null;
    error_message: string | null;
    messages?: MeetingMessage[];
    created_at: string;
    updated_at: string;
}

const employees: Record<string, { name: string; role: string }> = {
    atlas: { name: 'Atlas', role: 'Manager' },
    nova: { name: 'Nova', role: 'Researcher' },
    cipher: { name: 'Cipher', role: 'Developer' },
    pixel: { name: 'Pixel', role: 'Designer' },
    ledger: { name: 'Ledger', role: 'Analyst' },
    sentinel: { name: 'Sentinel', role: 'QA Tester' },
    grace: { name: 'Grace', role: 'Secretary' },
};

const statusLabels: Record<MeetingStatus, string> = {
    running: 'Sedang berdiskusi',
    awaiting_director: 'Menunggu Director',
    completed: 'Selesai',
    failed: 'Terhenti karena kendala',
};

function formatTime(value: string): string {
    return new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

function messageTitle(message: MeetingMessage): string {
    if (message.kind === 'instruction') {
        return 'Director · Arahan rapat';
    }

    if (message.kind === 'summary') {
        return 'Atlas · Ringkasan rapat';
    }

    const employee =
        message.speaker_key === null
            ? undefined
            : employees[message.speaker_key];

    return employee === undefined
        ? 'Employee'
        : `${employee.name} · ${employee.role}`;
}

export default function MeetingRoomPage() {
    const [meetings, setMeetings] = useState<Meeting[]>([]);
    const [selectedMeetingId, setSelectedMeetingId] = useState<number | null>(
        null,
    );
    const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(
        null,
    );
    const [objective, setObjective] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const refreshMeetings = useCallback(async () => {
        const response = await atlasChatRequest<Meeting[]>(
            '/meeting-room/meetings',
        );
        setMeetings(response.data);
    }, []);

    useEffect(() => {
        let isMounted = true;

        void atlasChatRequest<Meeting[]>('/meeting-room/meetings')
            .then(({ data }) => {
                if (isMounted) {
                    setMeetings(data);
                }
            })
            .catch((requestError: unknown) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(requestError));
                }
            })
            .finally(() => {
                if (isMounted) {
                    setIsLoading(false);
                }
            });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (selectedMeetingId === null) {
            return;
        }

        let isMounted = true;
        const loadSelectedMeeting = async () => {
            try {
                const response = await atlasChatRequest<Meeting>(
                    `/meeting-room/meetings/${selectedMeetingId}`,
                );

                if (isMounted) {
                    setSelectedMeeting(response.data);
                    setError(null);
                }
            } catch (requestError: unknown) {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(requestError));
                }
            }
        };

        void loadSelectedMeeting();

        if (selectedMeeting?.status !== 'running') {
            return () => {
                isMounted = false;
            };
        }

        const stopPolling = startVisibilityAwarePolling(
            async () => {
                await loadSelectedMeeting();
                await refreshMeetings();
            },
            5000,
            (requestError) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(requestError));
                }
            },
        );

        return () => {
            isMounted = false;
            stopPolling();
        };
    }, [refreshMeetings, selectedMeeting?.status, selectedMeetingId]);

    const handleCreateMeeting = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setIsSubmitting(true);
        setError(null);

        try {
            const response = await atlasChatRequest<Meeting>(
                '/meeting-room/meetings',
                'POST',
                { objective },
            );

            setObjective('');
            setSelectedMeeting(response.data);
            setSelectedMeetingId(response.data.id);
            await refreshMeetings();
        } catch (requestError: unknown) {
            setError(getAtlasChatErrorMessage(requestError));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleContinue = async () => {
        if (selectedMeeting === null) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            const response = await atlasChatRequest<Meeting>(
                `/meeting-room/meetings/${selectedMeeting.id}/continue`,
                'POST',
                {},
            );

            setSelectedMeeting(response.data);
            await refreshMeetings();
        } catch (requestError: unknown) {
            setError(getAtlasChatErrorMessage(requestError));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleFinish = async () => {
        if (selectedMeeting === null) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            const response = await atlasChatRequest<Meeting>(
                `/meeting-room/meetings/${selectedMeeting.id}/finish`,
                'POST',
                {},
            );

            setSelectedMeeting(response.data);
            await refreshMeetings();
        } catch (requestError: unknown) {
            setError(getAtlasChatErrorMessage(requestError));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRetry = async () => {
        if (selectedMeeting === null) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            const response = await atlasChatRequest<Meeting>(
                `/meeting-room/meetings/${selectedMeeting.id}/retry`,
                'POST',
                {},
            );

            setSelectedMeeting(response.data);
            await refreshMeetings();
        } catch (requestError: unknown) {
            setError(getAtlasChatErrorMessage(requestError));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (selectedMeeting === null) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            await atlasChatRequest<{ deleted: boolean }>(
                `/meeting-room/meetings/${selectedMeeting.id}`,
                'DELETE',
            );
            setSelectedMeetingId(null);
            setSelectedMeeting(null);
            setIsDeleteConfirmOpen(false);
            await refreshMeetings();
            setToastMessage('Riwayat rapat berhasil dihapus.');
        } catch (requestError: unknown) {
            setError(getAtlasChatErrorMessage(requestError));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <Head title="Ruang Rapat AI" />
            <DirectorLayout
                activeRoute="/meeting-room"
                title="Ruang Rapat AI"
                subtitle="Kolaborasi lokal · tujuh employee virtual"
            >
                <section className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="mb-1 text-[10px] font-semibold tracking-[0.18em] text-[#5b7362] uppercase">
                            Kolaborasi Employee
                        </p>
                        <h1 className="text-2xl font-semibold text-slate-100 sm:text-3xl">
                            Rapat tim AI
                        </h1>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                            Sampaikan topik kepada tim. Setiap employee akan
                            menanggapi kontribusi sebelumnya dalam dua putaran,
                            lalu Atlas menyusun ringkasan. Jalannya rapat tidak
                            memiliki batas waktu total; model lokal dapat
                            membutuhkan waktu untuk setiap respons.
                        </p>
                    </div>
                    <span className="inline-flex w-fit items-center gap-2 border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2 text-[10px] font-semibold tracking-[0.08em] text-emerald-300 uppercase">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Ollama lokal · runtime belum diverifikasi
                    </span>
                </section>

                {error !== null && (
                    <div
                        role="alert"
                        className="mb-4 flex items-start justify-between gap-4 border border-rose-400/25 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200"
                    >
                        <p>{error}</p>
                        <button
                            type="button"
                            onClick={() => setError(null)}
                            className="text-rose-200/70 transition hover:text-rose-100"
                            aria-label="Tutup pesan error"
                        >
                            ×
                        </button>
                    </div>
                )}

                <div className="grid min-h-[660px] gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                    <aside className="flex flex-col border border-slate-800 bg-white">
                        <form
                            onSubmit={handleCreateMeeting}
                            className="border-b border-slate-800 p-4"
                        >
                            <label
                                htmlFor="meeting-objective"
                                className="mb-2 block text-xs font-semibold text-slate-200"
                            >
                                Mulai rapat baru
                            </label>
                            <textarea
                                id="meeting-objective"
                                required
                                minLength={5}
                                maxLength={4000}
                                value={objective}
                                onChange={(event) =>
                                    setObjective(event.target.value)
                                }
                                placeholder="Contoh: diskusikan rencana peluncuran situs..."
                                rows={4}
                                className="w-full resize-y border border-slate-800 bg-slate-50 px-3 py-2 text-sm leading-5 text-slate-100 transition outline-none placeholder:text-slate-500 focus:border-[#5b7362]"
                            />
                            <button
                                type="submit"
                                disabled={
                                    isSubmitting || objective.trim().length < 5
                                }
                                className="mt-3 flex w-full items-center justify-center gap-2 bg-[#5b7362] px-3 py-2.5 text-xs font-bold tracking-[0.06em] text-white uppercase transition hover:bg-[#4a6251] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSubmitting
                                    ? 'Memulai rapat...'
                                    : '+ Mulai rapat'}
                            </button>
                            <p className="mt-2 text-[10px] leading-4 text-slate-500">
                                Judul dibuat otomatis dari topik yang kamu
                                berikan.
                            </p>
                        </form>

                        <div className="flex items-center justify-between px-4 pt-4 pb-2">
                            <h2 className="text-[10px] font-bold tracking-[0.15em] text-slate-400 uppercase">
                                Riwayat rapat
                            </h2>
                            <span className="font-mono text-[10px] text-slate-600">
                                {meetings.length.toString().padStart(2, '0')}
                            </span>
                        </div>

                        <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
                            {isLoading ? (
                                <p className="px-3 py-5 text-xs text-slate-500">
                                    Memuat riwayat...
                                </p>
                            ) : meetings.length === 0 ? (
                                <p className="px-3 py-5 text-xs leading-5 text-slate-500">
                                    Belum ada rapat. Buat rapat pertama dari
                                    formulir di atas.
                                </p>
                            ) : (
                                meetings.map((meeting) => (
                                    <button
                                        key={meeting.id}
                                        type="button"
                                        onClick={() =>
                                            setSelectedMeetingId(meeting.id)
                                        }
                                        className={`w-full border px-3 py-3 text-left transition ${
                                            selectedMeetingId === meeting.id
                                                ? 'border-[#5b7362]/30 bg-[#edf1ed]'
                                                : 'border-transparent hover:border-slate-800 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="block truncate text-xs font-semibold text-slate-200">
                                            {meeting.title}
                                        </span>
                                        <span className="mt-1 flex items-center justify-between gap-2">
                                            <span className="truncate text-[10px] text-slate-500">
                                                {formatTime(meeting.updated_at)}
                                            </span>
                                            <span className="shrink-0 text-[9px] text-slate-400">
                                                {statusLabels[meeting.status]}
                                            </span>
                                        </span>
                                    </button>
                                ))
                            )}
                        </div>
                    </aside>

                    <section className="flex min-h-[660px] flex-col border border-slate-800 bg-white">
                        {selectedMeeting === null ? (
                            <div className="m-auto max-w-md px-6 py-16 text-center">
                                <BrandMark className="mx-auto mb-5 h-14 w-14 text-[#5b7362]" />
                                <h2 className="text-lg font-semibold text-slate-100">
                                    Ruang kolaborasi tim
                                </h2>
                                <p className="mt-2 text-sm leading-6 text-slate-400">
                                    Pilih rapat yang sudah ada atau mulai rapat
                                    baru. Tanggapan employee akan muncul satu
                                    per satu mengikuti urutan diskusi.
                                </p>
                                <div className="mt-6 flex flex-wrap justify-center gap-2">
                                    {Object.values(employees).map(
                                        (employee) => (
                                            <span
                                                key={employee.name}
                                                className="border border-slate-800 bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-400"
                                            >
                                                {employee.name}
                                            </span>
                                        ),
                                    )}
                                </div>
                            </div>
                        ) : (
                            <>
                                <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
                                    <div className="min-w-0">
                                        <p className="mb-1 text-[9px] font-bold tracking-[0.16em] text-[#5b7362] uppercase">
                                            {
                                                statusLabels[
                                                    selectedMeeting.status
                                                ]
                                            }
                                        </p>
                                        <h2 className="truncate text-base font-semibold text-slate-100">
                                            {selectedMeeting.title}
                                        </h2>
                                        <p className="mt-1 text-[10px] text-slate-500">
                                            Putaran selesai:{' '}
                                            {selectedMeeting.rounds_completed}
                                            {' · '}
                                            {selectedMeeting.messages?.length ??
                                                selectedMeeting.messages_count ??
                                                0}{' '}
                                            pesan
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {selectedMeeting.status ===
                                            'awaiting_director' && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleContinue()
                                                }
                                                disabled={isSubmitting}
                                                className="border border-[#5b7362]/30 px-3 py-2 text-[10px] font-semibold text-[#5b7362] transition hover:bg-[#edf1ed] disabled:opacity-50"
                                            >
                                                Lanjutkan 2 putaran
                                            </button>
                                        )}
                                        {selectedMeeting.status ===
                                            'running' && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleFinish()
                                                }
                                                disabled={isSubmitting}
                                                className="border border-slate-700 px-3 py-2 text-[10px] font-semibold text-slate-300 transition hover:border-slate-500 disabled:opacity-50"
                                            >
                                                Hentikan rapat
                                            </button>
                                        )}
                                        {selectedMeeting.status ===
                                            'failed' && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleRetry()
                                                }
                                                disabled={isSubmitting}
                                                className="border border-[#5b7362]/30 px-3 py-2 text-[10px] font-semibold text-[#5b7362] transition hover:bg-[#edf1ed] disabled:opacity-50"
                                            >
                                                {isSubmitting
                                                    ? 'Menjadwalkan...'
                                                    : 'Coba lagi'}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setError(null);
                                                setIsDeleteConfirmOpen(true);
                                            }}
                                            disabled={isSubmitting}
                                            className="border border-rose-400/20 px-3 py-2 text-[10px] font-semibold text-rose-300 transition hover:bg-rose-400/10 disabled:opacity-50"
                                        >
                                            Hapus
                                        </button>
                                    </div>
                                </header>

                                {selectedMeeting.error_message !== null && (
                                    <div
                                        role="alert"
                                        className="border-b border-rose-400/20 bg-rose-400/[0.06] px-5 py-3 text-xs leading-5 text-rose-200"
                                    >
                                        {selectedMeeting.error_message}
                                        {selectedMeeting.error_type !== null &&
                                            ` (${selectedMeeting.error_type})`}
                                    </div>
                                )}

                                <div
                                    className="flex-1 space-y-3 overflow-y-auto px-4 py-5 sm:px-6"
                                    aria-live="polite"
                                >
                                    {(selectedMeeting.messages ?? []).map(
                                        (message) => {
                                            const isDirector =
                                                message.speaker_type ===
                                                'director';
                                            const isSummary =
                                                message.kind === 'summary';

                                            return (
                                                <article
                                                    key={message.id}
                                                    className={`border p-4 transition ${
                                                        isDirector
                                                            ? 'border-slate-700 bg-[#edf1ed]'
                                                            : isSummary
                                                              ? 'border-[#aa8e63]/30 bg-[#f4f0e8]'
                                                              : 'border-slate-800 bg-white'
                                                    }`}
                                                >
                                                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className={`h-1.5 w-1.5 rounded-full ${
                                                                    isDirector
                                                                        ? 'bg-slate-400'
                                                                        : isSummary
                                                                          ? 'bg-[#aa8e63]'
                                                                          : 'bg-cyan-400'
                                                                }`}
                                                            />
                                                            <h3
                                                                className={`text-xs font-semibold ${
                                                                    isSummary
                                                                        ? 'text-[#7a6340]'
                                                                        : 'text-slate-200'
                                                                }`}
                                                            >
                                                                {messageTitle(
                                                                    message,
                                                                )}
                                                            </h3>
                                                            {message.kind !==
                                                                'instruction' && (
                                                                <span className="text-[9px] text-slate-600">
                                                                    Putaran{' '}
                                                                    {
                                                                        message.round
                                                                    }
                                                                </span>
                                                            )}
                                                        </div>
                                                        {message.status !==
                                                            'completed' && (
                                                            <span className="text-[9px] font-semibold tracking-[0.08em] text-[#5b7362] uppercase">
                                                                {message.status ===
                                                                'processing'
                                                                    ? 'Sedang berpikir...'
                                                                    : message.status ===
                                                                        'pending'
                                                                      ? 'Menunggu giliran'
                                                                      : message.status ===
                                                                          'failed'
                                                                        ? 'Gagal'
                                                                        : 'Dibatalkan'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {message.content !== '' ? (
                                                        <p className="text-sm leading-6 whitespace-pre-wrap text-slate-300">
                                                            {message.content}
                                                        </p>
                                                    ) : (
                                                        <p className="text-xs text-slate-600">
                                                            Menunggu respons
                                                            employee...
                                                        </p>
                                                    )}
                                                    {message.error_message !==
                                                        null && (
                                                        <p className="mt-2 text-xs text-rose-300">
                                                            {
                                                                message.error_message
                                                            }
                                                        </p>
                                                    )}
                                                </article>
                                            );
                                        },
                                    )}
                                    {selectedMeeting.status === 'running' && (
                                        <p className="px-1 py-2 text-center text-[10px] text-slate-500">
                                            Ollama memproses satu respons dalam
                                            satu waktu. Rapat terus berjalan
                                            tanpa batas waktu total.
                                        </p>
                                    )}
                                </div>

                                <footer className="border-t border-slate-800 px-5 py-3 text-[10px] text-slate-600">
                                    Dibuat{' '}
                                    {formatTime(selectedMeeting.created_at)}
                                    {selectedMeeting.status ===
                                        'awaiting_director' &&
                                        ' · Kamu dapat melanjutkan diskusi atau menghapus rapat.'}
                                </footer>
                            </>
                        )}
                    </section>
                </div>
            </DirectorLayout>
            <ConfirmDeleteDialog
                isOpen={isDeleteConfirmOpen}
                title="Yakin ingin menghapus riwayat rapat ini?"
                description={`“${selectedMeeting?.title ?? ''}” beserta seluruh transkrip akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
                isDeleting={isSubmitting}
                errorMessage={error}
                onConfirm={() => void handleDelete()}
                onCancel={() => setIsDeleteConfirmOpen(false)}
            />
            <SuccessToast
                message={toastMessage}
                onClose={() => setToastMessage(null)}
            />
        </>
    );
}
