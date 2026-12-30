<?php

namespace App\Http\Controllers;

use App\Jobs\GenerateOfficeAgentBehaviorJob;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Throwable;

class OfficeActivityController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $workspaceId = $this->workspaceFor($request)->id;
        $workPlan = WorkPlan::query()
            ->whereIn('status', ['approved', 'processing'])
            ->whereHas(
                'conversation',
                static fn (Builder $query): Builder => $query
                    ->where('workspace_id', $workspaceId)
                    ->where('agent_role', 'atlas'),
            )
            ->with([
                'tasks' => static fn (Relation $query) => $query
                    ->select([
                        'id',
                        'work_plan_id',
                        'task_key',
                        'title',
                        'assigned_agent',
                        'status',
                    ])
                    ->orderBy('id'),
            ])
            ->latest('id')
            ->first(['id', 'plan', 'status']);

        $activeRoles = array_values(array_filter(
            $workPlan?->tasks
                ->whereIn('status', ['pending', 'processing', 'blocked'])
                ->pluck('assigned_agent')
                ->all() ?? [],
            static fn (mixed $role): bool => is_string($role),
        ));

        $this->scheduleNextBehavior($workspaceId, $activeRoles);

        $agents = [];

        foreach (AgentRegistry::keys() as $agentRole) {
            $agents[$agentRole] = Cache::get($this->autonomyKey(
                $workspaceId,
                'latest:'.$agentRole,
            ));
        }

        return response()->json([
            'data' => [
                'work_plan' => $workPlan === null ? null : [
                    'id' => $workPlan->id,
                    'status' => $workPlan->status,
                    'objective' => $workPlan->plan['objective'] ?? null,
                    'tasks' => $workPlan->tasks->map(
                        /**
                         * @return array{
                         *     id: int,
                         *     task_key: string,
                         *     title: string,
                         *     assigned_agent: string,
                         *     status: string
                         * }
                         */
                        static fn (WorkPlanTask $task): array => [
                            'id' => $task->id,
                            'task_key' => $task->task_key,
                            'title' => $task->title,
                            'assigned_agent' => $task->assigned_agent,
                            'status' => $task->status,
                        ],
                    )->values(),
                ],
                'agents' => $agents,
            ],
        ]);
    }

    /**
     * @param  list<string>  $activeRoles
     */
    private function scheduleNextBehavior(int $workspaceId, array $activeRoles): void
    {
        $nextDispatchAt = Cache::get($this->autonomyKey($workspaceId, 'next-dispatch'), 0);

        if (\is_int($nextDispatchAt) && $nextDispatchAt > now()->timestamp) {
            return;
        }

        $roles = AgentRegistry::keys();
        $cursor = (int) Cache::get($this->autonomyKey($workspaceId, 'cursor'), 0);

        for ($offset = 0; $offset < \count($roles); $offset++) {
            $index = ($cursor + $offset) % \count($roles);
            $agentRole = $roles[$index];

            if (\in_array($agentRole, $activeRoles, true)) {
                continue;
            }

            $behavior = Cache::get($this->autonomyKey($workspaceId, 'latest:'.$agentRole));

            if (\is_array($behavior)
                && (int) ($behavior['created_at'] ?? 0) > now()->subSeconds(90)->timestamp) {
                continue;
            }

            $retryAfter = Cache::get($this->autonomyKey($workspaceId, 'error:'.$agentRole), 0);

            if (\is_int($retryAfter) && $retryAfter > now()->timestamp) {
                continue;
            }

            if (! Cache::add($this->autonomyKey($workspaceId, 'active'), $agentRole, 600)) {
                return;
            }

            Cache::put(
                $this->autonomyKey($workspaceId, 'cursor'),
                ($index + 1) % \count($roles),
            );
            Cache::put(
                $this->autonomyKey($workspaceId, 'next-dispatch'),
                now()->addSeconds(10)->timestamp,
                20,
            );

            try {
                GenerateOfficeAgentBehaviorJob::dispatch($agentRole, $workspaceId)->onQueue('office');
            } catch (Throwable $exception) {
                Cache::forget($this->autonomyKey($workspaceId, 'active'));

                throw $exception;
            }

            return;
        }
    }

    private function autonomyKey(int $workspaceId, string $key): string
    {
        return "office:autonomy:workspace:{$workspaceId}:{$key}";
    }
}
