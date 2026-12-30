<?php

namespace App\Http\Controllers;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\AgentTaskOutputValidator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use JsonException;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;
use ZipArchive;

class ProjectController extends Controller
{
    private const ARTIFACT_REVISION_SCHEMA = [
        'type' => 'object',
        'additionalProperties' => false,
        'properties' => [
            'content' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 100000],
        ],
        'required' => ['content'],
    ];

    public function index(Request $request, AgentTaskOutputValidator $outputValidator): Response
    {
        $workspaceId = $this->workspaceFor($request)->id;
        $page = WorkPlan::query()
            ->select([
                'id',
                'conversation_id',
                'plan',
                'report',
                'status',
                'error_message',
                'created_at',
            ])
            ->whereHas(
                'conversation',
                static fn (Builder $query): Builder => $query
                    ->where('workspace_id', $workspaceId)
                    ->where('agent_role', 'atlas'),
            )
            ->with([
                'conversation:id,title',
                'tasks' => static fn (Relation $query) => $query
                    ->select([
                        'id',
                        'work_plan_id',
                        'task_key',
                        'title',
                        'assigned_agent',
                        'depends_on',
                        'status',
                        'output_summary',
                        'result_payload',
                        'artifact_payload',
                        'error_message',
                    ])
                    ->orderBy('id'),
            ])
            ->latest('id')
            ->paginate(12)
            ->withQueryString();

        $projects = $page->getCollection()->map(function (WorkPlan $workPlan) use ($outputValidator): array {
            $plan = $workPlan->plan ?? [];
            $objective = is_string($plan['objective'] ?? null) ? $plan['objective'] : null;

            $tasks = $workPlan->tasks->map(function (WorkPlanTask $task) use ($workPlan, $outputValidator): array {
                $result = $task->result_payload ?? [];
                $artifact = $task->artifact_payload;
                $task->setRelation('workPlan', $workPlan);
                $expectedArtifact = $outputValidator->expectedArtifactForTask($task);
                $artifactContent = is_array($artifact)
                    ? $this->readArtifactContent($artifact)
                    : null;
                $hasValidArtifact = is_array($artifact)
                    && is_string($artifact['name'] ?? null)
                    && is_string($artifact['media_type'] ?? null)
                    && is_string($artifactContent);
                $artifactError = null;

                if (
                    $expectedArtifact !== null
                    && ($task->status === 'completed' || $hasValidArtifact)
                ) {
                    try {
                        $outputValidator->validate([
                            'summary' => $task->output_summary,
                            'evidence' => $result['evidence'] ?? null,
                            'assumptions' => $result['assumptions'] ?? null,
                            'artifact' => $hasValidArtifact
                                ? [
                                    'name' => $artifact['name'],
                                    'media_type' => $artifact['media_type'],
                                    'content' => $artifactContent,
                                ]
                                : $artifact,
                            'files' => is_array($artifact['files'] ?? null) ? $artifact['files'] : [],
                        ], $expectedArtifact);
                    } catch (ValidationException) {
                        $artifactError = 'Artifact belum memenuhi kontrak deliverable. Perbaiki file untuk menjalankan ulang task ini.';
                    }
                } elseif ($hasValidArtifact) {
                    try {
                        $outputValidator->validateArtifactContent(
                            $artifactContent,
                            $artifact['media_type'],
                            $artifact['name'],
                        );
                    } catch (ValidationException) {
                        $artifactError = 'File artifact tidak valid atau tidak cocok dengan tipe medianya.';
                    }
                }

                if ($artifact !== null && ! $hasValidArtifact) {
                    $artifactError = 'Artifact tersimpan, tetapi formatnya tidak valid untuk preview atau revisi.';
                }

                $additionalFiles = is_array($artifact['files'] ?? null)
                    ? $artifact['files']
                    : [];
                $artifactLinks = static function (string $path, string $mediaType) use ($task): array {
                    return [
                        'name' => $path,
                        'path' => $path,
                        'media_type' => $mediaType,
                        'preview_url' => route('projects.artifacts.preview', ['task' => $task, 'path' => $path]),
                        'revise_url' => route('projects.artifacts.revise', ['task' => $task, 'path' => $path]),
                        'assigned_agent' => $task->assigned_agent,
                    ];
                };
                $additionalArtifactLinks = [];
                $primaryPath = $hasValidArtifact && $expectedArtifact === null
                    ? basename(str_replace('\\', '/', $artifact['name']))
                    : ($artifact['name'] ?? '');

                if ($hasValidArtifact && $artifactError === null) {
                    foreach ($additionalFiles as $file) {
                        if (
                            is_array($file)
                            && is_string($file['path'] ?? null)
                            && is_string($file['media_type'] ?? null)
                            && is_string($file['content'] ?? null)
                        ) {
                            $additionalArtifactLinks[] = $artifactLinks($file['path'], $file['media_type']);
                        }
                    }
                }

                return [
                    'id' => $task->id,
                    'task_key' => $task->task_key,
                    'title' => $task->title,
                    'assigned_agent' => $task->assigned_agent,
                    'depends_on' => $task->depends_on ?? [],
                    'status' => $task->status,
                    'output_summary' => $task->output_summary,
                    'evidence' => is_array($result['evidence'] ?? null) ? $result['evidence'] : [],
                    'assumptions' => is_array($result['assumptions'] ?? null) ? $result['assumptions'] : [],
                    'error_message' => $task->error_message,
                    'artifact' => $hasValidArtifact && $artifactError === null ? [
                        ...$artifactLinks($primaryPath, $artifact['media_type']),
                    ] : null,
                    'additional_artifacts' => $additionalArtifactLinks,
                    'archive_url' => $hasValidArtifact && $artifactError === null && $additionalArtifactLinks !== []
                        ? route('projects.artifacts.archive', $task)
                        : null,
                    'video_render_url' => ($artifact['media_type'] ?? null) === 'video/mp4'
                        && preg_match('/render|menggabung|produksi.*video|video.*final/i', $task->title) === 1
                            ? route('projects.artifacts.render-video', $task)
                            : null,
                    'artifact_error' => $artifactError,
                ];
            })->values()->all();
            $retryRequired = $workPlan->status === 'completed'
                && collect($tasks)->contains(
                    static fn (array $task): bool => $task['artifact_error'] !== null,
                );

            return [
                'id' => $workPlan->id,
                'title' => $objective ?? $workPlan->conversation->title ?? 'Project #'.$workPlan->id,
                'conversation_title' => $workPlan->conversation?->title,
                'objective' => $objective,
                'requirements' => is_array($plan['requirements'] ?? null) ? $plan['requirements'] : [],
                'expected_outputs' => is_array($plan['expected_outputs'] ?? null) ? $plan['expected_outputs'] : [],
                'acceptance_criteria' => is_array($plan['acceptance_criteria'] ?? null)
                    ? $plan['acceptance_criteria']
                    : [],
                'status' => $workPlan->status,
                'report' => $workPlan->report,
                'error_message' => $workPlan->error_message,
                'retry_required' => $retryRequired,
                'retry_url' => route('work-plans.retry', $workPlan),
                'delete_url' => route('work-plans.destroy', $workPlan),
                'created_at' => $workPlan->created_at?->toIso8601String(),
                'tasks' => $tasks,
            ];
        })->values()->all();

        return Inertia::render('projects', [
            'projects' => $projects,
            'pagination' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    public function previewArtifact(
        Request $request,
        WorkPlanTask $task,
        AgentTaskOutputValidator $outputValidator,
    ): JsonResponse {
        $task = $this->findAtlasTaskForUser($request, $task);
        $requestedPath = $request->query('path');
        abort_unless($requestedPath === null || (is_string($requestedPath) && $requestedPath !== ''), 404);

        $artifact = $this->findAtlasArtifact($task, $outputValidator, $requestedPath);
        $relatedFiles = $this->findAtlasArtifactFiles($task, $outputValidator);

        return response()->json([
            'data' => [
                ...$artifact,
                'assigned_agent' => $task->assigned_agent,
                'related_files' => $relatedFiles,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function storeRenderedVideo(
        Request $request,
        WorkPlanTask $task,
        AgentTaskOutputValidator $outputValidator,
    ): JsonResponse {
        $workspaceId = $this->workspaceFor($request)->id;
        $task = $this->findAtlasTask($task->id, $workspaceId);
        $task->loadMissing('workPlan.conversation');

        abort_unless(
            $task->workPlan?->conversation?->agent_role === 'atlas'
                && $task->status === 'completed',
            404,
        );

        $artifact = $task->artifact_payload;

        abort_unless(
            is_array($artifact)
                && is_string($artifact['name'] ?? null)
                && strtolower(pathinfo($artifact['name'], PATHINFO_EXTENSION)) === 'mp4'
                && ($artifact['media_type'] ?? null) === 'video/mp4',
            404,
        );

        $contentType = strtolower(trim(explode(';', (string) $request->header('Content-Type'))[0]));

        if ($contentType !== 'video/mp4') {
            return response()->json([
                'message' => 'Renderer harus mengirim file MP4.',
                'error_type' => AiProviderException::INVALID_RESPONSE,
            ], 415);
        }

        $videoContent = $request->getContent();

        if ($videoContent === '' || strlen($videoContent) > 10_000_000) {
            return response()->json([
                'message' => 'Video kosong atau melebihi batas 10 MB.',
                'error_type' => AiProviderException::INVALID_RESPONSE,
            ], 413);
        }

        $encodedContent = base64_encode($videoContent);

        try {
            $outputValidator->validateArtifactContent(
                $encodedContent,
                'video/mp4',
                $artifact['name'],
            );
        } catch (ValidationException $exception) {
            return response()->json([
                'message' => 'Hasil render bukan file MP4 yang valid.',
                'error_type' => AiProviderException::INVALID_RESPONSE,
                'validation_errors' => $exception->errors(),
            ], 422);
        }

        $disk = Storage::disk('artifacts');
        $storagePath = sprintf(
            'projects/artifacts/%d/%d/%s.mp4',
            $task->work_plan_id,
            $task->getKey(),
            Str::uuid(),
        );

        if (! $disk->put($storagePath, $videoContent)) {
            throw new RuntimeException('Unable to save the rendered MP4 to private storage.');
        }

        try {
            $previousStoragePath = DB::transaction(function () use (
                $task,
                $storagePath,
                $videoContent,
                $workspaceId,
            ): ?string {
                $lockedTask = $this->atlasTasks($workspaceId)
                    ->lockForUpdate()
                    ->whereKey($task->getKey())
                    ->firstOrFail();
                $artifact = $lockedTask->artifact_payload;

                abort_unless(
                    $lockedTask->status === 'completed'
                        && is_array($artifact)
                        && ($artifact['media_type'] ?? null) === 'video/mp4',
                    409,
                );

                $previousStoragePath = is_string($artifact['storage_path'] ?? null)
                    ? $artifact['storage_path']
                    : null;
                unset($artifact['content']);
                $artifact['storage_path'] = $storagePath;
                $artifact['size_bytes'] = strlen($videoContent);
                $lockedTask->update(['artifact_payload' => $artifact]);

                return $previousStoragePath;
            });
        } catch (Throwable $exception) {
            if (! $disk->delete($storagePath)) {
                Log::warning('Failed to clean up an unreferenced rendered video.', [
                    'storage_path' => $storagePath,
                    'task_id' => $task->getKey(),
                ]);
            }

            throw $exception;
        }

        if (
            $previousStoragePath !== null
            && $previousStoragePath !== $storagePath
            && $this->isPrivateArtifactPath($previousStoragePath)
            && ! $disk->delete($previousStoragePath)
        ) {
            Log::warning('Failed to remove the replaced rendered video.', [
                'storage_path' => $previousStoragePath,
                'task_id' => $task->getKey(),
            ]);
        }

        return response()->json([
            'data' => [
                'name' => $artifact['name'],
                'media_type' => 'video/mp4',
                'size_bytes' => strlen($videoContent),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function reviseArtifact(
        Request $request,
        WorkPlanTask $task,
        AiProviderInterface $aiProvider,
        AgentRegistry $agentRegistry,
        AgentTaskOutputValidator $outputValidator,
    ): JsonResponse {
        $task = $this->findAtlasTaskForUser($request, $task);
        $artifact = $this->findAtlasArtifact(
            $task,
            $outputValidator,
            $request->input('file_path', $request->query('path')),
        );

        /** @var array{instruction: string, content: string, agent_role: string} $validated */
        $validated = $request->validate([
            'instruction' => ['required', 'string', 'min:3', 'max:1000'],
            'content' => ['required', 'string', 'min:1', 'max:100000'],
            'agent_role' => ['required', 'string', Rule::in(AgentRegistry::keys())],
            'file_path' => ['sometimes', 'string', 'max:255'],
        ]);

        $agent = $agentRegistry->get($validated['agent_role']);
        $systemPrompt = $agent['system_prompt']."\n\n".implode("\n", [
            'Revisi file yang diminta Director.',
            'Keluarkan hanya isi file final secara lengkap, tanpa markdown fence atau penjelasan tambahan.',
            'Jangan mengaku menjalankan kode, mengubah file server, atau mengakses jaringan.',
            'Pertahankan fitur yang sudah ada kecuali instruksi secara jelas meminta perubahan.',
        ]);
        $prompt = implode("\n", [
            "Nama file: {$artifact['name']}",
            "Media type: {$artifact['media_type']}",
            'Instruksi Director: '.$validated['instruction'],
            'Isi file saat ini:',
            $validated['content'],
        ]);
        $generationOverrides = [
            'format' => self::ARTIFACT_REVISION_SCHEMA,
            'options' => ['num_predict' => 4096],
        ];

        if (str_starts_with($agent['model'], 'qwen3:')) {
            $generationOverrides['think'] = false;
        }

        try {
            $response = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions(
                    $validated['agent_role'],
                    $systemPrompt,
                    $generationOverrides,
                ),
            );
        } catch (AiProviderException $exception) {
            Log::warning('AI artifact revision failed at the provider.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $validated['agent_role'],
                'model' => $exception->model ?? $agent['model'],
                'error_type' => $exception->errorType,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
            ]);

            return response()->json([
                'message' => $exception->publicMessage(),
                'error_type' => $exception->errorType,
            ], $exception->responseStatus());
        } catch (Throwable $exception) {
            Log::error('AI artifact revision encountered an unexpected failure.', [
                'provider' => config('ai.default', 'ollama'),
                'agent' => $validated['agent_role'],
                'model' => $agent['model'],
                'error_type' => AiProviderException::PROVIDER_ERROR,
                'exception_class' => $exception::class,
                'work_plan_id' => $task->work_plan_id,
                'task_id' => $task->getKey(),
            ]);

            return response()->json([
                'message' => 'AI gagal merevisi artifact. Silakan periksa log aplikasi.',
                'error_type' => AiProviderException::PROVIDER_ERROR,
            ], 500);
        }

        try {
            $revision = json_decode($response['content'], true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return response()->json([
                'message' => 'AI revisi tidak mengembalikan JSON artifact yang valid.',
                'error_type' => AiProviderException::INVALID_JSON,
            ], 422);
        }

        if (
            ! is_array($revision)
            || array_is_list($revision)
            || ! is_string($revision['content'] ?? null)
        ) {
            return response()->json([
                'message' => 'AI revisi tidak mengembalikan isi file yang valid.',
                'error_type' => AiProviderException::INVALID_RESPONSE,
            ], 422);
        }

        $content = trim($revision['content']);

        if ($content === '' || mb_strlen($content) > 100000) {
            return response()->json([
                'message' => 'Hasil revisi kosong atau melebihi batas 100.000 karakter.',
                'error_type' => AiProviderException::INVALID_RESPONSE,
            ], 422);
        }

        if ($artifact['media_type'] === 'text/html') {
            if (preg_match('/\A\s*(?:<!doctype html\b[^>]*>\s*)?<html\b/i', $content) !== 1) {
                return response()->json([
                    'message' => 'Hasil revisi harus dimulai dengan dokumen HTML lengkap, bukan penjelasan.',
                    'error_type' => AiProviderException::INVALID_RESPONSE,
                ], 422);
            }

            $expectedArtifact = $outputValidator->expectedArtifactForTask($task);

            if ($expectedArtifact === null || $expectedArtifact['name'] !== $artifact['name']) {
                $expectedArtifact = [
                    'name' => $artifact['name'],
                    'media_type' => 'text/html',
                ];
            }

            try {
                $outputValidator->validate([
                    'summary' => 'Revisi artifact HTML.',
                    'evidence' => [],
                    'assumptions' => [],
                    'artifact' => [
                        'name' => $artifact['name'],
                        'media_type' => $artifact['media_type'],
                        'content' => $content,
                    ],
                    'files' => [],
                ], $expectedArtifact);
            } catch (ValidationException $exception) {
                return response()->json([
                    'message' => 'Hasil revisi harus berupa dokumen HTML lengkap yang memenuhi kriteria artifact.',
                    'error_type' => AiProviderException::INVALID_RESPONSE,
                    'validation_errors' => $exception->errors(),
                ], 422);
            }
        }

        return response()->json([
            'data' => [
                'content' => $content,
                'model' => $response['model'],
                'agent_role' => $validated['agent_role'],
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function downloadArtifact(
        Request $request,
        WorkPlanTask $task,
        AgentTaskOutputValidator $outputValidator,
    ): StreamedResponse {
        $task = $this->findAtlasTaskForUser($request, $task);
        $artifact = $this->findAtlasArtifact($task, $outputValidator);

        return response()->streamDownload(
            function () use ($artifact): void {
                echo $this->decodeArtifactContent($artifact['content'], $artifact['media_type']);
            },
            basename($artifact['name']),
            [
                'Content-Type' => $artifact['media_type'],
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ],
        );
    }

    public function downloadArtifactArchive(
        Request $request,
        WorkPlanTask $task,
        AgentTaskOutputValidator $outputValidator,
    ): StreamedResponse {
        $task = $this->findAtlasTaskForUser($request, $task);
        $files = $this->findAtlasArtifactFiles($task, $outputValidator);
        $temporaryPath = tempnam(sys_get_temp_dir(), 'atlas-artifact-');

        if ($temporaryPath === false) {
            throw new RuntimeException('Unable to allocate a temporary artifact archive.');
        }

        try {
            $archive = new ZipArchive;

            if ($archive->open($temporaryPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                throw new RuntimeException('Unable to open the temporary artifact archive.');
            }

            foreach ($files as $file) {
                if (! $archive->addFromString(
                    $file['path'],
                    $this->decodeArtifactContent($file['content'], $file['media_type']),
                )) {
                    throw new RuntimeException('Unable to add an artifact file to the archive.');
                }
            }

            if (! $archive->close()) {
                throw new RuntimeException('Unable to finalize the artifact archive.');
            }
        } catch (Throwable $exception) {
            @unlink($temporaryPath);

            throw $exception;
        }

        return response()->streamDownload(
            static function () use ($temporaryPath): void {
                try {
                    readfile($temporaryPath);
                } finally {
                    @unlink($temporaryPath);
                }
            },
            'project-'.$task->work_plan_id.'-'.$task->task_key.'.zip',
            [
                'Content-Type' => 'application/zip',
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ],
        );
    }

    /**
     * @return array{name: string, path: string, media_type: string, content: string}
     */
    private function findAtlasArtifact(
        WorkPlanTask $task,
        AgentTaskOutputValidator $outputValidator,
        mixed $requestedPath = null,
    ): array {
        $files = $this->findAtlasArtifactFiles($task, $outputValidator);
        $path = is_string($requestedPath) && $requestedPath !== ''
            ? $requestedPath
            : $files[0]['path'];
        $artifact = collect($files)->firstWhere('path', $path);

        abort_unless(is_array($artifact), 404);

        return [
            'name' => $artifact['path'],
            'path' => $artifact['path'],
            'media_type' => $artifact['media_type'],
            'content' => $artifact['content'],
        ];
    }

    /**
     * @return list<array{path: string, media_type: string, content: string}>
     */
    private function findAtlasArtifactFiles(
        WorkPlanTask $task,
        AgentTaskOutputValidator $outputValidator,
    ): array {
        $task->loadMissing('workPlan.conversation');

        abort_unless($task->workPlan?->conversation?->agent_role === 'atlas', 404);

        $artifact = $task->artifact_payload;

        abort_unless(is_array($artifact), 404);

        $name = $artifact['name'] ?? null;
        $mediaType = $artifact['media_type'] ?? null;
        $content = $this->readArtifactContent($artifact);
        $relatedFiles = is_array($artifact['files'] ?? null) ? $artifact['files'] : [];
        $expectedArtifact = $outputValidator->expectedArtifactForTask($task);
        $primaryPath = is_string($name) && $expectedArtifact === null
            ? basename(str_replace('\\', '/', $name))
            : $name;

        abort_unless(
            is_string($name)
                && is_string($mediaType)
                && is_string($content)
                && is_string($primaryPath)
                && $this->isSafeArtifactPath($primaryPath)
                && preg_match('/\A[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*\z/i', $mediaType) === 1,
            404,
        );

        try {
            $outputValidator->validateArtifactContent($content, $mediaType, $primaryPath);
        } catch (ValidationException) {
            abort(404);
        }

        if ($expectedArtifact !== null) {
            try {
                $outputValidator->validate([
                    'summary' => $task->output_summary,
                    'evidence' => $task->result_payload['evidence'] ?? null,
                    'assumptions' => $task->result_payload['assumptions'] ?? null,
                    'artifact' => [
                        'name' => $name,
                        'media_type' => $mediaType,
                        'content' => $content,
                    ],
                    'files' => $relatedFiles,
                ], $expectedArtifact);
            } catch (ValidationException) {
                abort(404);
            }
        }

        $files = [[
            'path' => $primaryPath,
            'media_type' => $mediaType,
            'content' => $content,
        ]];

        foreach ($relatedFiles as $file) {
            abort_unless(
                is_array($file)
                    && is_string($file['path'] ?? null)
                    && $this->isSafeArtifactPath($file['path'])
                    && is_string($file['media_type'] ?? null)
                    && preg_match('/\A[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*\z/i', $file['media_type']) === 1
                    && is_string($file['content'] ?? null)
                    && ! in_array($file['path'], array_column($files, 'path'), true),
                404,
            );

            $files[] = [
                'path' => $file['path'],
                'media_type' => $file['media_type'],
                'content' => $file['content'],
            ];
        }

        return $files;
    }

    /**
     * @return Builder<WorkPlanTask>
     */
    private function atlasTasks(int $workspaceId): Builder
    {
        return WorkPlanTask::query()->whereHas(
            'workPlan.conversation',
            static fn (Builder $query): Builder => $query
                ->where('workspace_id', $workspaceId)
                ->where('agent_role', 'atlas'),
        );
    }

    private function findAtlasTaskForUser(Request $request, WorkPlanTask $task): WorkPlanTask
    {
        return $this->findAtlasTask($task->id, $this->workspaceFor($request)->id);
    }

    private function findAtlasTask(int $taskId, int $workspaceId): WorkPlanTask
    {
        return $this->atlasTasks($workspaceId)
            ->whereKey($taskId)
            ->firstOrFail();
    }

    private function isSafeArtifactPath(string $path): bool
    {
        if (preg_match('/\A[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*\z/', $path) !== 1) {
            return false;
        }

        foreach (explode('/', $path) as $segment) {
            if (in_array($segment, ['', '.', '..'], true)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Return artifact bytes in the representation expected by the validators and preview API.
     *
     * @param  array<string, mixed>  $artifact
     */
    private function readArtifactContent(array $artifact): ?string
    {
        $storagePath = $artifact['storage_path'] ?? null;

        if (is_string($storagePath)) {
            if (! $this->isPrivateArtifactPath($storagePath)) {
                return null;
            }

            $disk = Storage::disk('artifacts');

            if (! $disk->exists($storagePath)) {
                return null;
            }

            $content = $disk->get($storagePath);

            return is_string($content) ? base64_encode($content) : null;
        }

        return is_string($artifact['content'] ?? null)
            ? $artifact['content']
            : null;
    }

    private function isPrivateArtifactPath(string $path): bool
    {
        return str_starts_with($path, 'projects/artifacts/')
            && $this->isSafeArtifactPath($path);
    }

    private function decodeArtifactContent(string $content, string $mediaType): string
    {
        if (
            ! str_starts_with($mediaType, 'image/')
            && ! str_starts_with($mediaType, 'audio/')
            && ! str_starts_with($mediaType, 'video/')
            && $mediaType !== 'application/zip'
        ) {
            return $content;
        }

        if (preg_match('/\Adata:[^;,]+;base64,([\s\S]+)\z/i', trim($content), $matches) === 1) {
            $content = $matches[1];
        }

        $decodedContent = base64_decode(preg_replace('/\s/', '', $content), true);

        return $decodedContent === false ? $content : $decodedContent;
    }
}
