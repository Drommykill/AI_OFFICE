import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../lib/atlas-chat-api';

export interface ProjectArtifactEditorArtifact {
    name: string;
    path: string;
    media_type: string;
    preview_url: string;
    revise_url: string;
    assigned_agent: string;
}

interface ProjectArtifactEditorProps {
    artifact: ProjectArtifactEditorArtifact;
    onClose: () => void;
}

interface ArtifactContent {
    name: string;
    path: string;
    media_type: string;
    content: string;
    assigned_agent: string;
    related_files: {
        path: string;
        media_type: string;
        content: string;
    }[];
}

interface ArtifactRevision {
    content: string;
    model: string;
    agent_role: string;
}

const agents = [
    { id: 'atlas', name: 'Atlas' },
    { id: 'nova', name: 'Nova' },
    { id: 'cipher', name: 'Cipher' },
    { id: 'pixel', name: 'Pixel' },
    { id: 'ledger', name: 'Ledger' },
    { id: 'sentinel', name: 'Sentinel' },
    { id: 'grace', name: 'Grace' },
];

const previewSecurityPolicy =
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
    `style-src 'unsafe-inline' data:; script-src 'unsafe-inline'; ` +
    `img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; ` +
    `form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">`;

const previewStorageShim =
    `<script>(()=>{const data=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{` +
    `get length(){return data.size},key:index=>Array.from(data.keys())[index]??null,` +
    `getItem:key=>data.has(String(key))?data.get(String(key)):null,` +
    `setItem:(key,value)=>data.set(String(key),String(value)),` +
    `removeItem:key=>data.delete(String(key)),clear:()=>data.clear()}})})();</script>`;

