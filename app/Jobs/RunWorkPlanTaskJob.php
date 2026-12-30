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
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use JsonException;
use Throwable;

class RunWorkPlanTaskJob implements ShouldQueue
{
    use Queueable;

    private const MAX_OUTPUT_ATTEMPTS = 3;

    private const TASK_JSON_SCHEMA = [
        'type' => 'object',
        'additionalProperties' => false,
        'properties' => [
            'summary' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 4000],
            'evidence' => [
                'type' => 'array',
                'items' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 4000],
            ],
            'assumptions' => [
                'type' => 'array',
                'items' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 4000],
            ],
            'artifact' => [
                'anyOf' => [
                    ['type' => 'null'],
                    [
                        'type' => 'object',
                        'additionalProperties' => false,
                        'properties' => [
                            'name' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 255],
                            'media_type' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 100],
                            'content' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 100000],
                        ],
                        'required' => ['name', 'media_type', 'content'],
                    ],
                ],
            ],
            'files' => [
                'type' => 'array',
                'maxItems' => 20,
                'items' => [
                    'type' => 'object',
                    'additionalProperties' => false,
                    'properties' => [
                        'path' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 255],
                        'media_type' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 100],
                        'content' => ['type' => 'string', 'minLength' => 80, 'maxLength' => 100000],
                    ],
                    'required' => ['path', 'media_type', 'content'],
                ],
            ],
        ],
        'required' => ['summary', 'evidence', 'assumptions', 'artifact'],
    ];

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

        $task = $this->workspaceTasks()
            ->with('workPlan.conversation')
            ->find($this->taskId);

        if ($task === null) {
            return;
        }

        $dependencies = $task->workPlan->tasks()
            ->whereIn('task_key', $task->depends_on)
            ->get([
                'task_key',
                'title',
                'assigned_agent',
                'output_summary',
                'result_payload',
                'artifact_payload',
            ]);

        $dependencyContext = $dependencies->map(static fn (WorkPlanTask $dependency): array => [
            'id' => $dependency->task_key,
            'title' => $dependency->title,
            'assigned_agent' => $dependency->assigned_agent,
            'summary' => $dependency->output_summary,
            'result' => $dependency->result_payload,
            'artifact' => $dependency->artifact_payload,
        ])->all();
        $expectedArtifact = $outputValidator->expectedArtifactForTask($task);

        // Integrasi final DOWNLOADLY dikerjakan Laravel, bukan model Grace.
        if (
            $task->task_key === 'task_007'
            && $task->assigned_agent === 'grace'
            && $expectedArtifact !== null
            && $expectedArtifact['media_type'] === 'application/zip'
        ) {
            $completedTasks = $task->workPlan->tasks()
                ->whereIn('task_key', ['task_005', 'task_006'])
                ->get([
                    'task_key',
                    'artifact_payload',
                ])
                ->keyBy('task_key');

            $cipherArtifact = $completedTasks->get('task_005')?->artifact_payload;
            $sentinelArtifact = $completedTasks->get('task_006')?->artifact_payload;

            if (
                ! is_array($cipherArtifact)
                || ($cipherArtifact['media_type'] ?? null) !== 'application/zip'
                || ! is_string($cipherArtifact['content'] ?? null)
                || ! is_array($sentinelArtifact)
                || ! is_string($sentinelArtifact['content'] ?? null)
            ) {
                throw new \RuntimeException(
                    'Artefak Cipher atau laporan Sentinel tidak tersedia untuk integrasi final.'
                );
            }

            $zipBytes = base64_decode($cipherArtifact['content'], true);

            if ($zipBytes === false) {
                throw new \RuntimeException('ZIP Cipher bukan Base64 yang valid.');
            }

            $temporaryPath = tempnam(sys_get_temp_dir(), 'grace-integration-');

            if ($temporaryPath === false) {
                throw new \RuntimeException('Tidak dapat membuat file sementara integrasi.');
            }

            try {
                if (file_put_contents($temporaryPath, $zipBytes) === false) {
                    throw new \RuntimeException('Tidak dapat menulis ZIP sumber Cipher.');
                }

                $sourceZip = new \ZipArchive;
                $opened = $sourceZip->open($temporaryPath);

                if ($opened !== true) {
                    throw new \RuntimeException('ZIP sumber Cipher tidak dapat dibuka.');
                }

                $integrationFiles = [];

                try {
                    for ($index = 0; $index < $sourceZip->numFiles; $index++) {
                        $filePath = $sourceZip->getNameIndex($index);

                        if (
                            ! is_string($filePath)
                            || str_ends_with($filePath, '/')
                            || str_starts_with($filePath, '/')
                            || preg_match('/^[A-Za-z]:/', $filePath) === 1
                            || in_array('..', explode('/', str_replace('\\', '/', $filePath)), true)
                        ) {
                            continue;
                        }

                        $fileContent = $sourceZip->getFromIndex($index);

                        if ($fileContent === false) {
                            throw new \RuntimeException(
                                "Tidak dapat membaca file ZIP: {$filePath}"
                            );
                        }

                        $extension = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));

                        $mediaType = match ($extension) {
                            'html' => 'text/html',
                            'css' => 'text/css',
                            'js' => 'text/javascript',
                            'txt' => 'text/plain',
                            'json' => 'application/json',
                            default => 'application/octet-stream',
                        };

                        $integrationFiles[] = [
                            'path' => $filePath,
                            'media_type' => $mediaType,
                            'content' => $fileContent,
                        ];
                    }
                } finally {
                    $sourceZip->close();
                }

                if ($integrationFiles === []) {
                    throw new \RuntimeException('ZIP Cipher tidak memiliki file sumber yang dapat digunakan.');
                }

                $integrationFiles[] = [
                    'path' => 'reports/qa-report.txt',
                    'media_type' => 'text/plain',
                    'content' => $sentinelArtifact['content'],
                ];

                $finalContent = $this->buildZipArtifactContent($integrationFiles);

                $this->completeTask([
                    'summary' => 'Integrasi DOWNLOADLY selesai. Source code Cipher dan laporan QA Sentinel dikemas oleh Laravel.',
                    'evidence' => [
                        'Source code diambil dari artefak ZIP Cipher.',
                        'Laporan QA diambil dari artefak Sentinel.',
                        'ZIP final dibuat dan divalidasi oleh Laravel.',
                    ],
                    'assumptions' => [],
                    'artifact' => [
                        'name' => $expectedArtifact['name'],
                        'media_type' => 'application/zip',
                        'content' => $finalContent,
                    ],
                    'files' => [],
                ], 'server-integration');

                return;
            } finally {
                if (is_file($temporaryPath)) {
                    unlink($temporaryPath);
                }
            }
        }

        $isServerGeneratedZip = $expectedArtifact !== null
            && $expectedArtifact['media_type'] === 'application/zip';

        $supportsProjectFiles = $expectedArtifact !== null
            && in_array($expectedArtifact['media_type'], [
                'text/html',
                'text/css',
                'text/javascript',
                'text/x-php',
                'application/zip',
            ], true);

        if ($isServerGeneratedZip) {
            $supportingFileInstruction = 'Artifact ZIP wajib menggunakan content persis "__SERVER_GENERATE_ZIP__". Jangan membuat Base64 ZIP. Isi key files dengan satu atau lebih file sumber nyata yang akan dikemas server. Setiap file wajib memiliki path relatif, media_type, dan content valid. Jangan gunakan path traversal seperti ../.';
        } elseif ($supportsProjectFiles) {
            $supportingFileInstruction = 'Task ini memang menghasilkan source code. Artifact utama harus lengkap; files hanya boleh berisi file pendukung yang benar-benar diperlukan dan berisi source valid, bukan komentar atau placeholder.';
        } else {
            $supportingFileInstruction = 'Task ini hanya menghasilkan satu artifact utama. Key files wajib berupa array kosong []; jangan menambahkan kode, logo, aset, atau file lain yang tidak diminta.';
        }

        $directorInstructions = $task->workPlan->conversation->messages()
            ->where('sender_type', 'director')
            ->where('role', 'user')
            ->latest('id')
            ->limit(4)
            ->get(['content'])
            ->reverse()
            ->pluck('content')
            ->implode("\n\n");

        $prompt = implode("\n", [
            'Selesaikan satu sub-task work plan sebagai usulan yang dapat ditinjau Director.',
            "Tujuan work plan: {$task->workPlan->plan['objective']}",
            "Task: {$task->title}",
            "Agen penanggung jawab: {$task->assigned_agent}",
            $directorInstructions === ''
                ? ''
                : "Instruksi asli Director:\n{$directorInstructions}",
            'Kebutuhan: '.implode(' | ', $task->workPlan->plan['requirements']),
            'Hasil yang diharapkan: '.implode(' | ', $task->workPlan->plan['expected_outputs']),
            'Kriteria penerimaan: '.implode(' | ', $task->workPlan->plan['acceptance_criteria']),
            'Hasil prasyarat dalam JSON: '.json_encode(
                $dependencyContext,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
            ),
            'Jika task memiliki deliverable file, artifact wajib berisi file lengkap dengan nama dan media type yang sesuai; jangan menaruh seluruh isi file hanya di summary.',
            $expectedArtifact === null
                ? ''
                : "Artifact wajib dibuat dan tidak boleh null: {$expectedArtifact['name']} ({$expectedArtifact['media_type']}).",
            $supportingFileInstruction,
            'Buat isi artifact sebagai hasil final yang benar-benar dapat dipakai, bukan catatan, rencana, komentar placeholder, atau kalimat bahwa kode akan ditambahkan nanti.',
            'Jika task ini membutuhkan struktur multi-file, letakkan file utama pada artifact dan file pendukung tambahan pada key files sebagai array objek path, media_type, content. Gunakan path relatif seperti resources/css/app.css atau resources/views/home.blade.php.',
            'Gunakan media_type yang cocok dengan file: text/html, text/css, text/javascript, text/x-php, application/json, atau text/plain sesuai ekstensi.',
            'Pilih struktur file yang sesuai dengan permintaan: HTML/CSS/JavaScript, TypeScript, PHP/Laravel, dokumentasi, atau format lain yang diminta. Jangan mengaku menjalankan framework atau membuat file di server.',
            ($expectedArtifact['required_terms'] ?? []) === []
                ? ''
                : 'Artifact HTML wajib memuat kebutuhan: '.implode(', ', $expectedArtifact['required_terms']).'.',
            'Gunakan summary, bukti, dan artifact prasyarat sebagai konteks kolaborasi. Nyatakan keterbatasan jika hasil prasyarat belum lengkap.',
            'Kerjakan deliverable task ini, jangan hanya mengulang tujuan, judul, atau instruksi work plan.',
            'Jangan mengubah file, menjalankan kode, atau mengakses layanan eksternal. Artifact hanya payload JSON, bukan file yang sudah ditulis.',
        ]);

        $agent = $agentRegistry->get($task->assigned_agent);
        $artifactContract = $expectedArtifact === null
            ? 'artifact (null atau objek dengan name, media_type, content).'
            : "artifact wajib berupa objek file bernama {$expectedArtifact['name']} dengan media_type {$expectedArtifact['media_type']}.";
        $systemPrompt = $agent['system_prompt']."\n\n"
            .'Kontrak keluaran: kembalikan hanya objek JSON valid dengan key summary (string), '
            .'evidence (array string berisi bukti/tool output yang benar-benar tersedia), '
            .'assumptions (array string untuk asumsi terbuka), dan '.$artifactContract.' '
            .'files (array file pendukung berisi path, media_type, content; [] jika tidak ada). '
            .$supportingFileInstruction.' Artifact harus berisi kode atau deliverable lengkap, bukan placeholder. '
            .'Jika tidak ada bukti atau asumsi, gunakan array kosong. Jangan menambahkan key lain.';

        try {
            $generationOverrides = [
                'format' => $this->taskOutputSchema($expectedArtifact),
                'options' => ['num_predict' => $task->assigned_agent === 'cipher' ? 4096 : 2048],
            ];

            if ($task->assigned_agent === 'cipher') {
                $generationOverrides['think'] = false;
            }

            $generationOptions = $agentRegistry->generateOptions(
                $task->assigned_agent,
                $systemPrompt,
                $generationOverrides,
            );

            $response = $aiProvider->generate($prompt, $generationOptions);
            $validatedOutput = null;
            $validationErrors = [];
            $errorType = AiProviderException::INVALID_JSON;

            for ($attempt = 1; $attempt <= self::MAX_OUTPUT_ATTEMPTS; $attempt++) {
                try {
                    $decodedOutput = json_decode($response['content'], true, 512, JSON_THROW_ON_ERROR);
                    $validatedOutput = $outputValidator->validate($decodedOutput, $expectedArtifact);

                    break;
                } catch (JsonException) {
                    $errorType = AiProviderException::INVALID_JSON;
                    $validationErrors = ['json' => ['Respons bukan JSON yang valid.']];
                } catch (ValidationException $exception) {
                    $errorType = AiProviderException::INVALID_RESPONSE;
                    $validationErrors = $exception->errors();
                }

                if ($attempt < self::MAX_OUTPUT_ATTEMPTS) {
                    Log::warning('Work-plan task output failed validation; requesting a repair.', [
                        'provider' => config('ai.default', 'ollama'),
                        'agent' => $task->assigned_agent,
                        'model' => $response['model'],
                        'conversation_id' => $task->workPlan->conversation_id,
                        'work_plan_id' => $task->work_plan_id,
                        'task_id' => $task->getKey(),
                        'attempt' => $attempt,
                        'validation_errors' => $validationErrors,
                    ]);

                    $repairPrompt = implode("\n", [
                        $prompt,
                        'Perbaiki respons sebelumnya yang tidak memenuhi kontrak keluaran.',
                        'Validation errors: '.json_encode(
                            $validationErrors,
                            JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
                        ),
                        'Kembalikan satu objek JSON lengkap dengan key summary, evidence, assumptions, artifact, dan files.',
                        'evidence dan assumptions wajib berupa array; gunakan [] bila tidak ada isinya.',
                        'files wajib array file tambahan berformat path, media_type, content; gunakan [] jika tidak ada.',
                        'Pilih media_type sesuai ekstensi file dan gunakan path relatif tanpa ../.',
                        $expectedArtifact === null
                            ? ''
                            : "Artifact wajib objek non-null dengan name {$expectedArtifact['name']} dan media_type {$expectedArtifact['media_type']}.",
                        $isServerGeneratedZip
                            ? 'Khusus ZIP: artifact.content wajib persis "__SERVER_GENERATE_ZIP__"; jangan membuat Base64 ZIP. Masukkan file sumber nyata ke key files.'
                            : '',
                        ($expectedArtifact['required_terms'] ?? []) === []
                            ? ''
                            : 'Artifact HTML wajib memuat kebutuhan: '.implode(', ', $expectedArtifact['required_terms']).'.',
                        'Buat isi deliverable yang substantif; jangan menyalin prompt atau ringkasan tujuan sebagai artifact.',
                        'Jangan menghilangkan key, menambah key lain, atau membungkus JSON dalam markdown.',
                    ]);

                    $response = $aiProvider->generate($repairPrompt, $generationOptions);
                }
            }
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

        if ($validatedOutput === null) {
            $errorMessage = $errorType === AiProviderException::INVALID_JSON
                ? 'Agen menghasilkan JSON task yang tidak valid setelah dua kali perbaikan.'
                : 'Struktur hasil task dari agen tidak valid setelah dua kali perbaikan.';

            $this->markFailed(
                $errorType,
                $errorMessage,
            );

            Log::warning('Work-plan task output remained invalid after the repair attempt.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $task->assigned_agent,
                'model' => $response['model'],
                'error_type' => $errorType,
                'conversation_id' => $task->workPlan->conversation_id,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
                'attempts' => self::MAX_OUTPUT_ATTEMPTS,
                'validation_errors' => $validationErrors,
            ]);

            return;
        }

        if (
            $expectedArtifact !== null
            && $expectedArtifact['media_type'] === 'application/zip'
            && $validatedOutput['artifact']['content'] === '__SERVER_GENERATE_ZIP__'
        ) {
            try {
                $validatedOutput['artifact']['content'] = $this->buildZipArtifactContent(
                    $validatedOutput['files'],
                );

                // File sumber sudah berada di dalam ZIP.
                // Hindari menyimpan ulang sebagai file pendukung terpisah.
                $validatedOutput['files'] = [];
            } catch (Throwable $exception) {
                $this->markFailed(
                    AiProviderException::PROVIDER_ERROR,
                    'Server gagal membuat file ZIP dari file sumber task.',
                );

                Log::error('Server-generated ZIP artifact failed.', [
                    'task_id' => $this->taskId,
                    'exception_class' => $exception::class,
                    'message' => $exception->getMessage(),
                ]);

                return;
            }
        }

        $this->completeTask($validatedOutput, $response['model']);
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed(
            AiProviderException::TIMEOUT,
            'Task melewati batas waktu atau percobaan ulang telah habis.',
        );

        $task = $this->workspaceTasks()
            ->with('workPlan')
            ->find($this->taskId);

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

    /**
     * @param  array{name: string, media_type: string, required_terms?: list<string>}|null  $expectedArtifact
     * @return array<string, mixed>
     */
    private function taskOutputSchema(?array $expectedArtifact): array
    {
        $schema = self::TASK_JSON_SCHEMA;

        if ($expectedArtifact === null) {
            return $schema;
        }

        $artifactSchema = $schema['properties']['artifact']['anyOf'][1];
        $artifactSchema['properties']['name']['enum'] = [$expectedArtifact['name']];
        $artifactSchema['properties']['media_type']['enum'] = [$expectedArtifact['media_type']];
        if ($expectedArtifact['media_type'] === 'application/zip') {
            $artifactSchema['properties']['content'] = [
                'type' => 'string',
                'enum' => ['__SERVER_GENERATE_ZIP__'],
            ];
        } else {
            $artifactSchema['properties']['content']['minLength'] = $expectedArtifact['media_type'] === 'text/html'
                ? 1800
                : 80;
        }
        $schema['properties']['artifact'] = $artifactSchema;

        return $schema;
    }

    private function claimForProcessing(): bool
    {
        $retryAfter = max(1, (int) config('queue.connections.database.retry_after', 600));

        return DB::transaction(function () use ($retryAfter): bool {
            $taskReference = $this->workspaceTasks()->find($this->taskId);

            if ($taskReference === null) {
                return false;
            }

            $workPlan = $this->atlasWorkPlans()
                ->lockForUpdate()
                ->find($taskReference->work_plan_id);

            if ($workPlan === null) {
                return false;
            }

            $task = $this->workspaceTasks()
                ->lockForUpdate()
                ->find($this->taskId);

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
     *     artifact: array{name: string, media_type: string, content: string}|null,
     *     files: list<array{path: string, media_type: string, content: string}>
     * }  $output
     */
    private function completeTask(array $output, string $model): void
    {
        /** @var array{task_ids: list<int>, report: bool, work_plan_id: int|null} $nextStep */
        $nextStep = DB::transaction(function () use ($output, $model): array {
            $taskReference = $this->workspaceTasks()->find($this->taskId);

            if ($taskReference === null) {
                return ['task_ids' => [], 'report' => false, 'work_plan_id' => null];
            }

            $workPlan = $this->atlasWorkPlans()
                ->lockForUpdate()
                ->find($taskReference->work_plan_id);

            if ($workPlan === null) {
                return ['task_ids' => [], 'report' => false, 'work_plan_id' => null];
            }

            $task = $this->workspaceTasks()
                ->lockForUpdate()
                ->find($this->taskId);

            if ($task === null || $task->status !== 'processing' || $workPlan->status === 'failed') {
                return ['task_ids' => [], 'report' => false, 'work_plan_id' => null];
            }

            $artifact = $output['artifact'];

            if ($artifact !== null && $output['files'] !== []) {
                $artifact['files'] = $output['files'];
            }

            $generationSeconds = $task->processing_at === null
                ? null
                : max(0, now()->getTimestamp() - $task->processing_at->getTimestamp());
            $resultPayload = [
                'evidence' => $output['evidence'],
                'assumptions' => $output['assumptions'],
                'model' => $model,
            ];

            if ($generationSeconds !== null) {
                $resultPayload['generation_seconds'] = $generationSeconds;
            }

            $task->update([
                'status' => 'completed',
                'output_summary' => $output['summary'],
                'result_payload' => $resultPayload,
                'artifact_payload' => $artifact,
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

                return [
                    'task_ids' => [],
                    'report' => true,
                    'work_plan_id' => $workPlan->getKey(),
                ];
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

            return ['task_ids' => $readyTaskIds, 'report' => false, 'work_plan_id' => null];
        });

        foreach ($nextStep['task_ids'] as $taskId) {
            self::dispatch($taskId)->onConnection('database');
        }

        if ($nextStep['report'] && $nextStep['work_plan_id'] !== null) {
            GenerateWorkPlanReportJob::dispatch($nextStep['work_plan_id'])->onConnection('database');
        }
    }

    /**
     * Membuat ZIP dari file sumber yang telah lolos validasi.
     *
     * @param  list<array{path: string, media_type: string, content: string}>  $files
     */
    private function buildZipArtifactContent(array $files): string
    {
        if ($files === []) {
            throw new \RuntimeException('ZIP tidak memiliki file sumber.');
        }

        $temporaryPath = tempnam(sys_get_temp_dir(), 'work-plan-zip-');

        if ($temporaryPath === false) {
            throw new \RuntimeException('Gagal membuat file sementara.');
        }

        $zip = new \ZipArchive;

        try {
            $opened = $zip->open(
                $temporaryPath,
                \ZipArchive::CREATE | \ZipArchive::OVERWRITE,
            );

            if ($opened !== true) {
                throw new \RuntimeException('Gagal membuka ZIP untuk ditulis.');
            }

            $binaryMediaTypes = [
                'image/png',
                'image/jpeg',
                'image/webp',
                'image/gif',
                'audio/mpeg',
                'audio/wav',
                'audio/ogg',
                'video/mp4',
                'video/webm',
                'application/zip',
            ];

            foreach ($files as $file) {
                $path = $file['path'];
                $content = $file['content'];

                if (in_array($file['media_type'], $binaryMediaTypes, true)) {
                    if (
                        preg_match(
                            '/\Adata:[^;,]+;base64,([\s\S]+)\z/i',
                            trim($content),
                            $matches,
                        ) === 1
                    ) {
                        $content = $matches[1];
                    }

                    $decoded = base64_decode(
                        preg_replace('/\s/', '', $content),
                        true,
                    );

                    if ($decoded === false) {
                        throw new \RuntimeException(
                            "Konten biner {$path} bukan Base64 valid.",
                        );
                    }

                    $content = $decoded;
                }

                if (! $zip->addFromString($path, $content)) {
                    throw new \RuntimeException(
                        "Gagal memasukkan {$path} ke ZIP.",
                    );
                }
            }

            if (! $zip->close()) {
                throw new \RuntimeException('Gagal menyelesaikan ZIP.');
            }

            $zipContent = file_get_contents($temporaryPath);

            if (
                $zipContent === false
                || ! str_starts_with($zipContent, "PK\x03\x04")
            ) {
                throw new \RuntimeException('Hasil ZIP tidak valid.');
            }

            return base64_encode($zipContent);
        } finally {
            if (is_file($temporaryPath)) {
                unlink($temporaryPath);
            }
        }
    }

    private function markFailed(string $errorType, string $errorMessage): void
    {
        DB::transaction(function () use ($errorType, $errorMessage): void {
            $taskReference = $this->workspaceTasks()->find($this->taskId);

            if ($taskReference === null) {
                return;
            }

            $workPlan = $this->atlasWorkPlans()
                ->lockForUpdate()
                ->find($taskReference->work_plan_id);

            if ($workPlan === null) {
                return;
            }

            $task = $this->workspaceTasks()
                ->lockForUpdate()
                ->find($this->taskId);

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

    /**
     * @return Builder<WorkPlanTask>
     */
    private function workspaceTasks(): Builder
    {
        return WorkPlanTask::query()->whereHas(
            'workPlan.conversation',
            static fn (Builder $query): Builder => $query
                ->where('agent_role', 'atlas')
                ->whereHas('workspace'),
        );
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
