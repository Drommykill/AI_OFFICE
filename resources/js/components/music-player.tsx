import { useEffect, useRef, useState } from 'react';
import type {
    ChangeEvent,
    MouseEvent as ReactMouseEvent,
    PointerEvent as ReactPointerEvent,
} from 'react';

function formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return '0:00';
    }

    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60);

    return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function VinylRecord({ isPlaying }: { isPlaying: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={`music-player-vinyl relative grid size-11 shrink-0 place-items-center rounded-full border border-[#43564a] bg-[#18231c] shadow-[0_3px_10px_rgba(0,0,0,0.35)] ${
                isPlaying ? 'is-playing' : ''
            }`}
        >
            <span className="absolute inset-[5px] rounded-full border border-[#34473a]" />
            <span className="absolute inset-[10px] rounded-full border border-[#405345]" />
            <span className="size-2 rounded-full bg-[#d4b875]" />
        </span>
    );
}

function TransportIcon({ isPlaying }: { isPlaying: boolean }) {
    return (
        <svg
            aria-hidden="true"
            fill="currentColor"
            viewBox="0 0 24 24"
            className="size-4"
        >
            {isPlaying ? (
                <path d="M7 5h4v14H7zm6 0h4v14h-4z" />
            ) : (
                <path d="M8 5v14l11-7z" />
            )}
        </svg>
    );
}

function UploadIcon() {
    return (
        <svg
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
            className="size-4"
        >
            <path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" />
        </svg>
    );
}

function TrackStepIcon({ direction }: { direction: 'previous' | 'next' }) {
    return (
        <svg
            aria-hidden="true"
            fill="currentColor"
            viewBox="0 0 24 24"
            className="size-4"
        >
            {direction === 'previous' ? (
                <path d="M6 5h2v14H6zm13 0v14L9 12z" />
            ) : (
                <path d="M16 5h2v14h-2zM5 5l10 7-10 7z" />
            )}
        </svg>
    );
}

function RepeatIcon() {
    return (
        <svg
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
            className="size-4"
        >
            <path d="m17 2 4 4-4 4" />
            <path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" />
            <path d="M21 13v2a3 3 0 0 1-3 3H3" />
        </svg>
    );
}

