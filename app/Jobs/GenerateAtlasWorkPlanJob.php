<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Message;
use App\Models\WorkPlan;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\WorkPlanSchemaValidator;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use JsonException;
use Throwable;

class GenerateAtlasWorkPlanJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 540;

    public int $tries = 2;

    public int $backoff = 30;

    public function __construct(public readonly int $workPlanId) {}

    public function handle(
        AiProviderInterface $aiProvider,
        WorkPlanSchemaValidator $schemaValidator,
        AgentRegistry $agentRegistry,
    ): void {
        if (! $this->claimForProcessing()) {
            return;
        }

        $workPlan = WorkPlan::query()->with('conversation')->find($this->workPlanId);

        if ($workPlan === null) {
            return;
        }

        $conversationContext = $workPlan->conversation->messages()
            ->orderBy('id')
            ->get(['sender_type', 'content'])
            ->map(static fn (Message $message): string => "{$message->sender_type}: {$message->content}")
            ->implode("\n");

        $prompt = implode("\n", [
            'Buat work plan yang jelas dan dapat ditinjau berdasarkan konteks percakapan berikut.',
            'Objek JSON wajib memiliki key: objective, requirements, tasks, expected_outputs, acceptance_criteria.',
            'Setiap item tasks wajib memiliki id, title, assigned_role, depends_on.',
            'assigned_role harus salah satu dari: atlas, nova, cipher, pixel, ledger, sentinel, grace.',
            'depends_on harus berisi id task yang menjadi prasyarat, atau array kosong.',
            'Jangan menambahkan key lain dan jangan membuat dependensi yang tidak valid.',
            'Konteks percakapan:',
            $conversationContext === '' ? '(Belum ada pesan.)' : $conversationContext,
        ]);

        try {
            $agent = $agentRegistry->get('atlas');
            $response = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions(
                    'atlas',
                    $agent['work_plan_system_prompt'] ?? $agent['system_prompt'],
                    ['format' => 'json'],
                ),
            );
        } catch (AiProviderException $exception) {
            $this->markFailed($exception->errorType, $exception->publicMessage());

            Log::warning('Atlas work-plan job failed at the provider.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? config('ai.ollama.models.atlas'),
                'error_type' => $exception->errorType,
                'conversation_id' => $workPlan->conversation_id,
                'work_plan_id' => $workPlan->getKey(),
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(
                AiProviderException::PROVIDER_ERROR,
                'Atlas gagal menyusun work plan. Silakan periksa log aplikasi.',
            );

            Log::error('Atlas work-plan job encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => config('ai.ollama.models.atlas'),
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'conversation_id' => $workPlan->conversation_id,
                'work_plan_id' => $workPlan->getKey(),
            ]);

            return;
        }

        try {
            $decodedPlan = json_decode(
                $response['content'],
                true,
                512,
                JSON_THROW_ON_ERROR,
            );
        } catch (JsonException) {
            $this->markFailed(
                AiProviderException::INVALID_JSON,
                'Atlas menghasilkan JSON work plan yang tidak valid. Silakan buat ulang work plan.',
            );

            Log::warning('Atlas work-plan job received invalid JSON.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $response['model'],
                'error_type' => AiProviderException::INVALID_JSON,
                'conversation_id' => $workPlan->conversation_id,
                'work_plan_id' => $workPlan->getKey(),
            ]);

            return;
        }

        try {
            $validatedPlan = $schemaValidator->validate($decodedPlan);
        } catch (ValidationException) {
            $this->markFailed(
                AiProviderException::INVALID_RESPONSE,
                'Struktur work plan dari Atlas tidak valid. Silakan buat ulang work plan.',
            );

            Log::warning('Atlas work-plan job received an invalid plan structure.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $response['model'],
                'error_type' => AiProviderException::INVALID_RESPONSE,
                'conversation_id' => $workPlan->conversation_id,
                'work_plan_id' => $workPlan->getKey(),
            ]);

            return;
        }

        DB::transaction(function () use ($validatedPlan): void {
            $workPlan = WorkPlan::query()
                ->lockForUpdate()
                ->find($this->workPlanId);

            if ($workPlan === null || $workPlan->status !== 'processing') {
                return;
            }

            $workPlan->update([
                'plan' => $validatedPlan,
                'status' => 'draft',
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
            'Pembuatan work plan melewati batas waktu atau percobaan ulang telah habis.',
        );

        $workPlan = WorkPlan::query()->find($this->workPlanId);

        Log::error('Atlas work-plan queue job exhausted its attempts.', [
            'provider' => config('ai.default', 'ollama'),
            'model' => config('ai.ollama.models.atlas'),
            'error_type' => AiProviderException::TIMEOUT,
            'exception_class' => $exception === null ? null : $exception::class,
            'conversation_id' => $workPlan?->conversation_id,
            'work_plan_id' => $this->workPlanId,
        ]);
    }

    private function claimForProcessing(): bool
    {
        $retryAfter = max(
            1,
            (int) config('queue.connections.database.retry_after', 600),
        );

        return DB::transaction(function () use ($retryAfter): bool {
            $workPlan = WorkPlan::query()
                ->lockForUpdate()
                ->find($this->workPlanId);

            if ($workPlan === null || ! in_array($workPlan->status, ['pending', 'processing'], true)) {
                return false;
            }

            $processingAt = $workPlan->getRawOriginal('processing_at');

            if (
                $workPlan->status === 'processing'
                && is_string($processingAt)
                && CarbonImmutable::parse($processingAt)->greaterThan(now()->subSeconds($retryAfter))
            ) {
                return false;
            }

            $workPlan->update([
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
        WorkPlan::query()
            ->whereKey($this->workPlanId)
            ->whereIn('status', ['pending', 'processing'])
            ->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);
    }
}
