<?php

namespace App\Http\Controllers;

use App\Jobs\GenerateAtlasWorkPlanJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Models\Conversation;
use App\Models\WorkPlan;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class WorkPlanController extends Controller
{
    public function index(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        return response()->json([
            'data' => $conversation->workPlans()->with('tasks')->latest('id')->get(),
        ]);
    }

    public function show(WorkPlan $workPlan): JsonResponse
    {
        abort_unless($workPlan->conversation?->agent_role === 'atlas', 404);

        return response()->json([
            'data' => $workPlan->load('tasks'),
        ]);
    }

    public function store(Conversation $conversation): JsonResponse
    {
        $this->ensureAtlasConversation($conversation);

        $workPlan = DB::transaction(function () use ($conversation): WorkPlan {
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

    public function approve(WorkPlan $workPlan): JsonResponse
    {
        /** @var array{work_plan: WorkPlan, ready_task_ids: list<int>}|null $approval */
        $approval = DB::transaction(function () use ($workPlan): ?array {
            $workPlan = WorkPlan::query()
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

    public function reject(WorkPlan $workPlan): JsonResponse
    {
        if ($workPlan->status !== 'draft') {
            return $this->invalidTransition();
        }

        $workPlan->update([
            'status' => 'rejected',
            'approved_at' => null,
        ]);

        return response()->json([
            'data' => $workPlan->refresh(),
        ]);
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
