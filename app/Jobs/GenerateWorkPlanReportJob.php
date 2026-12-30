<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use JsonException;
use Throwable;

class GenerateWorkPlanReportJob implements ShouldQueue
{
    use Queueable;

    private const REPORT_JSON_SCHEMA = [
        'type' => 'object',
        'additionalProperties' => false,
        'properties' => [
            'bullets' => [
                'type' => 'array',
                'minItems' => 5,
                'maxItems' => 8,
                'items' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 800],
            ],
        ],
        'required' => ['bullets'],
    ];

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

        $workPlan = $this->atlasWorkPlans()
            ->with(['conversation', 'tasks'])
            ->find($this->workPlanId);

        if ($workPlan === null) {
            return;
        }

        $taskResults = $workPlan->tasks->map(static function (WorkPlanTask $task): array {
            $artifact = $task->artifact_payload;
            $files = is_array($artifact['files'] ?? null) ? $artifact['files'] : [];
            $artifactPaths = is_array($artifact) && is_string($artifact['name'] ?? null)
                ? [[
                    'path' => $artifact['name'],
                    'media_type' => $artifact['media_type'] ?? null,
                ]]
                : [];

            return [
                'task' => $task->task_key,
                'title' => $task->title,
                'assigned_agent' => $task->assigned_agent,
                'summary' => $task->output_summary,
                'evidence' => $task->result_payload['evidence'] ?? [],
                'assumptions' => $task->result_payload['assumptions'] ?? [],
                'artifacts' => [
                    ...$artifactPaths,
                    ...array_map(
                        static fn (array $file): array => [
                            'path' => $file['path'] ?? null,
                            'media_type' => $file['media_type'] ?? null,
                        ],
                        $files,
                    ),
                ],
            ];
        })->all();
        $assignedAgents = array_values(array_unique(array_map(
            static fn (WorkPlanTask $task): string => $task->assigned_agent,
            $workPlan->tasks->all(),
        )));

        $prompt = implode("\n", [
            'Buat laporan akhir work plan untuk Director dalam Bahasa Indonesia.',
            'Kembalikan hanya objek JSON dengan key bullets berisi 5-8 butir singkat tentang status tiap agen, hasil nyata, path file, dan asumsi/keterbatasan yang masih terbuka.',
            'Berikan satu butir status terpisah untuk setiap agen pada daftar task; jangan gabungkan status beberapa agen.',
            'Sertakan setidaknya satu butir berlabel "Asumsi/keterbatasan:"; bila tidak ada yang terbuka, nyatakan secara eksplisit.',
            'Jangan keluarkan penalaran internal, monolog, instruksi, atau kalimat seperti "let me think". Jangan mengarang pengujian atau bukti.',
            'File pada daftar artifact adalah payload yang tersedia untuk preview/unduh; jangan mengklaim bahwa kode telah dijalankan atau file ditulis ke filesystem.',
            'Tujuan: '.$workPlan->plan['objective'],
            'Hasil task (JSON): '.json_encode(
                $taskResults,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
            ),
        ]);

        $agent = $agentRegistry->get('atlas');
        $generationOverrides = [
            'format' => self::REPORT_JSON_SCHEMA,
            'options' => ['num_predict' => 1024],
        ];

        if (str_starts_with($agent['model'], 'qwen3:')) {
            $generationOverrides['think'] = false;
        }

        try {
            $response = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions(
                    'atlas',
                    overrides: $generationOverrides,
                ),
            );
            $report = $this->parseReport(
                $response['content'],
                $response['model'],
                $assignedAgents,
            );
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

        DB::transaction(function () use ($report): void {
            $workPlan = $this->atlasWorkPlans()
                ->lockForUpdate()
                ->find($this->workPlanId);

            if ($workPlan === null || $workPlan->status !== 'reporting') {
                return;
            }

            $workPlan->update([
                'report' => $report,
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

        $workPlan = $this->atlasWorkPlans()->find($this->workPlanId);

        Log::error('Atlas report queue job exhausted its attempts.', [
            'provider' => config('ai.default', 'ollama'),
            'model' => config('ai.ollama.models.atlas'),
            'error_type' => AiProviderException::TIMEOUT,
            'exception_class' => $exception === null ? null : $exception::class,
            'conversation_id' => $workPlan?->conversation_id,
            'work_plan_id' => $this->workPlanId,
        ]);
    }

    /**
     * @param  list<string>  $assignedAgents
     */
    private function parseReport(string $content, string $model, array $assignedAgents): string
    {
        try {
            $output = json_decode($content, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new AiProviderException(
                'Atlas returned an invalid work-plan report.',
                AiProviderException::INVALID_JSON,
                model: $model,
                previous: $exception,
            );
        }

        $bullets = is_array($output) && ! array_is_list($output)
            ? ($output['bullets'] ?? null)
            : null;

        if (
            ! is_array($bullets)
            || ! array_is_list($bullets)
            || count($bullets) < 5
            || count($bullets) > 8
            || array_filter($bullets, static fn (mixed $bullet): bool => ! is_string($bullet) || trim($bullet) === '') !== []
        ) {
            throw new AiProviderException(
                'Atlas returned an invalid work-plan report.',
                AiProviderException::INVALID_RESPONSE,
                model: $model,
            );
        }

        $report = implode("\n", array_map(
            static fn (string $bullet): string => '- '.trim($bullet),
            $bullets,
        ));

        if (preg_match('/\b(?:let me|i need to|step by step|okay,?\s+let|mari saya|saya perlu|langkah demi langkah)\b/i', $report) === 1) {
            throw new AiProviderException(
                'Atlas returned internal reasoning instead of a final work-plan report.',
                AiProviderException::INVALID_RESPONSE,
                model: $model,
            );
        }

        if (preg_match('/\b(?:asumsi|keterbatasan|batasan)\b/i', $report) !== 1) {
            throw new AiProviderException(
                'Atlas omitted assumptions and limitations from the final work-plan report.',
                AiProviderException::INVALID_RESPONSE,
                model: $model,
            );
        }

        foreach ($assignedAgents as $assignedAgent) {
            $agentLabel = str_replace('_', ' ', $assignedAgent);

            if (stripos($report, $agentLabel) === false && stripos($report, $assignedAgent) === false) {
                throw new AiProviderException(
                    'Atlas omitted an assigned agent from the final work-plan report.',
                    AiProviderException::INVALID_RESPONSE,
                    model: $model,
                );
            }
        }

        return $report;
    }

    private function claimForProcessing(): bool
    {
        $retryAfter = max(1, (int) config('queue.connections.database.retry_after', 600));

        return DB::transaction(function () use ($retryAfter): bool {
            $workPlan = $this->atlasWorkPlans()
                ->lockForUpdate()
                ->find($this->workPlanId);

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
        $this->atlasWorkPlans()
            ->whereKey($this->workPlanId)
            ->whereIn('status', ['summarizing', 'reporting'])
            ->update([
                'status' => 'failed',
                'error_type' => $errorType,
                'error_message' => $errorMessage,
                'processing_at' => null,
            ]);
    }

    /**
     * @return Builder<WorkPlan>
     */
    private function atlasWorkPlans(): Builder
    {
        return WorkPlan::query()->whereHas(
            'conversation',
            static fn (Builder $query): Builder => $query
                ->where('agent_role', 'atlas')
                ->whereHas('workspace'),
        );
    }
}
