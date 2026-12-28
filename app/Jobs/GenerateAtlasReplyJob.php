<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Message;
use App\Services\Ai\AgentRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class GenerateAtlasReplyJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 540;

    public int $tries = 2;

    public int $backoff = 30;

    public function __construct(public readonly int $messageId) {}

    public function handle(AiProviderInterface $aiProvider, AgentRegistry $agentRegistry): void
    {
        if (! $this->claimForProcessing()) {
            return;
        }

        $message = Message::query()->with('conversation')->find($this->messageId);

        if ($message === null) {
            return;
        }

        try {
            $reply = $aiProvider->generate(
                $message->content,
                $agentRegistry->generateOptions('atlas'),
            );
        } catch (AiProviderException $exception) {
            $this->markFailed($exception->errorType, $exception->publicMessage());

            Log::warning('Atlas chat job failed to generate a reply.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? config('ai.ollama.models.atlas'),
                'error_type' => $exception->errorType,
                'conversation_id' => $message->conversation_id,
                'message_id' => $message->getKey(),
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(
                AiProviderException::PROVIDER_ERROR,
                'Atlas gagal memproses pesan. Silakan periksa log aplikasi.',
            );

            Log::error('Atlas chat job encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => config('ai.ollama.models.atlas'),
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'conversation_id' => $message->conversation_id,
                'message_id' => $message->getKey(),
            ]);

            return;
        }

        DB::transaction(function () use ($reply): void {
            $message = Message::query()
                ->lockForUpdate()
                ->find($this->messageId);

            if ($message === null || $message->status !== 'processing') {
                return;
            }

            if (! $message->reply()->exists()) {
                $message->conversation->messages()->create([
                    'sender_type' => 'agent',
                    'agent_role' => 'atlas',
                    'role' => 'assistant',
                    'content' => $reply['content'],
                    'metadata' => ['model' => $reply['model']],
                    'status' => 'completed',
                    'in_reply_to_message_id' => $message->getKey(),
                ]);
            }

            $message->update([
                'status' => 'completed',
                'error_type' => null,
                'error_message' => null,
                'processing_at' => null,
            ]);
        });
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed(
            AiProviderException::TIMEOUT,
            'Balasan Atlas melewati batas waktu atau percobaan ulang telah habis.',
        );

        $message = Message::query()->find($this->messageId);

        Log::error('Atlas chat queue job exhausted its attempts.', [
            'provider' => config('ai.default', 'ollama'),
            'model' => config('ai.ollama.models.atlas'),
            'error_type' => AiProviderException::TIMEOUT,
            'exception_class' => $exception === null ? null : $exception::class,
            'conversation_id' => $message?->conversation_id,
            'message_id' => $this->messageId,
        ]);
    }

    private function claimForProcessing(): bool
    {
        $retryAfter = max(
            1,
            (int) config('queue.connections.database.retry_after', 600),
        );

        return DB::transaction(function () use ($retryAfter): bool {
            $message = Message::query()
                ->lockForUpdate()
                ->find($this->messageId);

            if ($message === null || in_array($message->status, ['completed', 'failed'], true)) {
                return false;
            }

            $processingAt = $message->getRawOriginal('processing_at');

            if (
                $message->status === 'processing'
                && is_string($processingAt)
                && CarbonImmutable::parse($processingAt)->greaterThan(now()->subSeconds($retryAfter))
            ) {
                return false;
            }

            $message->update([
                'status' => 'processing',
                'processing_at' => now(),
                'error_type' => null,
                'error_message' => null,
            ]);

            return true;
        });
    }

    private function markFailed(string $errorType, string $errorMessage): void
    {
        Message::query()
            ->whereKey($this->messageId)
            ->whereIn('status', ['pending', 'processing'])
            ->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);
    }
}
