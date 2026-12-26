import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    atlasChatRequest,
    getAtlasChatErrorMessage,
} from '../../resources/js/lib/atlas-chat-api';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('pesan error Atlas Chat', () => {
    it('menampilkan penjelasan spesifik saat model Ollama belum tersedia', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                new Response(
                    JSON.stringify({
                        message:
                            'Model AI belum tersedia di Ollama. Pastikan model yang dikonfigurasi sudah diunduh.',
                        error_type: 'model_not_found',
                    }),
                    { status: 503 },
                ),
            ),
        );

        await expect(atlasChatRequest('/atlas/conversations')).rejects.toThrow(
            'Model AI belum tersedia di Ollama.',
        );
    });

    it('sends the decoded Laravel CSRF cookie on same-origin requests', async () => {
        vi.stubGlobal('document', {
            cookie: 'XSRF-TOKEN=csrf%2Btoken',
        });
        const fetchMock = vi
            .fn()
            .mockResolvedValue(
                new Response(JSON.stringify({ data: [] }), { status: 200 }),
            );
        vi.stubGlobal('fetch', fetchMock);

        await atlasChatRequest('/atlas/conversations', 'POST', {});

        const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
        const headers = new Headers(request.headers);

        expect(headers.get('X-XSRF-TOKEN')).toBe('csrf+token');
        expect(request.credentials).toBe('same-origin');
    });

    it('memberi panduan saat koneksi browser ke server gagal', () => {
        expect(getAtlasChatErrorMessage(new TypeError('Failed to fetch'))).toBe(
            'Tidak dapat terhubung ke server AI. Periksa koneksi aplikasi, lalu coba lagi.',
        );
    });
});
