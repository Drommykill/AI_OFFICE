<?php

namespace App\Services\Ai;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class OllamaProvider implements AiProviderInterface
{
    public function generate(string $prompt, array $options = []): array
    {
        $model = $options['model'] ?? config('ai.ollama.models.atlas');

        if (! \is_string($model) || trim($model) === '') {
            throw new AiProviderException('The Ollama model must be a non-empty string.');
        }

        $payload = [
            'model' => $model,
            'prompt' => $prompt,
            'stream' => false,
        ];

        foreach (['format', 'system', 'think'] as $option) {
            if (\array_key_exists($option, $options)) {
                $payload[$option] = $options[$option];
            }
        }

        if (\array_key_exists('options', $options)) {
            if (! \is_array($options['options'])) {
                throw new AiProviderException('The Ollama generation options must be an array.');
            }

            $payload['options'] = $options['options'];
        }

        $baseUrl = rtrim(trim((string) config('ai.ollama.base_url')), '/');

        if ($baseUrl === '') {
            throw new AiProviderException(
                'The Ollama base URL is not configured.',
                errorType: AiProviderException::CONFIGURATION_ERROR,
                model: $model,
            );
        }

        $timeout = max(1, (int) ($options['timeout'] ?? config('ai.ollama.timeout', 120)));
        $retryTimes = min(3, max(0, (int) ($options['retry_times'] ?? config('ai.ollama.retry_times', 1))));
        $retrySleepMs = min(5000, max(0, (int) config('ai.ollama.retry_sleep_ms', 250)));

        for ($attempt = 0; ; $attempt++) {
            try {
                $response = Http::timeout($timeout)->post($baseUrl.'/api/generate', $payload);
            } catch (ConnectionException $exception) {
                $errorType = $this->isTimeout($exception)
                    ? AiProviderException::TIMEOUT
                    : AiProviderException::CONNECTION_FAILED;

                if ($attempt < $retryTimes) {
                    $this->sleepBeforeRetry($retrySleepMs);

                    continue;
                }

                throw new AiProviderException(
                    $errorType === AiProviderException::TIMEOUT
                        ? 'Ollama request timed out.'
                        : 'Ollama connection failed.',
                    errorType: $errorType,
                    model: $model,
                    previous: $exception,
                );
            }

            if ($response->serverError() && $attempt < $retryTimes) {
                $this->sleepBeforeRetry($retrySleepMs);

                continue;
            }

            if ($response->failed()) {
                $statusCode = $response->status();
                $body = $response->json();
                $errorMessage = is_array($body) && is_string($body['error'] ?? null)
                    ? strtolower($body['error'])
                    : '';
                $isModelNotFound = $statusCode === 404
                    || (str_contains($errorMessage, 'model') && str_contains($errorMessage, 'not found'));
                $errorType = match (true) {
                    $isModelNotFound => AiProviderException::MODEL_NOT_FOUND,
                    in_array($statusCode, [408, 504], true) => AiProviderException::TIMEOUT,
                    default => AiProviderException::HTTP_ERROR,
                };

                throw new AiProviderException(
                    \sprintf('Ollama returned HTTP %d for the generate request.', $statusCode),
                    errorType: $errorType,
                    statusCode: $statusCode,
                    model: $model,
                );
            }

            $raw = $response->json();

            $content = is_array($raw) && is_string($raw['response'] ?? null)
                ? AgentResponseSanitizer::sanitize($raw['response'])
                : '';

            if (! \is_array($raw) || $content === '') {
                throw new AiProviderException(
                    'Ollama returned an invalid response: the response field must be a non-empty string.',
                    errorType: AiProviderException::INVALID_RESPONSE,
                    model: $model,
                );
            }

            return [
                'content' => $content,
                'model' => \is_string($raw['model'] ?? null) && trim($raw['model']) !== ''
                    ? $raw['model']
                    : $model,
                'raw' => $raw,
            ];
        }
    }

    private function isTimeout(ConnectionException $exception): bool
    {
        $message = strtolower($exception->getMessage());

        return str_contains($message, 'timeout')
            || str_contains($message, 'timed out')
            || str_contains($message, 'curl error 28');
    }

    private function sleepBeforeRetry(int $retrySleepMs): void
    {
        if ($retrySleepMs > 0) {
            usleep($retrySleepMs * 1000);
        }
    }
}
