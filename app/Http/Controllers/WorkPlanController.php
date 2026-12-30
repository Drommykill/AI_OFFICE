<?php

namespace App\Http\Controllers;

use App\Exceptions\AiProviderException;
use App\Jobs\GenerateAtlasWorkPlanJob;
use App\Jobs\GenerateWorkPlanReportJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Models\Conversation;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentTaskOutputValidator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class WorkPlanController extends Controller
{
    public function index(Request $request, Conversation $conversation): JsonResponse
    {
        $conversation = $this->workspaceFor($request)->conversations()
            ->whereKey($conversation->getKey())
            ->where('agent_role', 'atlas')
            ->firstOrFail();
        $this->ensureAtlasConversation($conversation);

        return response()->json([
            'data' => $conversation->workPlans()->with('tasks')->latest('id')->get(),
        ]);
    }

    public function show(Request $request, WorkPlan $workPlan): JsonResponse
    {
        $workPlan = $this->findAtlasWorkPlan($request, $workPlan);

        return response()->json([
            'data' => $workPlan->load('tasks'),
        ]);
    }

    public function store(Request $request, Conversation $conversation): JsonResponse
    {
        $workspace = $this->workspaceFor($request);
        $conversation = $workspace->conversations()
            ->whereKey($conversation->getKey())
            ->where('agent_role', 'atlas')
            ->firstOrFail();
        $this->ensureAtlasConversation($conversation);

        $workPlan = DB::transaction(function () use ($conversation, $workspace): WorkPlan {
            $conversation = $workspace->conversations()
                ->whereKey($conversation->getKey())
                ->where('agent_role', 'atlas')
                ->lockForUpdate()
                ->firstOrFail();
            $workPlan = $conversation->workPlans()->create([
                'plan' => null,
                'status' => 'pending',
            ]);

            GenerateAtlasWorkPlanJob::dispatch($workPlan->getKey())
                ->onConnection('database')
                ->afterCommit();

            return $workPlan;
        });

        return response()->json(['data' => $workPlan->load('tasks')], 202);
    }

    public function approve(Request $request, WorkPlan $workPlan): JsonResponse
    {
        $workspaceId = $this->workspaceFor($request)->id;

        /** @var array{work_plan: WorkPlan, ready_task_ids: list<int>}|null $approval */
        $approval = DB::transaction(function () use ($workPlan, $workspaceId): ?array {
            $workPlan = $this->atlasWorkPlans($workspaceId)
                ->whereKey($workPlan->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($workPlan->status !== 'draft' || ! is_array($workPlan->plan)) {
                return null;
            }

            $workPlan->update([
                'status' => 'approved',
                'approved_at' => now(),
                'error_type' => null,
                'error_message' => null,
            ]);

            $readyTaskIds = [];

            foreach ($workPlan->plan['tasks'] as $taskDefinition) {
                $task = $workPlan->tasks()->create([
                    'task_key' => $taskDefinition['id'],
                    'title' => $taskDefinition['title'],
                    'assigned_agent' => $taskDefinition['assigned_role'],
                    'depends_on' => $taskDefinition['depends_on'],
                    'status' => 'pending',
                ]);

                if ($taskDefinition['depends_on'] === []) {
                    $readyTaskIds[] = $task->id;
                }
            }

            return [
                'work_plan' => $workPlan->load('tasks'),
                'ready_task_ids' => $readyTaskIds,
            ];
        });

        if ($approval === null) {
            return $this->invalidTransition();
        }

        foreach ($approval['ready_task_ids'] as $taskId) {
            RunWorkPlanTaskJob::dispatch($taskId)->onConnection('database');
        }

        return response()->json([
            'data' => $approval['work_plan'],
        ]);
    }

    public function reject(Request $request, WorkPlan $workPlan): JsonResponse
    {
        $workspaceId = $this->workspaceFor($request)->id;
        $rejectedWorkPlan = DB::transaction(function () use ($workPlan, $workspaceId): ?WorkPlan {
            $workPlan = $this->atlasWorkPlans($workspaceId)
                ->whereKey($workPlan->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($workPlan->status !== 'draft') {
                return null;
            }

            $workPlan->update([
                'status' => 'rejected',
                'approved_at' => null,
            ]);

            return $workPlan->refresh();
        });

        if ($rejectedWorkPlan === null) {
            return $this->invalidTransition();
        }

        return response()->json([
            'data' => $rejectedWorkPlan,
        ]);
    }

    public function retry(
        Request $request,
        WorkPlan $workPlan,
        AgentTaskOutputValidator $outputValidator,
    ): JsonResponse {
        $workspaceId = $this->workspaceFor($request)->id;

        /** @var array{work_plan: WorkPlan, ready_task_ids: list<int>, report_only: bool}|null $retry */
        $retry = DB::transaction(function () use ($workPlan, $outputValidator, $workspaceId): ?array {
            $workPlan = $this->atlasWorkPlans($workspaceId)
                ->whereKey($workPlan->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($workPlan->status, ['failed', 'completed'], true)) {
                return null;
            }

            $tasks = $workPlan->tasks()->lockForUpdate()->get();

            $invalidTaskKeys = [];

            foreach ($tasks as $task) {
                if ($task->status !== 'completed') {
                    continue;
                }

                $expectedArtifact = $outputValidator->expectedArtifactForTask($task);

                if ($expectedArtifact === null) {
                    continue;
                }

                try {
                    $artifact = $task->artifact_payload;
                    $outputValidator->validate([
                        'summary' => $task->output_summary,
                        'evidence' => $task->result_payload['evidence'] ?? null,
                        'assumptions' => $task->result_payload['assumptions'] ?? null,
                        'artifact' => is_array($artifact)
                            ? array_intersect_key($artifact, array_flip(['name', 'media_type', 'content']))
                            : $artifact,
                        'files' => is_array($artifact['files'] ?? null) ? $artifact['files'] : [],
                    ], $expectedArtifact);
                } catch (ValidationException) {
                    $invalidTaskKeys[] = $task->task_key;
                }
            }

            if ($invalidTaskKeys !== []) {
                $tasksToRerun = array_fill_keys($invalidTaskKeys, true);
                $foundDependentTask = true;

                while ($foundDependentTask) {
                    $foundDependentTask = false;

                    foreach ($tasks as $task) {
                        if (isset($tasksToRerun[$task->task_key])) {
                            continue;
                        }

                        foreach ($task->depends_on as $dependencyKey) {
                            if (isset($tasksToRerun[$dependencyKey])) {
                                $tasksToRerun[$task->task_key] = true;
                                $foundDependentTask = true;

                                break;
                            }
                        }
                    }
                }

                foreach ($tasks as $task) {
                    if (! isset($tasksToRerun[$task->task_key])) {
                        continue;
                    }

                    $taskFailedValidation = in_array($task->task_key, $invalidTaskKeys, true);
                    $task->update([
                        'status' => $taskFailedValidation ? 'failed' : 'blocked',
                        'error_type' => $taskFailedValidation
                            ? AiProviderException::INVALID_RESPONSE
                            : 'dependency_failed',
                        'error_message' => $taskFailedValidation
                            ? 'Artifact tidak memenuhi kontrak deliverable dan perlu dibuat ulang.'
                            : 'Dijalankan ulang karena artifact prasyarat sedang diperbaiki.',
                        'processing_at' => null,
                    ]);
                }

                $workPlan->update([
                    'status' => 'failed',
                    'report' => null,
                    'error_type' => AiProviderException::INVALID_RESPONSE,
                    'error_message' => 'Satu atau beberapa artifact perlu dihasilkan ulang.',
                    'processing_at' => null,
                ]);

                $tasks = $workPlan->tasks()->lockForUpdate()->get();
            }

            $retryableTasks = $tasks->whereIn('status', ['failed', 'blocked']);

            if ($retryableTasks->isEmpty()) {
                if (
                    $workPlan->status === 'failed'
                    && $tasks->isNotEmpty()
                    && $tasks->every(static fn (WorkPlanTask $task): bool => $task->status === 'completed')
                ) {
                    $workPlan->update([
                        'status' => 'summarizing',
                        'report' => null,
                        'error_type' => null,
                        'error_message' => null,
                        'processing_at' => now(),
                    ]);

                    return [
                        'work_plan' => $workPlan->load('tasks'),
                        'ready_task_ids' => [],
                        'report_only' => true,
                    ];
                }

                return null;
            }

            $readyTaskIds = $retryableTasks
                ->filter(static function (WorkPlanTask $candidate) use ($tasks): bool {
                    foreach ($candidate->depends_on as $dependencyKey) {
                        if ($tasks->firstWhere('task_key', $dependencyKey)?->status !== 'completed') {
                            return false;
                        }
                    }

                    return true;
                })
                ->map(static fn (WorkPlanTask $task): int => $task->id)
                ->values()
                ->all();

            if ($readyTaskIds === []) {
                return null;
            }

            $workPlan->tasks()
                ->whereIn('status', ['failed', 'blocked'])
                ->update([
                    'status' => 'pending',
                    'output_summary' => null,
                    'result_payload' => null,
                    'artifact_payload' => null,
                    'error_type' => null,
                    'error_message' => null,
                    'processing_at' => null,
                ]);

            $workPlan->update([
                'status' => 'approved',
                'error_type' => null,
                'error_message' => null,
                'processing_at' => null,
            ]);

            return [
                'work_plan' => $workPlan->load('tasks'),
                'ready_task_ids' => $readyTaskIds,
                'report_only' => false,
            ];
        });

        if ($retry === null) {
            return response()->json([
                'message' => 'Work plan ini tidak memiliki task gagal yang siap dicoba ulang.',
                'errors' => [
                    'status' => ['Hanya work plan gagal dengan task yang dapat dilanjutkan yang bisa dicoba ulang.'],
                ],
            ], 409);
        }

        if ($retry['report_only']) {
            GenerateWorkPlanReportJob::dispatch($retry['work_plan']->getKey())->onConnection('database');
        } else {
            foreach ($retry['ready_task_ids'] as $taskId) {
                RunWorkPlanTaskJob::dispatch($taskId)->onConnection('database');
            }
        }

        return response()->json([
            'data' => $retry['work_plan'],
        ], 202);
    }

    public function destroy(Request $request, WorkPlan $workPlan): JsonResponse
    {
        $workspaceId = $this->workspaceFor($request)->id;
        $deletedWorkPlanId = DB::transaction(function () use ($workPlan, $workspaceId): ?int {
            $workPlan = $this->atlasWorkPlans($workspaceId)
                ->whereKey($workPlan->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($workPlan->status, ['draft', 'completed', 'rejected', 'failed'], true)) {
                return null;
            }

            $id = $workPlan->getKey();
            $workPlan->delete();

            return $id;
        });

        if ($deletedWorkPlanId === null) {
            return response()->json([
                'message' => 'Work plan yang sedang berjalan tidak dapat dihapus.',
            ], 409);
        }

        $storageDirectory = "projects/artifacts/{$deletedWorkPlanId}";
        $disk = Storage::disk('artifacts');

        if (! $disk->deleteDirectory($storageDirectory)) {
            Log::warning('Failed to remove private artifacts for a deleted work plan.', [
                'work_plan_id' => $deletedWorkPlanId,
                'storage_directory' => $storageDirectory,
            ]);
        }

        return response()->json([
            'data' => ['id' => $deletedWorkPlanId],
        ]);
    }

    /**
     * @return Builder<WorkPlan>
     */
    private function atlasWorkPlans(int $workspaceId): Builder
    {
        return WorkPlan::query()->whereHas(
            'conversation',
            static fn (Builder $query): Builder => $query
                ->where('workspace_id', $workspaceId)
                ->where('agent_role', 'atlas'),
        );
    }

    private function findAtlasWorkPlan(Request $request, WorkPlan $workPlan): WorkPlan
    {
        return $this->atlasWorkPlans($this->workspaceFor($request)->id)
            ->whereKey($workPlan->getKey())
            ->firstOrFail();
    }

    private function ensureAtlasConversation(Conversation $conversation): void
    {
        abort_unless($conversation->agent_role === 'atlas', 404);
    }

    private function invalidTransition(): JsonResponse
    {
        return response()->json([
            'message' => 'Hanya work plan berstatus draft yang dapat disetujui atau ditolak.',
            'errors' => [
                'status' => ['Transisi status work plan tidak valid.'],
            ],
        ], 409);
    }
}