export function MusicPlayer() {
    const audioRef = useRef<HTMLAudioElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const dragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
        moved: boolean;
    } | null>(null);
    const suppressDiscClickRef = useRef(false);
    const shouldAutoPlayNextTrackRef = useRef(false);
    const [tracks, setTracks] = useState<{ name: string; source: string }[]>(
        [],
    );
    const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
    const [isIslandExpanded, setIsIslandExpanded] = useState(false);
    const [isRepeating, setIsRepeating] = useState(false);
    const [discPosition, setDiscPosition] = useState<{
        x: number;
        y: number;
    } | null>(null);
    const [opensToRight, setOpensToRight] = useState(false);
    const [opensDown, setOpensDown] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(0.65);
    const [error, setError] = useState<string | null>(null);
    const currentTrack = tracks[currentTrackIndex];
    const source = currentTrack?.source ?? null;
    const trackName = currentTrack?.name ?? '';

    useEffect(() => {
        return () => {
            tracks.forEach((track) => URL.revokeObjectURL(track.source));
        };
    }, [tracks]);

    useEffect(() => {
        if (audioRef.current) {
            audioRef.current.volume = volume;
        }
    }, [volume, source]);

    const chooseFile = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.currentTarget.files ?? []);

        event.currentTarget.value = '';

        if (files.length === 0) {
            return;
        }

        if (
            files.some((file) => file.type && !file.type.startsWith('audio/'))
        ) {
            setError('Pilih file audio yang didukung browser.');

            return;
        }

        audioRef.current?.pause();
        setTracks(
            files.map((file) => ({
                name: file.name.replace(/\.[^.]+$/, '') || file.name,
                source: URL.createObjectURL(file),
            })),
        );
        setCurrentTrackIndex(0);
        setCurrentTime(0);
        setDuration(0);
        setIsPlaying(false);
        setError(null);
    };

    const togglePlayback = async () => {
        const audio = audioRef.current;

        if (!audio || !source) {
            chooseFile();

            return;
        }

        if (audio.paused) {
            try {
                await audio.play();
                setError(null);
            } catch {
                setIsPlaying(false);
                setError('File ini tidak dapat diputar oleh browser.');
            }

            return;
        }

        audio.pause();
    };

    const handleTimeChange = (event: ChangeEvent<HTMLInputElement>) => {
        const nextTime = Number(event.currentTarget.value);

        setCurrentTime(nextTime);

        if (audioRef.current) {
            audioRef.current.currentTime = nextTime;
        }
    };

    const handleVolumeChange = (event: ChangeEvent<HTMLInputElement>) => {
        setVolume(Number(event.currentTarget.value));
    };

    const seekBy = (seconds: number) => {
        const audio = audioRef.current;

        if (!audio || duration <= 0) {
            return;
        }

        const nextTime = Math.max(
            0,
            Math.min(duration, audio.currentTime + seconds),
        );

        audio.currentTime = nextTime;
        setCurrentTime(nextTime);
    };

    const stepTrack = (direction: -1 | 1) => {
        if (tracks.length < 2) {
            return;
        }

        const audio = audioRef.current;

        shouldAutoPlayNextTrackRef.current = Boolean(audio && !audio.paused);
        audio?.pause();
        setCurrentTrackIndex(
            (currentTrackIndex + direction + tracks.length) % tracks.length,
        );
        setCurrentTime(0);
        setDuration(0);
        setIsPlaying(false);
        setError(null);
    };

    const handleDiscPointerDown = (
        event: ReactPointerEvent<HTMLButtonElement>,
    ) => {
        if (event.button !== 0) {
            return;
        }

        const bounds = event.currentTarget.getBoundingClientRect();

        suppressDiscClickRef.current = false;
        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: bounds.left,
            originY: bounds.top,
            moved: false,
        };
        setDiscPosition({ x: bounds.left, y: bounds.top });
        setOpensToRight(bounds.left < (window.innerWidth - bounds.width) / 2);
        setOpensDown(bounds.top < (window.innerHeight - bounds.height) / 2);
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const handleDiscPointerMove = (
        event: ReactPointerEvent<HTMLButtonElement>,
    ) => {
        const drag = dragRef.current;

        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }

        const deltaX = event.clientX - drag.startX;
        const deltaY = event.clientY - drag.startY;

        if (!drag.moved && Math.hypot(deltaX, deltaY) < 5) {
            return;
        }

        drag.moved = true;
        suppressDiscClickRef.current = true;

        const bounds = event.currentTarget.getBoundingClientRect();
        const x = Math.min(
            Math.max(8, drag.originX + deltaX),
            Math.max(8, window.innerWidth - bounds.width - 8),
        );
        const y = Math.min(
            Math.max(8, drag.originY + deltaY),
            Math.max(8, window.innerHeight - bounds.height - 8),
        );

        setDiscPosition({ x, y });
        setOpensToRight(x < (window.innerWidth - bounds.width) / 2);
        setOpensDown(y < (window.innerHeight - bounds.height) / 2);
    };

    const handleDiscPointerUp = (
        event: ReactPointerEvent<HTMLButtonElement>,
    ) => {
        if (dragRef.current?.pointerId === event.pointerId) {
            dragRef.current = null;
        }
    };

    const handleDiscClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
        if (suppressDiscClickRef.current) {
            suppressDiscClickRef.current = false;

            return;
        }

        if (!discPosition) {
            const bounds = event.currentTarget.getBoundingClientRect();

            setDiscPosition({ x: bounds.left, y: bounds.top });
            setOpensToRight(
                bounds.left < (window.innerWidth - bounds.width) / 2,
            );
            setOpensDown(bounds.top < (window.innerHeight - bounds.height) / 2);
        }

        setIsOpen((open) => !open);
    };

    return (
        <>
            <audio
                ref={audioRef}
                hidden
                preload="metadata"
                src={source ?? undefined}
                loop={isRepeating}
                onTimeUpdate={(event) =>
                    setCurrentTime(event.currentTarget.currentTime)
                }
                onLoadedMetadata={(event) => {
                    const loadedDuration = event.currentTarget.duration;

                    setDuration(
                        Number.isFinite(loadedDuration) ? loadedDuration : 0,
                    );

                    if (shouldAutoPlayNextTrackRef.current) {
                        shouldAutoPlayNextTrackRef.current = false;
                        void event.currentTarget.play().catch(() => {
                            setIsPlaying(false);
                            setError(
                                'File ini tidak dapat diputar oleh browser.',
                            );
                        });
                    }
                }}
                onPlay={() => {
                    setIsPlaying(true);
                    setHasStartedPlayback(true);
                    setIsOpen(false);
                }}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onError={() => {
                    setIsPlaying(false);
                    setError('File ini tidak dapat diputar oleh browser.');
                }}
            />
            <input
                ref={fileInputRef}
                accept="audio/*"
                aria-label="Pilih file musik"
                className="sr-only"
                multiple
                tabIndex={-1}
                type="file"
                onChange={handleFileChange}
            />

            {hasStartedPlayback && source && (
                <section
                    aria-label="Kontrol pemutar musik"
                    className={`music-player-island ${isIslandExpanded ? 'is-expanded' : ''}`}
                >
                    <button
                        aria-expanded={isIslandExpanded}
                        aria-label={`${isIslandExpanded ? 'Tutup' : 'Buka'} kontrol musik: ${trackName}`}
                        className="music-player-island-header"
                        type="button"
                        onClick={() =>
                            setIsIslandExpanded((expanded) => !expanded)
                        }
                    >
                        <span
                            aria-hidden="true"
                            className={`music-player-island-disc ${isPlaying ? 'is-playing' : ''}`}
                        >
                            <span />
                        </span>
                        <span className="music-player-island-copy">
                            <span className="music-player-island-label">
                                {isPlaying ? 'NOW PLAYING' : 'PAUSED'}
                            </span>
                            <span className="music-player-island-title">
                                {trackName}
                            </span>
                        </span>
                        <span
                            aria-hidden="true"
                            className={`music-player-island-bars ${isPlaying ? 'is-playing' : ''}`}
                        >
                            {[8, 14, 10, 17, 11].map((height, index) => (
                                <span
                                    key={index}
                                    style={{
                                        height,
                                        animationDelay: `${index * 90}ms`,
                                    }}
                                />
                            ))}
                        </span>
                    </button>
                    <div
                        aria-hidden={!isIslandExpanded}
                        className="music-player-island-controls"
                        inert={!isIslandExpanded}
                    >
                        {error && (
                            <p
                                className="music-player-island-error"
                                role="alert"
                            >
                                {error}
                            </p>
                        )}
                        <div className="music-player-island-timeline">
                            <input
                                aria-label="Posisi musik"
                                className="music-player-island-seek"
                                disabled={duration <= 0}
                                max={duration || 0}
                                min={0}
                                step={1}
                                type="range"
                                value={Math.min(currentTime, duration || 0)}
                                onChange={handleTimeChange}
                            />
                            <div className="music-player-island-times">
                                <span>{formatTime(currentTime)}</span>
                                <span>{formatTime(duration)}</span>
                            </div>
                        </div>
                        <div className="music-player-island-transport">
                            <button
                                aria-label="Pilih lagu"
                                className="music-player-control-button"
                                type="button"
                                onClick={chooseFile}
                            >
                                <UploadIcon />
                            </button>
                            <button
                                aria-label="Lagu sebelumnya"
                                className="music-player-control-button"
                                disabled={tracks.length < 2}
                                type="button"
                                onClick={() => stepTrack(-1)}
                            >
                                <TrackStepIcon direction="previous" />
                            </button>
                            <button
                                aria-label="Mundur 10 detik"
                                className="music-player-control-button"
                                disabled={duration <= 0}
                                type="button"
                                onClick={() => seekBy(-10)}
                            >
                                <span className="music-player-skip-label">
                                    −10
                                </span>
                            </button>
                            <button
                                aria-label={
                                    isPlaying ? 'Jeda musik' : 'Putar musik'
                                }
                                className="music-player-control-button is-primary"
                                type="button"
                                onClick={togglePlayback}
                            >
                                <TransportIcon isPlaying={isPlaying} />
                            </button>
                            <button
                                aria-label="Maju 10 detik"
                                className="music-player-control-button"
                                disabled={duration <= 0}
                                type="button"
                                onClick={() => seekBy(10)}
                            >
                                <span className="music-player-skip-label">
                                    +10
                                </span>
                            </button>
                            <button
                                aria-label="Lagu berikutnya"
                                className="music-player-control-button"
                                disabled={tracks.length < 2}
                                type="button"
                                onClick={() => stepTrack(1)}
                            >
                                <TrackStepIcon direction="next" />
                            </button>
                            <button
                                aria-label="Ulangi lagu"
                                aria-pressed={isRepeating}
                                className={`music-player-control-button ${isRepeating ? 'is-active' : ''}`}
                                type="button"
                                onClick={() =>
                                    setIsRepeating((repeating) => !repeating)
                                }
                            >
                                <RepeatIcon />
                            </button>
                        </div>
                        <label className="music-player-island-volume">
                            <span>Volume</span>
                            <input
                                aria-label="Volume musik"
                                max={1}
                                min={0}
                                step={0.05}
                                type="range"
                                value={volume}
                                onChange={handleVolumeChange}
                            />
                        </label>
                    </div>
                </section>
            )}

            <div
                className={`music-player-dock fixed z-40 ${
                    isOpen ? 'is-open' : ''
                } ${hasStartedPlayback ? 'is-playback-hidden' : ''} ${
                    discPosition
                        ? 'is-positioned'
                        : 'right-3 bottom-3 sm:right-5 sm:bottom-5'
                }`}
                aria-hidden={hasStartedPlayback}
                inert={hasStartedPlayback}
                style={
                    discPosition
                        ? {
                              left: discPosition.x,
                              top: discPosition.y,
                          }
                        : undefined
                }
            >
                <button
                    aria-expanded={isOpen}
                    aria-label={
                        isOpen
                            ? 'Tutup pemutar musik. Seret untuk memindahkan'
                            : 'Buka pemutar musik. Seret untuk memindahkan'
                    }
                    className="music-player-disc"
                    type="button"
                    onPointerDown={handleDiscPointerDown}
                    onPointerMove={handleDiscPointerMove}
                    onPointerUp={handleDiscPointerUp}
                    onPointerCancel={handleDiscPointerUp}
                    onClick={handleDiscClick}
                >
                    <VinylRecord isPlaying={isPlaying} />
                </button>
                <div
                    aria-hidden={!isOpen}
                    className={`music-player-panel-shell ${
                        isOpen ? 'is-open' : ''
                    } ${opensToRight ? 'opens-right' : ''} ${
                        opensDown ? 'opens-down' : ''
                    }`}
                    inert={!isOpen}
                    style={
                        isOpen && discPosition && window.innerWidth <= 800
                            ? opensDown
                                ? {
                                      top: discPosition.y + 68,
                                      bottom: 'auto',
                                  }
                                : {
                                      top: 'auto',
                                      bottom:
                                          window.innerHeight -
                                          discPosition.y +
                                          12,
                                  }
                            : undefined
                    }
                >
                    <section
                        aria-label="Pemutar musik lokal"
                        className="music-player-panel w-[min(22rem,calc(100vw-5.5rem))] rounded-2xl border border-[#e1e5e1] bg-white p-4 text-[#29322c] shadow-[0_18px_48px_rgba(27,34,29,0.16)] sm:p-5"
                        style={
                            isOpen && discPosition
                                ? {
                                      maxHeight: opensDown
                                          ? window.innerHeight -
                                            discPosition.y -
                                            (window.innerWidth <= 800 ? 76 : 8)
                                          : discPosition.y +
                                            (window.innerWidth <= 800
                                                ? -20
                                                : 56 - 8),
                                  }
                                : undefined
                        }
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                                <p className="text-[9px] font-semibold tracking-[0.18em] text-[#6d8373] uppercase">
                                    Now playing
                                </p>
                                <p className="truncate text-sm font-semibold">
                                    {trackName || 'Belum ada musik'}
                                </p>
                            </div>
                            <button
                                aria-label="Minimalkan pemutar musik"
                                className="grid size-8 shrink-0 place-items-center rounded-full text-[#737e76] transition hover:bg-[#f1f3f0] hover:text-[#29322c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d8373]"
                                type="button"
                                onClick={() => setIsOpen(false)}
                            >
                                <svg
                                    aria-hidden="true"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeWidth="1.7"
                                    viewBox="0 0 24 24"
                                    className="size-4"
                                >
                                    <path d="M6 12h12" />
                                </svg>
                            </button>
                        </div>

                        <div className="mt-5 rounded-xl bg-[#f7f8f6] px-4 py-4">
                            <div className="flex items-center justify-between gap-4">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">
                                        {trackName ||
                                            'Pilih musik dari perangkat'}
                                    </p>
                                    <p className="mt-1 text-[10px] tracking-[0.12em] text-[#737e76] uppercase">
                                        Audio lokal · tidak diunggah
                                    </p>
                                </div>
                                <div
                                    className="flex items-end gap-1"
                                    aria-hidden="true"
                                >
                                    {[10, 17, 12, 21, 14].map(
                                        (height, index) => (
                                            <span
                                                key={index}
                                                className={`w-1 rounded-full bg-[#8ba18e] ${
                                                    isPlaying
                                                        ? 'motion-safe:animate-pulse'
                                                        : ''
                                                }`}
                                                style={{ height }}
                                            />
                                        ),
                                    )}
                                </div>
                            </div>
                        </div>

                        {error && (
                            <p
                                className="mt-3 text-xs text-[#944c45]"
                                role="alert"
                            >
                                {error}
                            </p>
                        )}

                        <div className="mt-4">
                            <input
                                aria-label="Posisi musik"
                                className="h-1 w-full cursor-pointer accent-[#536e5a] disabled:cursor-not-allowed disabled:opacity-40"
                                disabled={!source || duration <= 0}
                                max={duration || 0}
                                min={0}
                                step={1}
                                type="range"
                                value={Math.min(currentTime, duration || 0)}
                                onChange={handleTimeChange}
                            />
                            <div className="mt-1 flex justify-between text-[10px] text-[#737e76] tabular-nums">
                                <span>{formatTime(currentTime)}</span>
                                <span>{formatTime(duration)}</span>
                            </div>
                        </div>

                        <div className="mt-3 flex items-center justify-center gap-4">
                            <button
                                aria-label="Pilih musik dari perangkat"
                                className="grid size-9 place-items-center rounded-full text-[#536e5a] transition hover:bg-[#edf1ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d8373]"
                                type="button"
                                onClick={chooseFile}
                            >
                                <UploadIcon />
                            </button>
                            <button
                                aria-label={
                                    isPlaying ? 'Jeda musik' : 'Putar musik'
                                }
                                className="grid size-11 place-items-center rounded-full bg-[#405748] text-white shadow-sm transition hover:bg-[#31483a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d8373] disabled:cursor-not-allowed disabled:opacity-45"
                                disabled={!source}
                                type="button"
                                onClick={togglePlayback}
                            >
                                <TransportIcon isPlaying={isPlaying} />
                            </button>
                            <label className="flex items-center gap-2 text-[#737e76]">
                                <svg
                                    aria-hidden="true"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="1.6"
                                    viewBox="0 0 24 24"
                                    className="size-4 shrink-0"
                                >
                                    <path d="M11 5 6 9H3v6h3l5 4z" />
                                    <path d="M15.5 8.5a5 5 0 0 1 0 7M18 5a9 9 0 0 1 0 14" />
                                </svg>
                                <input
                                    aria-label="Volume musik"
                                    className="w-16 cursor-pointer accent-[#536e5a]"
                                    max={1}
                                    min={0}
                                    step={0.05}
                                    type="range"
                                    value={volume}
                                    onChange={handleVolumeChange}
                                />
                            </label>
                        </div>

                        <p className="mt-4 text-center text-[10px] text-[#879189]">
                            Musik diputar langsung dari perangkat ini.
                        </p>
                    </section>
                </div>
            </div>
        </>
    );
}
