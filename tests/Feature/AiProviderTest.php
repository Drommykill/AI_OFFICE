<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Services\Ai\FakeAiProvider;
use App\Services\Ai\OllamaProvider;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

it('generates content with Ollama and returns the normalized response', function () {
    config([
        'ai.ollama.base_url' => 'http://ollama.test',
        'ai.ollama.models.atlas' => 'qwen3:4b',
    ]);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'model' => 'qwen3:4b',
            'response' => 'Hello from Ollama',
            'done' => true,
        ]),
    ]);

    $result = (new OllamaProvider)->generate('Say hello');

    expect($result)->toBe([
        'content' => 'Hello from Ollama',
        'model' => 'qwen3:4b',
        'raw' => [
            'model' => 'qwen3:4b',
            'response' => 'Hello from Ollama',
            'done' => true,
        ],
    ]);

    Http::assertSent(fn (Request $request): bool => $request->url() === 'http://ollama.test/api/generate'
        && $request['model'] === 'qwen3:4b'
        && $request['prompt'] === 'Say hello'
        && $request['stream'] === false);
});

it('forwards the format and system options to Ollama', function () {
    config(['ai.ollama.base_url' => 'http://ollama.test']);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'model' => 'qwen3:4b',
            'response' => '{"ok":true}',
        ]),
    ]);

    (new OllamaProvider)->generate('Return JSON', [
        'model' => 'qwen3:8b',
        'format' => 'json',
        'system' => 'Respond only with JSON.',
        'think' => false,
        'options' => ['num_predict' => 2048],
    ]);

    Http::assertSent(fn (Request $request): bool => $request['format'] === 'json'
        && $request['system'] === 'Respond only with JSON.'
        && $request['think'] === false
        && $request['options']['num_predict'] === 2048
        && $request['model'] === 'qwen3:8b');
});

it('forwards a JSON schema output format to Ollama', function () {
    config(['ai.ollama.base_url' => 'http://ollama.test']);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'model' => 'qwen3:4b',
            'response' => '{"ok":true}',
        ]),
    ]);

    (new OllamaProvider)->generate('Return JSON', [
        'format' => [
            'type' => 'object',
            'properties' => ['ok' => ['type' => 'boolean']],
            'required' => ['ok'],
        ],
    ]);

    Http::assertSent(fn (Request $request): bool => $request['format']['type'] === 'object'
        && $request['format']['required'] === ['ok']);
});

it('fails explicitly without attempting localhost when the Ollama URL is not configured', function () {
    config(['ai.ollama.base_url' => null]);
    Http::fake();

    $exception = null;

    try {
        (new OllamaProvider)->generate('Say hello');
    } catch (AiProviderException $caughtException) {
        $exception = $caughtException;
    }

    expect($exception)->toBeInstanceOf(AiProviderException::class)
        ->and($exception->errorType)->toBe(AiProviderException::CONFIGURATION_ERROR)
        ->and($exception->publicMessage())->toBe('Layanan AI belum dikonfigurasi oleh administrator.')
        ->and($exception->responseStatus())->toBe(503);

    Http::assertNothingSent();
});

it('removes private reasoning blocks from Ollama responses', function () {
    config(['ai.ollama.base_url' => 'http://ollama.test']);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'model' => 'qwen3:4b',
            'response' => "<think>Private reasoning should not be shown.</think>\nJawaban untuk Director.",
        ]),
    ]);

    $result = (new OllamaProvider)->generate('Say hello');

    expect($result['content'])->toBe('Jawaban untuk Director.');
});

it('removes reasoning before an unmatched closing think marker', function () {
    config(['ai.ollama.base_url' => 'http://ollama.test']);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'model' => 'qwen3:4b',
            'response' => 'Reasoning without an opening marker.</think> Jawaban akhir.',
        ]),
    ]);

    $result = (new OllamaProvider)->generate('Say hello');

    expect($result['content'])->toBe('Jawaban akhir.');
});

it('rejects an incomplete thinking block rather than exposing its contents', function () {
    config(['ai.ollama.base_url' => 'http://ollama.test']);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'model' => 'qwen3:4b',
            'response' => '<think>Unfinished private reasoning.',
        ]),
    ]);

    expect(fn () => (new OllamaProvider)->generate('Say hello'))
        ->toThrow(AiProviderException::class, 'response field must be a non-empty string.');
});

it('throws an AiProviderException when Ollama returns an HTTP error', function () {
    config([
        'ai.ollama.base_url' => 'http://ollama.test',
        'ai.ollama.retry_times' => 0,
    ]);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response(['error' => 'Unavailable'], 500),
    ]);

    $exception = null;

    try {
        (new OllamaProvider)->generate('Try again');
    } catch (AiProviderException $caughtException) {
        $exception = $caughtException;
    }

    if (! $exception instanceof AiProviderException) {
        throw new RuntimeException('Expected Ollama to report an HTTP error.');
    }

    expect($exception->errorType)->toBe(AiProviderException::HTTP_ERROR)
        ->and($exception->statusCode)->toBe(500)
        ->and($exception->responseStatus())->toBe(503);
});

