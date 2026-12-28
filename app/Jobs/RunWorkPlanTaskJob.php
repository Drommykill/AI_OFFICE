<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\AgentTaskOutputValidator;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use JsonException;
use Throwable;

class RunWorkPlanTaskJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 540;

    public int $tries = 2;

    /** @var list<int> */
    public array $backoff = [30, 60];

    public function __construct(public readonly int $taskId) {}

    public function handle(
        AiProviderInterface $aiProvider,
        AgentRegistry $agentRegistry,
        AgentTaskOutputValidator $outputValidator,
    ): void {
        if (! $this->claimForProcessing()) {
            return;
        }

        $task = WorkPlanTask::query()->with('workPlan.conversation')->find($this->taskId);

        if ($task === null) {
            return;
        }

        $dependencies = $task->workPlan->tasks()
            ->whereIn('task_key', $task->depends_on)
            ->get(['task_key', 'title', 'assigned_agent', 'output_summary', 'result_payload']);

        $dependencyContext = $dependencies->map(static fn (WorkPlanTask $dependency): array => [
            'id' => $dependency->task_key,
            'title' => $dependency->title,
            'assigned_agent' => $dependency->assigned_agent,
            'summary' => $dependency->output_summary,
            'result' => $dependency->result_payload,
        ])->all();

        $prompt = implode("\n", [
            'Selesaikan satu sub-task work plan sebagai usulan yang dapat ditinjau Director.',
            "Tujuan work plan: {$task->workPlan->plan['objective']}",
            "Task: {$task->title}",
            "Agen penanggung jawab: {$task->assigned_agent}",
            'Kebutuhan: '.implode(' | ', $task->workPlan->plan['requirements']),
            'Hasil prasyarat dalam JSON: '.json_encode(
                $dependencyContext,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
            ),
            'Jangan mengubah file, menjalankan kode, atau mengakses layanan eksternal. Artifact hanya payload JSON, bukan file yang sudah ditulis.',
        ]);

        $agent = $agentRegistry->get($task->assigned_agent);
        $systemPrompt = $agent['system_prompt']."\n\n"
            .'Kontrak keluaran: kembalikan hanya objek JSON valid dengan key summary (string), '
            .'evidence (array string berisi bukti/tool output yang benar-benar tersedia), '
            .'assumptions (array string untuk asumsi terbuka), dan artifact '
            .'(null atau objek dengan name, media_type, content). Jangan menambahkan key lain.';

        try {
            $response = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions(
                    $task->assigned_agent,
                    $systemPrompt,
                    ['format' => 'json'],
                ),
            );
        } catch (AiProviderException $exception) {
            $this->markFailed($exception->errorType, $exception->publicMessage());

            Log::warning('Work-plan task failed at the AI provider.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $task->assigned_agent,
                'model' => $exception->model ?? $agent['model'],
                'error_type' => $exception->errorType,
                'conversation_id' => $task->workPlan->conversation_id,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
            ]);

            return;
        } catch (Throwable $exception) {
            $this->markFailed(
                AiProviderException::PROVIDER_ERROR,
                'Agen gagal memproses task. Silakan periksa log aplikasi.',
            );

            Log::error('Work-plan task encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $task->assigned_agent,
                'model' => $agent['model'],
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'conversation_id' => $task->workPlan->conversation_id,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
            ]);

            return;
        }

        try {
            $decodedOutput = json_decode($response['content'], true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            $this->markFailed(
                AiProviderException::INVALID_JSON,
                'Agen menghasilkan JSON task yang tidak valid.',
            );

            Log::warning('Work-plan task received invalid JSON.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $task->assigned_agent,
                'model' => $response['model'],
                'error_type' => AiProviderException::INVALID_JSON,
                'conversation_id' => $task->workPlan->conversation_id,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
            ]);

            return;
        }

        try {
            $validatedOutput = $outputValidator->validate($decodedOutput);
        } catch (ValidationException) {
            $this->markFailed(
                AiProviderException::INVALID_RESPONSE,
                'Struktur hasil task dari agen tidak valid.',
            );

            Log::warning('Work-plan task received an invalid output structure.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $task->assigned_agent,
                'model' => $response['model'],
                'error_type' => AiProviderException::INVALID_RESPONSE,
                'conversation_id' => $task->workPlan->conversation_id,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
            ]);

            return;
        }

        $this->completeTask($validatedOutput, $response['model']);
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed(
            AiProviderException::TIMEOUT,
            'Task melewati batas waktu atau percobaan ulang telah habis.',
        );

        $task = WorkPlanTask::query()->with('workPlan')->find($this->taskId);

        Log::error('Work-plan task queue job exhausted its attempts.', [
            'provider' => config('ai.default', 'ollama'),
            'agent' => $task?->assigned_agent,
            'model' => $task === null ? null : config("agents.{$task->assigned_agent}.model"),
            'error_type' => AiProviderException::TIMEOUT,
            'exception_class' => $exception === null ? null : $exception::class,
            'conversation_id' => $task?->workPlan->conversation_id,
            'work_plan_id' => $task?->work_plan_id,
            'task_id' => $this->taskId,
        ]);
    }

    private function claimForProcessing(): bool
    {
        $retryAfter = max(1, (int) config('queue.connections.database.retry_after', 600));

        return DB::transaction(function () use ($retryAfter): bool {
            $taskReference = WorkPlanTask::query()->find($this->taskId);

            if ($taskReference === null) {
                return false;
            }

            $workPlan = WorkPlan::query()->lockForUpdate()->find($taskReference->work_plan_id);

            if ($workPlan === null) {
                return false;
            }

            $task = WorkPlanTask::query()->lockForUpdate()->find($this->taskId);

            if (
                $task === null
                || in_array($task->status, ['completed', 'failed', 'blocked'], true)
                || ! in_array($workPlan->status, ['approved', 'processing'], true)
            ) {
                return false;
            }

            $processingAt = $task->getRawOriginal('processing_at');

            if (
                $task->status === 'processing'
                && is_string($processingAt)
                && CarbonImmutable::parse($processingAt)->greaterThan(now()->subSeconds($retryAfter))
            ) {
                return false;
            }

            if ($task->depends_on !== []) {
                $completedDependencies = $workPlan->tasks()
                    ->whereIn('task_key', $task->depends_on)
                    ->where('status', 'completed')
                    ->count();

                if ($completedDependencies !== count($task->depends_on)) {
                    return false;
                }
            }

            $task->update([
                'status' => 'processing',
                'processing_at' => now(),
                'error_type' => null,
                'error_message' => null,
            ]);

            if ($workPlan->status === 'approved') {
                $workPlan->update(['status' => 'processing']);
            }

            return true;
        });
    }

    /**
     * @param  array{
     *     summary: string,
     *     evidence: list<string>,
     *     assumptions: list<string>,
     *     artifact: array{name: string, media_type: string, content: string}|null
     * }  $output
     */
    private function completeTask(array $output, string $model): void
    {
        /** @var array{task_ids: list<int>, report: bool} $nextStep */
        $nextStep = DB::transaction(function () use ($output, $model): array {
            $taskReference = WorkPlanTask::query()->find($this->taskId);

            if ($taskReference === null) {
                return ['task_ids' => [], 'report' => false];
            }

            $workPlan = WorkPlan::query()->lockForUpdate()->find($taskReference->work_plan_id);

            if ($workPlan === null) {
                return ['task_ids' => [], 'report' => false];
            }

            $task = WorkPlanTask::query()->lockForUpdate()->find($this->taskId);

            if ($task === null || $task->status !== 'processing' || $workPlan->status === 'failed') {
                return ['task_ids' => [], 'report' => false];
            }

            $task->update([
                'status' => 'completed',
                'output_summary' => $output['summary'],
                'result_payload' => [
                    'evidence' => $output['evidence'],
                    'assumptions' => $output['assumptions'],
                    'model' => $model,
                ],
                'artifact_payload' => $output['artifact'],
                'error_type' => null,
                'error_message' => null,
                'processing_at' => null,
            ]);

            $tasks = $workPlan->tasks()->lockForUpdate()->get();

            if ($tasks->every(static fn (WorkPlanTask $workPlanTask): bool => $workPlanTask->status === 'completed')) {
                $workPlan->update([
                    'status' => 'summarizing',
                    'processing_at' => now(),
                ]);

                return ['task_ids' => [], 'report' => true];
            }

            $readyTaskIds = $tasks
                ->filter(static function (WorkPlanTask $candidate) use ($tasks): bool {
                    if ($candidate->status !== 'pending' || $candidate->depends_on === []) {
                        return false;
                    }

                    foreach ($candidate->depends_on as $dependencyKey) {
                        $dependency = $tasks->firstWhere('task_key', $dependencyKey);

                        if ($dependency?->status !== 'completed') {
                            return false;
                        }
                    }

                    return true;
                })
                ->map(static fn (WorkPlanTask $candidate): int => $candidate->id)
                ->all();

            return ['task_ids' => $readyTaskIds, 'report' => false];
        });

        foreach ($nextStep['task_ids'] as $taskId) {
            self::dispatch($taskId)->onConnection('database');
        }

        if ($nextStep['report']) {
            GenerateWorkPlanReportJob::dispatch(
                WorkPlanTask::query()->findOrFail($this->taskId)->work_plan_id,
            )->onConnection('database');
        }
    }

    private function markFailed(string $errorType, string $errorMessage): void
    {
        DB::transaction(function () use ($errorType, $errorMessage): void {
            $taskReference = WorkPlanTask::query()->find($this->taskId);

            if ($taskReference === null) {
                return;
            }

            $workPlan = WorkPlan::query()->lockForUpdate()->find($taskReference->work_plan_id);

            if ($workPlan === null) {
                return;
            }

            $task = WorkPlanTask::query()->lockForUpdate()->find($this->taskId);

            if ($task === null || in_array($task->status, ['completed', 'failed', 'blocked'], true)) {
                return;
            }

            $task->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);

            $workPlan->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);

            $workPlan->tasks()
                ->where('status', 'pending')
                ->update([
                    'status' => 'blocked',
                    'error_type' => 'dependency_failed',
                    'error_message' => 'Tidak dijalankan karena task lain pada work plan gagal.',
                ]);
        });
    }
}
