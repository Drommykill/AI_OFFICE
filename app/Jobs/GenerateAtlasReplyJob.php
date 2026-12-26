<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Message;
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

    public function __construct(public readonly int $messageId) {}

    public function handle(AiProviderInterface $aiProvider): void
    {
        if (! $this->claimForProcessing()) {
            return;
        }

        $message = Message::query()->with('conversation')->find($this->messageId);

        if ($message === null) {
            return;
        }

        try {
            $reply = $aiProvider->generate($message->content, [
                'system' => 'Kamu adalah Atlas, Manager AI Virtual Office. Jawab selalu dalam Bahasa Indonesia yang jelas, ringkas, profesional, dan membantu. Bantu Director mengoordinasikan pekerjaan tim virtual. Jika perlu, ajukan pertanyaan klarifikasi dan jangan mengarang informasi yang tidak tersedia.',
            ]);
        } catch (AiProviderException $exception) {
            $this->markFailed($exception->errorType);

            Log::warning('Atlas chat job failed to generate a reply.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? config('ai.ollama.models.atlas'),
                'error_type' => $exception->errorType,
                'conversation_id' => $message->conversation_id,
                'message_id' => $message->getKey(),
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(AiProviderException::PROVIDER_ERROR);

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
                'processing_at' => null,
            ]);
        });
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed(AiProviderException::TIMEOUT);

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
            ]);

            return true;
        });
    }

    private function markFailed(string $errorType): void
    {
        Message::query()
            ->whereKey($this->messageId)
            ->whereIn('status', ['pending', 'processing'])
            ->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'processing_at' => null,
            ]);
    }
}