it('throws an AiProviderException when Ollama cannot be reached', function () {
    config([
        'ai.ollama.base_url' => 'http://ollama.test',
        'ai.ollama.retry_times' => 0,
    ]);

    Http::fake([
        'http://ollama.test/api/generate' => Http::failedConnection('Connection refused'),
    ]);

    $exception = null;

    try {
        (new OllamaProvider)->generate('Try again');
    } catch (AiProviderException $caughtException) {
        $exception = $caughtException;
    }

    if (! $exception instanceof AiProviderException) {
        throw new RuntimeException('Expected Ollama to report a connection failure.');
    }

    expect($exception->errorType)->toBe(AiProviderException::CONNECTION_FAILED)
        ->and($exception->responseStatus())->toBe(503);
});

it('classifies connection timeouts separately', function () {
    config([
        'ai.ollama.base_url' => 'http://ollama.test',
        'ai.ollama.retry_times' => 0,
    ]);

    Http::fake([
        'http://ollama.test/api/generate' => Http::failedConnection('Operation timed out'),
    ]);

    $exception = null;

    try {
        (new OllamaProvider)->generate('Try again');
    } catch (AiProviderException $caughtException) {
        $exception = $caughtException;
    }

    if (! $exception instanceof AiProviderException) {
        throw new RuntimeException('Expected Ollama to report a timeout.');
    }

    expect($exception->errorType)->toBe(AiProviderException::TIMEOUT);
});

it('classifies an unavailable model and does not retry the request', function () {
    config([
        'ai.ollama.base_url' => 'http://ollama.test',
        'ai.ollama.retry_times' => 2,
        'ai.ollama.retry_sleep_ms' => 0,
    ]);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response([
            'error' => "model 'qwen3:4b' not found, try pulling it first",
        ], 404),
    ]);

    $exception = null;

    try {
        (new OllamaProvider)->generate('Try again');
    } catch (AiProviderException $caughtException) {
        $exception = $caughtException;
    }

    if (! $exception instanceof AiProviderException) {
        throw new RuntimeException('Expected Ollama to report an unavailable model.');
    }

    expect($exception->errorType)->toBe(AiProviderException::MODEL_NOT_FOUND)
        ->and($exception->responseStatus())->toBe(503)
        ->and($exception->model)->toBe('qwen3:4b');

    Http::assertSentCount(1);
});

it('retries a temporary Ollama 503 before returning success', function () {
    config([
        'ai.ollama.base_url' => 'http://ollama.test',
        'ai.ollama.retry_times' => 1,
        'ai.ollama.retry_sleep_ms' => 0,
    ]);

    $requestCount = 0;
    Http::fake(function () use (&$requestCount) {
        $requestCount++;

        return $requestCount === 1
            ? Http::response(['error' => 'temporarily unavailable'], 503)
            : Http::response([
                'model' => 'qwen3:4b',
                'response' => 'Recovered response',
            ]);
    });

    $result = (new OllamaProvider)->generate('Retry safely');

    expect($result['content'])->toBe('Recovered response')
        ->and($requestCount)->toBe(2);

    Http::assertSentCount(2);
});

it('throws an AiProviderException when Ollama omits the response field', function () {
    config(['ai.ollama.base_url' => 'http://ollama.test']);

    Http::fake([
        'http://ollama.test/api/generate' => Http::response(['model' => 'qwen3:4b']),
    ]);

    $exception = null;

    try {
        (new OllamaProvider)->generate('Return something');
    } catch (AiProviderException $caughtException) {
        $exception = $caughtException;
    }

    if (! $exception instanceof AiProviderException) {
        throw new RuntimeException('Expected Ollama to report an invalid response.');
    }

    expect($exception->errorType)->toBe(AiProviderException::INVALID_RESPONSE)
        ->and($exception->getMessage())->toContain('response field must be a non-empty string')
        ->and($exception->responseStatus())->toBe(502);
});

it('returns a deterministic fake response without making an HTTP request', function () {
    Http::fake();

    $result = (new FakeAiProvider)->generate('Test prompt');

    expect($result)->toBe([
        'content' => 'Fake response: Test prompt',
        'model' => 'fake',
        'raw' => [
            'response' => 'Fake response: Test prompt',
        ],
    ]);

    Http::assertNothingSent();
});

it('resolves the provider configured in ai.default', function () {
    config(['ai.default' => 'ollama']);

    expect(app(AiProviderInterface::class))->toBeInstanceOf(OllamaProvider::class);

    config(['ai.default' => 'fake']);

    expect(app(AiProviderInterface::class))->toBeInstanceOf(FakeAiProvider::class);
});
