<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Message;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\AgentResponseSanitizer;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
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

        $message = $this->workspaceMessages()
            ->with('conversation')
            ->find($this->messageId);

        if ($message === null) {
            return;
        }

        $conversation = $message->conversation;

        if ($conversation === null) {
            return;
        }

        $agentRole = $conversation->agent_role;
        $agent = $agentRegistry->get($agentRole);
        $history = $conversation->messages()
            ->where('id', '<', $message->getKey())
            ->where('status', 'completed')
            ->orderByDesc('id')
            ->limit(5)
            ->get(['sender_type', 'agent_role', 'content'])
            ->reverse();
        $historyLines = $history->map(
            static function (Message $previousMessage) use ($agentRegistry, $agentRole): string {
                $speaker = $previousMessage->sender_type === 'director'
                    ? 'Director'
                    : $agentRegistry->get($previousMessage->agent_role ?? $agentRole)['name'];
                $content = $previousMessage->sender_type === 'agent'
                    ? AgentResponseSanitizer::sanitize($previousMessage->content)
                    : $previousMessage->content;

                return $speaker.': '.Str::limit(Str::squish($content), 600, '…');
            },
        );
        $prompt = $historyLines->isEmpty()
            ? $message->content
            : "Konteks percakapan sebelumnya:\n"
                .$historyLines->implode("\n")
                ."\n\nBalas pesan terbaru dari Director:\n"
                .$message->content;

        try {
            $systemPrompt = $agent['system_prompt']
                ."\nUntuk chat biasa, jawab langsung dan ringkas dalam Bahasa Indonesia. "
                .'Dahulukan jawaban inti; jangan mengulang pertanyaan atau menampilkan penalaran internal.';
            $reply = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions(
                    $agentRole,
                    systemPrompt: $systemPrompt,
                    overrides: [
                        'options' => ['num_predict' => 384],
                        'timeout' => 60,
                        'retry_times' => 0,
                    ],
                ),
            );
        } catch (AiProviderException $exception) {
            $this->markFailed($exception->errorType, $exception->publicMessage());

            Log::warning('AI agent chat job failed to generate a reply.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $agentRole,
                'model' => $exception->model ?? $agent['model'],
                'error_type' => $exception->errorType,
                'conversation_id' => $message->conversation_id,
                'message_id' => $message->getKey(),
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(
                AiProviderException::PROVIDER_ERROR,
                'Agen AI gagal memproses pesan. Silakan periksa log aplikasi.',
            );

            Log::error('AI agent chat job encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $agentRole,
                'model' => $agent['model'],
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'conversation_id' => $message->conversation_id,
                'message_id' => $message->getKey(),
            ]);

            return;
        }

        DB::transaction(function () use ($reply, $agentRole): void {
            $message = $this->workspaceMessages()
                ->lockForUpdate()
                ->find($this->messageId);

            if ($message === null || $message->status !== 'processing') {
                return;
            }

            if (! $message->reply()->exists()) {
                $message->conversation->messages()->create([
                    'sender_type' => 'agent',
                    'agent_role' => $agentRole,
                    'role' => 'assistant',
                    'content' => $reply['content'],
                    'metadata' => ['model' => $reply['model']],
                    'status' => 'completed',
                    'in_reply_to_message_id' => $message->getKey(),
                ]);
            }

            $generationSeconds = $message->processing_at === null
                ? null
                : max(0, now()->getTimestamp() - $message->processing_at->getTimestamp());
            $metadata = $message->metadata ?? [];

            if ($generationSeconds !== null) {
                $metadata['generation_seconds'] = $generationSeconds;
            }

            $message->update([
                'status' => 'completed',
                'error_type' => null,
                'error_message' => null,
                'processing_at' => null,
                'metadata' => $metadata,
            ]);
        });
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed(
            AiProviderException::TIMEOUT,
            'Balasan agen AI melewati batas waktu atau percobaan ulang telah habis.',
        );

        $message = $this->workspaceMessages()
            ->with('conversation')
            ->find($this->messageId);
        $agentRole = $message?->conversation->agent_role ?? 'atlas';

        Log::error('AI agent chat queue job exhausted its attempts.', [
            'provider' => config('ai.default', 'ollama'),
            'agent' => $agentRole,
            'model' => config("agents.{$agentRole}.model"),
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
            $message = $this->workspaceMessages()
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
        $this->workspaceMessages()
            ->whereKey($this->messageId)
            ->whereIn('status', ['pending', 'processing'])
            ->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);
    }

    /**
     * @return Builder<Message>
     */
    private function workspaceMessages(): Builder
    {
        return Message::query()->whereHas('conversation.workspace');
    }
}
