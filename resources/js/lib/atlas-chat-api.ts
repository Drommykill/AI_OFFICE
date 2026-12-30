export interface AtlasChatMessage {
    id: number;
    conversation_id: number;
    sender_type: string;
    agent_role: string | null;
    role: string;
    content: string;
    metadata: Record<string, unknown> | null;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    error_type: string | null;
    error_message: string | null;
    created_at: string;
    updated_at: string;
}

export interface AtlasConversation {
    id: number;
    title: string | null;
    title_status: 'idle' | 'pending' | 'processing' | 'completed' | 'failed';
    agent_role: string;
    status: string;
    metadata: Record<string, unknown> | null;
    messages: AtlasChatMessage[];
    created_at: string;
    updated_at: string;
}

export interface AtlasConversationTitle {
    id: number;
    title: string | null;
    title_status: AtlasConversation['title_status'];
}

export function conversationNeedsAiTitle(
    conversation: AtlasConversation,
): boolean {
    const title = conversation.title?.trim() ?? '';

    return (
        title === '' ||
        /^(percakapan|conversation)(\s*(#|no\.?)?\s*\d+)?$/i.test(title)
    );
}

export function getConversationTitleLabel(
    conversation: AtlasConversation,
): string {
    if (!conversationNeedsAiTitle(conversation)) {
        return conversation.title ?? 'Topik percakapan';
    }

    if (conversation.title_status === 'pending') {
        return 'Menunggu judul percakapan...';
    }

    if (conversation.title_status === 'processing') {
        return 'AI sedang menyusun judul...';
    }

    if (conversation.title_status === 'failed') {
        return 'Judul belum tersedia';
    }

    return 'Percakapan baru';
}

export interface WorkPlanTask {
    id: string;
    title: string;
    assigned_role: string;
    depends_on: string[];
}

export interface WorkPlanContent {
    objective: string;
    requirements: string[];
    tasks: WorkPlanTask[];
    expected_outputs: string[];
    acceptance_criteria: string[];
}

export interface WorkPlanTaskRun {
    id: number;
    task_key: string;
    title: string;
    assigned_agent: string;
    depends_on: string[];
    status: 'pending' | 'processing' | 'completed' | 'failed' | 'blocked';
    output_summary: string | null;
    result_payload: {
        evidence?: string[];
        assumptions?: string[];
        model?: string;
    } | null;
    artifact_payload: {
        name: string;
        media_type: string;
        content: string;
    } | null;
    error_type: string | null;
    error_message: string | null;
}

export interface AtlasWorkPlan {
    id: number;
    conversation_id: number;
    plan: WorkPlanContent | null;
    tasks: WorkPlanTaskRun[];
    report: string | null;
    status:
        | 'pending'
        | 'processing'
        | 'draft'
        | 'approved'
        | 'summarizing'
        | 'reporting'
        | 'completed'
        | 'rejected'
        | 'failed';
    error_type: string | null;
    error_message: string | null;
    approved_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface ApiEnvelope<T> {
    data: T;
}

export class AtlasChatRequestError extends Error {
    constructor(
        message: string,
        public readonly status: number,
    ) {
        super(message);
        this.name = 'AtlasChatRequestError';
    }
}

const errorMessages: Record<string, string> = {
    connection_failed:
        'Tidak dapat terhubung ke Ollama. Pastikan Ollama berjalan, lalu coba lagi.',
    model_not_found:
        'Model AI belum tersedia di Ollama. Pastikan model yang dikonfigurasi sudah diunduh.',
    timeout:
        'Permintaan ke Ollama melewati batas waktu. Coba lagi atau gunakan model yang lebih ringan.',
    http_error:
        'Layanan AI sedang bermasalah. Silakan coba lagi sebentar lagi.',
    invalid_response:
        'Respons dari AI tidak valid. Silakan coba lagi atau periksa konfigurasi model.',
    invalid_json:
        'Atlas menghasilkan JSON work plan yang tidak valid. Silakan buat ulang work plan.',
    provider_error:
        'Atlas mengalami gangguan saat memproses permintaan. Silakan coba lagi.',
};

export function getAtlasChatErrorTypeMessage(
    errorType: string | null | undefined,
): string {
    return errorType === undefined || errorType === null
        ? 'Terjadi kesalahan saat menghubungi Atlas. Silakan coba lagi.'
        : (errorMessages[errorType] ??
              'Permintaan ke Atlas tidak berhasil. Silakan coba lagi.');
}

function getXsrfToken(): string | undefined {
    if (typeof document === 'undefined') {
        return undefined;
    }

    const cookie = document.cookie
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith('XSRF-TOKEN='));

    return cookie === undefined
        ? undefined
        : decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
}

export async function atlasChatRequest<T>(
    url: string,
    method = 'GET',
    body?: Record<string, unknown> | Blob,
): Promise<ApiEnvelope<T>> {
    const csrfToken = getXsrfToken();
    const isBinaryBody = body instanceof Blob;
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': isBinaryBody
                ? body.type || 'application/octet-stream'
                : 'application/json',
            ...(csrfToken === undefined ? {} : { 'X-XSRF-TOKEN': csrfToken }),
        },
        body:
            body === undefined
                ? undefined
                : isBinaryBody
                  ? body
                  : JSON.stringify(body),
    });
    let payload:
        | (ApiEnvelope<T> & {
              message?: unknown;
              error_type?: unknown;
          })
        | null = null;

    try {
        payload = (await response.json()) as ApiEnvelope<T> & {
            message?: unknown;
            error_type?: unknown;
        };
    } catch {
        if (!response.ok) {
            throw new AtlasChatRequestError(
                'Server AI memberikan respons yang tidak valid. Silakan coba lagi.',
                response.status,
            );
        }

        throw new Error(
            'Respons server tidak dapat dibaca. Silakan coba lagi.',
        );
    }

    if (!response.ok) {
        throw new AtlasChatRequestError(
            typeof payload?.message === 'string'
                ? payload.message
                : typeof payload?.error_type === 'string'
                  ? (errorMessages[payload.error_type] ??
                    'Permintaan ke Atlas tidak berhasil. Silakan coba lagi.')
                  : 'Permintaan ke Atlas tidak berhasil. Silakan coba lagi.',
            response.status,
        );
    }

    if (
        payload === null ||
        typeof payload !== 'object' ||
        !('data' in payload)
    ) {
        throw new Error('Respons server tidak memiliki data yang diharapkan.');
    }

    return payload;
}

export function getAtlasChatErrorMessage(error: unknown): string {
    if (error instanceof TypeError) {
        return 'Tidak dapat terhubung ke server AI. Periksa koneksi aplikasi, lalu coba lagi.';
    }

    if (error instanceof Error) {
        return error.message;
    }

    return 'Terjadi kesalahan saat menghubungi Atlas. Silakan coba lagi.';
}
