<?php

namespace App\Exceptions;

use RuntimeException;
use Throwable;

class AiProviderException extends RuntimeException
{
    public const string CONNECTION_FAILED = 'connection_failed';

    public const string CONFIGURATION_ERROR = 'configuration_error';

    public const string HTTP_ERROR = 'http_error';

    public const string INVALID_JSON = 'invalid_json';

    public const string INVALID_RESPONSE = 'invalid_response';

    public const string MODEL_NOT_FOUND = 'model_not_found';

    public const string PROVIDER_ERROR = 'provider_error';

    public const string TIMEOUT = 'timeout';

    public function __construct(
        string $message,
        public readonly string $errorType = self::PROVIDER_ERROR,
        public readonly ?int $statusCode = null,
        public readonly ?string $model = null,
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    public function publicMessage(): string
    {
        return match ($this->errorType) {
            self::CONFIGURATION_ERROR => 'Layanan AI belum dikonfigurasi oleh administrator.',
            self::CONNECTION_FAILED => 'Tidak dapat terhubung ke Ollama. Pastikan Ollama berjalan, lalu coba lagi.',
            self::MODEL_NOT_FOUND => 'Model AI belum tersedia di Ollama. Pastikan model yang dikonfigurasi sudah diunduh.',
            self::TIMEOUT => 'Permintaan ke Ollama melewati batas waktu. Coba lagi atau gunakan model yang lebih ringan.',
            self::HTTP_ERROR => 'Layanan AI sedang bermasalah'.($this->statusCode === null ? '.' : " (HTTP {$this->statusCode}).").' Silakan coba lagi.',
            self::INVALID_JSON => 'Atlas menghasilkan JSON work plan yang tidak valid. Silakan buat ulang work plan.',
            self::INVALID_RESPONSE => 'Ollama mengirim respons yang tidak dapat dipahami. Silakan coba lagi.',
            default => 'Atlas tidak dapat menghubungi penyedia AI saat ini. Silakan coba lagi.',
        };
    }

    public function responseStatus(): int
    {
        return match ($this->errorType) {
            self::CONFIGURATION_ERROR => 503,
            self::CONNECTION_FAILED, self::MODEL_NOT_FOUND, self::TIMEOUT => 503,
            self::HTTP_ERROR => $this->statusCode !== null && ($this->statusCode >= 500 || $this->statusCode === 429)
                ? 503
                : 502,
            default => 502,
        };
    }
}