function findLocalFile(
    reference: string,
    files: ArtifactContent['related_files'],
): ArtifactContent['related_files'][number] | null {
    if (/^(?:[a-z]+:|\/\/|#)/i.test(reference)) {
        return null;
    }

    const path = reference.split(/[?#]/, 1)[0].replace(/^(?:\.\/)+/, '');

    return (
        files.find(
            (file) => file.path === path || file.path.endsWith(`/${path}`),
        ) ?? null
    );
}

function inlineLocalAssets(
    content: string,
    files: ArtifactContent['related_files'],
): string {
    const withStyles = content.replace(/<link\b[^>]*>/gi, (link) => {
        const relation = /\brel=["']([^"']+)["']/i.exec(link)?.[1];
        const reference = /\bhref=["']([^"']+)["']/i.exec(link)?.[1];
        const file =
            relation?.toLowerCase().split(/\s+/).includes('stylesheet') &&
            reference !== undefined
                ? findLocalFile(reference, files)
                : null;

        return file?.media_type === 'text/css'
            ? `<style>${file.content.replace(/<\/style/gi, '<\\/style')}</style>`
            : link;
    });

    return withStyles.replace(
        /<script\b[^>]*>\s*<\/script>/gi,
        (script) => {
            const reference = /\bsrc=["']([^"']+)["']/i.exec(script)?.[1];
            const file =
                reference === undefined
                    ? null
                    : findLocalFile(reference, files);

            return file?.media_type === 'text/javascript'
                ? `<script>${file.content.replace(/<\/script/gi, '<\\/script')}</script>`
                : script;
        },
    );
}

function createPreviewDocument(
    content: string,
    files: ArtifactContent['related_files'],
): string {
    const previewContent = inlineLocalAssets(content, files);
    const previewHead = `${previewSecurityPolicy}${previewStorageShim}`;

    if (/<head\b[^>]*>/i.test(previewContent)) {
        return previewContent.replace(
            /<head\b[^>]*>/i,
            (head) => `${head}${previewHead}`,
        );
    }

    if (/<html\b[^>]*>/i.test(previewContent)) {
        return previewContent.replace(
            /<html\b[^>]*>/i,
            (html) => `${html}<head>${previewHead}</head>`,
        );
    }

    return `<!doctype html><html><head>${previewHead}</head><body>${previewContent}</body></html>`;
}

function isHtmlArtifact(artifact: ArtifactContent): boolean {
    return (
        artifact.media_type === 'text/html' ||
        /\.html?$/i.test(artifact.name)
    );
}

function isBase64Content(content: string): boolean {
    const normalized = content.replace(/\s/g, '');

    return (
        normalized.length > 0 &&
        normalized.length % 4 === 0 &&
        /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
            normalized,
        )
    );
}

function getMediaPreviewSource(artifact: ArtifactContent): string | null {
    const content = artifact.content.trim();
    const dataUrl = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(content);

    if (dataUrl !== null) {
        return dataUrl[1] === artifact.media_type ? content : null;
    }

    if (
        (artifact.media_type.startsWith('image/') ||
            artifact.media_type.startsWith('audio/') ||
            artifact.media_type.startsWith('video/')) &&
        isBase64Content(content)
    ) {
        return `data:${artifact.media_type};base64,${content.replace(/\s/g, '')}`;
    }

    return null;
}

function createArtifactBlob(artifact: ArtifactContent): Blob {
    const content = artifact.content.trim();
    const dataUrl = /^data:([^;,]+)(;base64)?,([\s\S]*)$/i.exec(content);

    if (dataUrl !== null && dataUrl[1] === artifact.media_type) {
        if (dataUrl[2] !== undefined) {
            const binary = window.atob(dataUrl[3]);

            return new Blob(
                [Uint8Array.from(binary, (character) => character.charCodeAt(0))],
                { type: artifact.media_type },
            );
        }

        return new Blob([decodeURIComponent(dataUrl[3])], {
            type: artifact.media_type,
        });
    }

    if (
        (artifact.media_type.startsWith('image/') ||
            artifact.media_type.startsWith('audio/') ||
            artifact.media_type.startsWith('video/')) &&
        isBase64Content(content)
    ) {
        const binary = window.atob(content.replace(/\s/g, ''));

        return new Blob(
            [Uint8Array.from(binary, (character) => character.charCodeAt(0))],
            { type: artifact.media_type },
        );
    }

    return new Blob([artifact.content], { type: artifact.media_type });
}

function formatAgent(agentRole: string): string {
    return agents.find((agent) => agent.id === agentRole)?.name ?? agentRole;
}

export function ProjectArtifactEditor({
    artifact,
    onClose,
}: ProjectArtifactEditorProps) {
    const [file, setFile] = useState<ArtifactContent | null>(null);
    const [content, setContent] = useState('');
    const [previewedContent, setPreviewedContent] = useState('');
    const [agentRole, setAgentRole] = useState(artifact.assigned_agent);
    const [instruction, setInstruction] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isRevising, setIsRevising] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    useEffect(() => {
        let isMounted = true;

        atlasChatRequest<ArtifactContent>(artifact.preview_url)
            .then(({ data }) => {
                if (!isMounted) {
                    return;
                }

                setFile(data);
                setContent(data.content);
                setPreviewedContent(data.content);
                setAgentRole(data.assigned_agent);
            })
            .catch((loadError: unknown) => {
                if (isMounted) {
                    setError(getAtlasChatErrorMessage(loadError));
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
    }, [artifact.preview_url]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !isRevising) {
                onClose();
            }
        };
        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isRevising, onClose]);

    const isPreviewCurrent = content === previewedContent;
    const supportsHtmlPreview =
        file !== null &&
        (isHtmlArtifact(file) || file.media_type === 'image/svg+xml');
    const isVideoArtifact =
        file !== null && file.media_type.startsWith('video/');
    const mediaPreviewSource =
        file === null ? null : getMediaPreviewSource(file);

    async function requestRevision(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (
            file === null ||
            instruction.trim().length < 3 ||
            content.length === 0 ||
            isRevising
        ) {
            return;
        }

        setError(null);
        setNotice(null);
        setIsRevising(true);

        try {
            const response = await atlasChatRequest<ArtifactRevision>(
                artifact.revise_url,
                'POST',
                {
                    instruction: instruction.trim(),
                    content,
                    agent_role: agentRole,
                    file_path: artifact.path,
                },
            );

            setContent(response.data.content);
            setPreviewedContent(response.data.content);
            setInstruction('');
            setNotice(
                `${formatAgent(response.data.agent_role)} mengusulkan revisi menggunakan ${response.data.model}.`,
            );
        } catch (revisionError: unknown) {
            setError(getAtlasChatErrorMessage(revisionError));
        } finally {
            setIsRevising(false);
        }
    }

    function downloadReviewedDraft() {
        if (file === null || !isPreviewCurrent || isRevising) {
            return;
        }

        let blob: Blob;

        try {
            blob = createArtifactBlob({ ...file, content });
        } catch {
            setError('Isi file media tidak dapat didekode untuk diunduh.');

            return;
        }

        const url = URL.createObjectURL(blob);
        const downloadLink = document.createElement('a');

        downloadLink.href = url;
        downloadLink.download = file.name.split('/').pop() ?? file.name;
        document.body.append(downloadLink);
        downloadLink.click();
        downloadLink.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice('File hasil preview diunduh. Versi asli di proyek tetap aman.');
    }

    return (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[#18201b]/55 p-3 backdrop-blur-[2px] sm:p-6">
            <section
                aria-labelledby="artifact-editor-title"
                aria-modal="true"
                className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-[#29322c]/10 bg-[#f7f8f6] shadow-2xl sm:max-h-[calc(100dvh-3rem)]"
                role="dialog"
            >
                <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#29322c]/10 bg-white px-4 py-4 sm:px-6">
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold tracking-[0.16em] text-[#778477] uppercase">
                            Tinjau hasil sebelum diunduh
                        </p>
                        <h2
                            className="mt-1 truncate text-lg font-semibold text-[#29322c]"
                            id="artifact-editor-title"
                        >
                            {file?.name ?? artifact.name}
                        </h2>
                        <p className="mt-1 text-xs text-[#717970]">
                            {file
                                ? `${file.media_type} · dibuat oleh ${formatAgent(file.assigned_agent)}`
                                : 'Memuat artifact dari proyek'}
                        </p>
                    </div>
                    <button
                        type="button"
                        aria-label="Tutup editor artifact"
                        onClick={onClose}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#29322c]/10 text-[#626c63] transition hover:bg-[#f0f1ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b7362]"
                    >
                        <svg
                            aria-hidden="true"
                            className="h-4 w-4"
                            viewBox="0 0 20 20"
                            fill="none"
                        >
                            <path
                                d="m5 5 10 10M15 5 5 15"
                                stroke="currentColor"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                            />
                        </svg>
                    </button>
                </header>

                {error && (
                    <p
                        role="alert"
                        className="mx-4 mt-4 rounded-lg border border-[#944c45]/20 bg-[#fae8e6] px-3 py-2 text-sm text-[#944c45] sm:mx-6"
                    >
                        {error}
                    </p>
                )}
                {notice && (
                    <p
                        role="status"
                        className="mx-4 mt-4 rounded-lg border border-[#405748]/15 bg-[#e8f0e8] px-3 py-2 text-sm text-[#405748] sm:mx-6"
                    >
                        {notice}
                    </p>
                )}

                {isLoading ? (
                    <div
                        aria-label="Memuat file"
                        className="grid min-h-80 place-items-center text-sm text-[#717970]"
                        role="status"
                    >
                        Membuka hasil kerja...
                    </div>
                ) : (
                    <div
                        className={`grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 lg:overflow-hidden lg:p-6 ${
                            isVideoArtifact
                                ? 'lg:grid-cols-1'
                                : 'lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]'
                        }`}
                    >
                        {!isVideoArtifact && (
                            <section className="flex min-h-[420px] min-w-0 flex-col gap-3">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-sm font-semibold text-[#29322c]">
                                        Editor
                                    </h3>
                                    <p className="mt-0.5 text-xs text-[#858e85]">
                                        File asli tidak berubah sampai Anda
                                        mengunduh versi ini.
                                    </p>
                                </div>
                                <span className="text-[11px] tabular-nums text-[#858e85]">
                                    {content.length.toLocaleString('id-ID')}{' '}
                                    karakter
                                </span>
                            </div>

                            <form
                                onSubmit={(event) => void requestRevision(event)}
                                className="grid gap-2 rounded-xl border border-[#29322c]/10 bg-white p-3 sm:grid-cols-[130px_minmax(0,1fr)_auto]"
                            >
                                <label className="sr-only" htmlFor="revision-agent">
                                    Pilih AI untuk revisi
                                </label>
                                <select
                                    id="revision-agent"
                                    value={agentRole}
                                    onChange={(event) =>
                                        setAgentRole(event.target.value)
                                    }
                                    disabled={isRevising}
                                    className="h-10 rounded-lg border border-[#29322c]/10 bg-[#f7f8f6] px-2 text-xs text-[#29322c] outline-none focus:border-[#5b7362] disabled:opacity-60"
                                >
                                    {agents.map((agent) => (
                                        <option key={agent.id} value={agent.id}>
                                            {agent.name}
                                        </option>
                                    ))}
                                </select>
                                <label
                                    className="sr-only"
                                    htmlFor="revision-instruction"
                                >
                                    Instruksi revisi
                                </label>
                                <input
                                    id="revision-instruction"
                                    value={instruction}
                                    onChange={(event) =>
                                        setInstruction(event.target.value)
                                    }
                                    maxLength={1000}
                                    placeholder="Contoh: tambahkan filter tanggal"
                                    disabled={isRevising || file === null}
                                    className="h-10 min-w-0 rounded-lg border border-[#29322c]/10 bg-[#f7f8f6] px-3 text-xs text-[#29322c] outline-none placeholder:text-[#a1a8a0] focus:border-[#5b7362] disabled:opacity-60"
                                />
                                <button
                                    type="submit"
                                    disabled={
                                        isRevising ||
                                        file === null ||
                                        instruction.trim().length < 3
                                    }
                                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#405748] px-3 text-xs font-semibold text-white transition hover:bg-[#33463a] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {isRevising ? (
                                        <>
                                            <span className="h-3 w-3 animate-spin rounded-full border border-white/40 border-t-white" />
                                            Merevisi
                                        </>
                                    ) : (
                                        'Minta revisi AI'
                                    )}
                                </button>
                            </form>

                            <label
                                className="sr-only"
                                htmlFor="artifact-source"
                            >
                                Isi file yang dapat diedit
                            </label>
                            <textarea
                                id="artifact-source"
                                value={content}
                                onChange={(event) => {
                                    setContent(event.target.value);
                                    setError(null);
                                    setNotice(null);
                                }}
                                maxLength={100000}
                                disabled={file === null || isRevising}
                                spellCheck={false}
                                className="min-h-[280px] flex-1 resize-y rounded-xl border border-[#29322c]/10 bg-white p-4 font-mono text-xs leading-5 text-[#29322c] outline-none focus:border-[#5b7362] disabled:opacity-60 lg:resize-none"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="text-[11px] text-[#858e85]">
                                    {isPreviewCurrent
                                        ? 'Preview menampilkan isi editor saat ini.'
                                        : 'Ada perubahan yang belum dipratinjau.'}
                                </p>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPreviewedContent(content);
                                            setError(null);
                                            setNotice(
                                                'Preview diperbarui dari isi editor.',
                                            );
                                        }}
                                        disabled={
                                            file === null ||
                                            isPreviewCurrent ||
                                            isRevising
                                        }
                                        className="rounded-lg border border-[#29322c]/15 px-3 py-2 text-xs font-medium text-[#405748] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                                    >
                                        Perbarui preview
                                    </button>
                                    <button
                                        type="button"
                                        onClick={downloadReviewedDraft}
                                        disabled={
                                            file === null ||
                                            !isPreviewCurrent ||
                                            isRevising
                                        }
                                        className="rounded-lg bg-[#29322c] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#3d4940] disabled:cursor-not-allowed disabled:opacity-45"
                                    >
                                        Unduh hasil
                                    </button>
                                </div>
                            </div>
                            </section>
                        )}

                        <section
                            className={`flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-xl border border-[#29322c]/10 bg-white ${
                                isVideoArtifact ? 'lg:min-h-[560px]' : ''
                            }`}
                        >
                            <div className="flex shrink-0 items-center justify-between border-b border-[#29322c]/10 px-4 py-3">
                                <div>
                                    <h3 className="text-sm font-semibold text-[#29322c]">
                                        Preview
                                    </h3>
                                    <p className="mt-0.5 text-[11px] text-[#858e85]">
                                        HTML berjalan dalam sandbox; akses
                                        jaringan dinonaktifkan. Penyimpanan
                                        preview bersifat sementara.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    {isVideoArtifact && (
                                        <button
                                            type="button"
                                            onClick={downloadReviewedDraft}
                                            disabled={
                                                !isPreviewCurrent || isRevising
                                            }
                                            className="rounded-lg bg-[#29322c] px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-[#3d4940] disabled:cursor-not-allowed disabled:opacity-45"
                                        >
                                            Unduh MP4
                                        </button>
                                    )}
                                    {file && (
                                        <span className="rounded-full bg-[#eff2ec] px-2.5 py-1 text-[10px] font-medium text-[#53664f]">
                                            {file.media_type}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {file && supportsHtmlPreview ? (
                                <iframe
                                    key={previewedContent}
                                    title={`Preview ${file.name}`}
                                    sandbox="allow-scripts"
                                    referrerPolicy="no-referrer"
                                    srcDoc={createPreviewDocument(
                                        previewedContent,
                                        file.related_files,
                                    )}
                                    className="min-h-[360px] flex-1 bg-white"
                                />
                            ) : file && mediaPreviewSource !== null ? (
                                file.media_type.startsWith('image/') ? (
                                    <div className="grid min-h-[360px] flex-1 place-items-center overflow-auto p-4">
                                        <img
                                            src={mediaPreviewSource}
                                            alt={`Preview ${file.name}`}
                                            className="max-h-full max-w-full object-contain"
                                        />
                                    </div>
                                ) : file.media_type.startsWith('video/') ? (
                                    <div className="grid min-h-[360px] flex-1 place-items-center bg-[#18201b] p-4">
                                        <video
                                            controls
                                            playsInline
                                            src={mediaPreviewSource}
                                            className="max-h-full max-w-full"
                                        />
                                    </div>
                                ) : (
                                    <div className="grid min-h-[360px] flex-1 place-items-center bg-[#f7f8f6] p-6">
                                        <audio
                                            controls
                                            src={mediaPreviewSource}
                                            className="w-full max-w-xl"
                                        />
                                    </div>
                                )
                            ) : (
                                <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-5 text-[#525c53]">
                                    {previewedContent}
                                </pre>
                            )}
                        </section>
                    </div>
                )}
            </section>
        </div>
    );
}
