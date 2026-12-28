<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class GenerateWorkPlanReportJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 540;

    public int $tries = 2;

    /** @var list<int> */
    public array $backoff = [30, 60];

    public function __construct(public readonly int $workPlanId) {}

    public function handle(AiProviderInterface $aiProvider, AgentRegistry $agentRegistry): void
    {
        if (! $this->claimForProcessing()) {
            return;
        }

        $workPlan = WorkPlan::query()->with(['conversation', 'tasks'])->find($this->workPlanId);

        if ($workPlan === null) {
            return;
        }

        $taskResults = $workPlan->tasks->map(static fn (WorkPlanTask $task): array => [
            'task' => $task->task_key,
            'title' => $task->title,
            'assigned_agent' => $task->assigned_agent,
            'summary' => $task->output_summary,
            'evidence' => $task->result_payload['evidence'] ?? [],
            'assumptions' => $task->result_payload['assumptions'] ?? [],
            'artifact' => $task->artifact_payload,
        ])->all();

        $prompt = implode("\n", [
            'Buat laporan akhir work plan untuk Director dalam Bahasa Indonesia.',
            'Rangkum hasil tiap task, bukti yang tersedia, asumsi terbuka, dan artifact payload yang dihasilkan.',
            'Jangan mengklaim file ditulis atau perubahan kode dieksekusi. Sebutkan keterbatasan secara jelas.',
            'Tujuan: '.$workPlan->plan['objective'],
            'Hasil task (JSON): '.json_encode(
                $taskResults,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
            ),
        ]);

        $agent = $agentRegistry->get('atlas');

        try {
            $response = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions('atlas'),
            );

            if (trim($response['content']) === '') {
                throw new AiProviderException(
                    'Atlas returned an empty work-plan report.',
                    AiProviderException::INVALID_RESPONSE,
                    model: $response['model'],
                );
            }
        } catch (AiProviderException $exception) {
            $this->markFailed($exception->errorType, $exception->publicMessage());

            Log::warning('Atlas failed to prepare the final work-plan report.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $exception->model ?? $agent['model'],
                'error_type' => $exception->errorType,
                'conversation_id' => $workPlan->conversation_id,
                'work_plan_id' => $workPlan->getKey(),
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(
                AiProviderException::PROVIDER_ERROR,
                'Atlas gagal menyusun laporan akhir. Silakan periksa log aplikasi.',
            );

            Log::error('Atlas report job encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'model' => $agent['model'],
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'conversation_id' => $workPlan->conversation_id,
                'work_plan_id' => $workPlan->getKey(),
            ]);

            return;
        }

        DB::transaction(function () use ($response): void {
            $workPlan = WorkPlan::query()->lockForUpdate()->find($this->workPlanId);

            if ($workPlan === null || $workPlan->status !== 'reporting') {
                return;
            }

            $workPlan->update([
                'report' => $response['content'],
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
            'Laporan work plan melewati batas waktu atau percobaan ulang telah habis.',
        );

        $workPlan = WorkPlan::query()->find($this->workPlanId);

        Log::error('Atlas report queue job exhausted its attempts.', [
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
        $retryAfter = max(1, (int) config('queue.connections.database.retry_after', 600));

        return DB::transaction(function () use ($retryAfter): bool {
            $workPlan = WorkPlan::query()->lockForUpdate()->find($this->workPlanId);

            if (
                $workPlan === null
                || $workPlan->report !== null
                || ! in_array($workPlan->status, ['summarizing', 'reporting'], true)
            ) {
                return false;
            }

            $processingAt = $workPlan->getRawOriginal('processing_at');

            if (
                $workPlan->status === 'reporting'
                && is_string($processingAt)
                && CarbonImmutable::parse($processingAt)->greaterThan(now()->subSeconds($retryAfter))
            ) {
                return false;
            }

            $workPlan->update([
                'status' => 'reporting',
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
            ->whereIn('status', ['summarizing', 'reporting'])
            ->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);
    }
}
