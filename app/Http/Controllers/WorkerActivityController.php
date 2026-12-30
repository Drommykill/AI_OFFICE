<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class WorkerActivityController extends Controller
{
    public function __invoke(Request $request, AgentRegistry $agentRegistry): JsonResponse
    {
        $workspaceId = $this->workspaceFor($request)->id;
        $agents = $agentRegistry->all();
        $activeMessages = Message::query()
            ->with('conversation:id,agent_role')
            ->whereHas(
                'conversation',
                static fn (Builder $query): Builder => $query->where('workspace_id', $workspaceId),
            )
            ->where('sender_type', 'director')
            ->whereIn('status', ['pending', 'processing'])
            ->oldest('id')
            ->limit(300)
            ->get([
                'id',
                'conversation_id',
                'status',
                'created_at',
                'processing_at',
                'error_type',
            ]);
        $messagesByRole = [];

        foreach ($activeMessages as $message) {
            $role = $message->conversation?->agent_role;

            if (is_string($role) && isset($agents[$role])) {
                $messagesByRole[$role] ??= $message;
            }
        }

        $chatDurations = [];
        $lastReplyDurations = [];
        $latestMessages = [];
        $recentMessages = Message::query()
            ->with([
                'conversation:id,agent_role',
                'reply:id,in_reply_to_message_id,created_at',
            ])
            ->whereHas(
                'conversation',
                static fn (Builder $query): Builder => $query->where('workspace_id', $workspaceId),
            )
            ->where('sender_type', 'director')
            ->latest('id')
            ->limit(200)
            ->get([
                'id',
                'conversation_id',
                'status',
                'metadata',
                'error_type',
                'created_at',
            ]);

        foreach ($recentMessages as $message) {
            $role = $message->conversation?->agent_role;

            if (! is_string($role) || ! isset($agents[$role])) {
                continue;
            }

            $latestMessages[$role] ??= $message;
            $duration = $message->metadata['generation_seconds'] ?? null;

            if ($message->status === 'completed' && is_numeric($duration)) {
                $chatDurations[$role][] = (int) $duration;
            }

            if ($message->status !== 'completed' || $message->reply === null) {
                continue;
            }

            if (is_numeric($duration)) {
                $lastReplyDurations[$role] ??= [
                    'seconds' => (int) $duration,
                    'kind' => 'ai',
                ];
            } elseif (
                $message->created_at instanceof CarbonInterface
                && $message->reply->created_at instanceof CarbonInterface
            ) {
                $lastReplyDurations[$role] ??= [
                    'seconds' => max(
                        0,
                        $message->reply->created_at->getTimestamp() - $message->created_at->getTimestamp(),
                    ),
                    'kind' => 'end_to_end',
                ];
            }
        }

        $pendingTitles = Conversation::query()
            ->where('workspace_id', $workspaceId)
            ->whereIn('title_status', ['pending', 'processing'])
            ->oldest('id')
            ->limit(100)
            ->get(['id', 'agent_role', 'title_status', 'created_at', 'updated_at']);
        $titlesByRole = [];

        foreach ($pendingTitles as $conversation) {
            if (
                isset($agents[$conversation->agent_role])
                && (
                    ! isset($titlesByRole[$conversation->agent_role])
                    || $conversation->title_status === 'processing'
                )
            ) {
                $titlesByRole[$conversation->agent_role] = $conversation;
            }
        }

        /** @var \Illuminate\Database\Eloquent\Collection<int, WorkPlan> $workPlans */
        $workPlans = WorkPlan::query()
            ->whereHas(
                'conversation',
                static fn (Builder $query): Builder => $query->where('workspace_id', $workspaceId),
            )
            ->with([
                'conversation:id,agent_role',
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
                        'error_type',
                        'error_message',
                        'processing_at',
                        'created_at',
                        'updated_at',
                    ])
                    ->orderBy('id'),
            ])
            ->latest('id')
            ->limit(8)
            ->get([
                'id',
                'conversation_id',
                'plan',
                'status',
                'approved_at',
                'processing_at',
                'created_at',
                'updated_at',
            ]);
        $activeWork = [];
        $taskDurations = [];

        foreach ($workPlans as $workPlan) {
            foreach ($workPlan->tasks as $task) {
                $duration = $task->result_payload['generation_seconds'] ?? null;

                if ($task->status === 'completed' && is_numeric($duration)) {
                    $taskDurations[$task->assigned_agent][] = (int) $duration;
                }

                if (
                    ! in_array($workPlan->status, ['approved', 'processing', 'summarizing', 'reporting'], true)
                    || ! in_array($task->status, ['pending', 'processing', 'blocked'], true)
                    || ! isset($agents[$task->assigned_agent])
                ) {
                    continue;
                }

                $activeWork[$task->assigned_agent] ??= [
                    'work_plan' => $workPlan,
                    'task' => $task,
                ];
            }

            if (
                in_array($workPlan->status, ['pending', 'processing'], true)
                && $workPlan->tasks->isEmpty()
                && $workPlan->conversation?->agent_role === 'atlas'
            ) {
                $activeWork['atlas'] ??= [
                    'work_plan' => $workPlan,
                    'task' => null,
                    'status' => $workPlan->status === 'pending' ? 'queued' : 'working',
                    'focus' => $workPlan->status === 'pending'
                        ? 'Menunggu penyusunan work plan'
                        : 'Menyusun work plan',
                ];
            }

            if (
                in_array($workPlan->status, ['summarizing', 'reporting'], true)
                && $workPlan->conversation?->agent_role === 'atlas'
            ) {
                $activeWork['atlas'] ??= [
                    'work_plan' => $workPlan,
                    'task' => null,
                    'status' => 'working',
                    'focus' => 'Menyiapkan laporan work plan',
                ];
            }
        }

        $workers = [];

        foreach ($agents as $role => $agent) {
            $activeMessage = $messagesByRole[$role] ?? null;
            $titleConversation = $titlesByRole[$role] ?? null;
            $work = $activeWork[$role] ?? null;
            $latestMessage = $latestMessages[$role] ?? null;
            $status = 'idle';
            $focus = null;
            $startedAt = null;
            $queuedAt = null;
            $queue = null;
            $etaSeconds = null;
            $etaBasis = null;
            $errorType = null;

            if ($work !== null) {
                /** @var WorkPlan $workPlan */
                $workPlan = $work['work_plan'];
                /** @var WorkPlanTask|null $task */
                $task = $work['task'];

                if ($task !== null) {
                    $focus = $task->title;
                    $startedAt = $task->processing_at;
                    $queue = 'default';
                    $status = match ($task->status) {
                        'processing' => 'working',
                        'blocked' => 'blocked',
                        default => $this->taskIsReady($task, $workPlan->tasks)
                            ? 'queued'
                            : 'waiting',
                    };
                    $queuedAt = $status === 'queued' ? $task->updated_at : null;
                    $durationHistory = $taskDurations[$role] ?? [];
                    $defaultEstimate = 120;
                } else {
                    $focus = $work['focus'] ?? 'Menyiapkan laporan work plan';
                    $startedAt = $workPlan->processing_at;
                    $queue = 'default';
                    $status = $work['status'] ?? 'working';
                    $queuedAt = $status === 'queued' ? $workPlan->updated_at : null;
                    $durationHistory = $taskDurations[$role] ?? [];
                    $defaultEstimate = 120;
                }
            } elseif ($activeMessage !== null) {
                $status = $activeMessage->status === 'processing' ? 'thinking' : 'queued';
                $focus = $activeMessage->status === 'processing'
                    ? 'Membalas pesan Director'
                    : 'Menunggu balasan chat';
                $startedAt = $activeMessage->processing_at;
                $queuedAt = $activeMessage->status === 'pending'
                    ? $activeMessage->created_at
                    : null;
                $queue = 'chat';
                $durationHistory = $chatDurations[$role] ?? [];
                $defaultEstimate = 45;
                $errorType = $activeMessage->error_type;
            } elseif ($titleConversation !== null) {
                $status = $titleConversation->title_status === 'processing'
                    ? 'thinking'
                    : 'queued';
                $focus = $titleConversation->title_status === 'processing'
                    ? 'Menyusun judul percakapan'
                    : 'Menunggu judul percakapan';
                $queue = 'default';
                $startedAt = $titleConversation->title_status === 'processing'
                    ? $titleConversation->updated_at
                    : null;
                $queuedAt = $titleConversation->title_status === 'pending'
                    ? $titleConversation->updated_at
                    : null;
                $durationHistory = [];
                $defaultEstimate = 30;
            } else {
                $durationHistory = [];
                $defaultEstimate = 45;

                if ($latestMessage?->status === 'failed') {
                    $status = 'failed';
                    $errorType = $latestMessage->error_type;
                    $focus = 'Balasan terakhir gagal';
                }

                $failedTask = $workPlans
                    ->flatMap(static fn (WorkPlan $workPlan): Collection => $workPlan->tasks)
                    ->first(fn (WorkPlanTask $task): bool => $task->assigned_agent === $role
                        && $task->status === 'failed');

                if ($failedTask !== null) {
                    $status = 'failed';
                    $focus = $failedTask->title;
                    $errorType = $failedTask->error_type;
                }
            }

            $elapsedSeconds = $startedAt instanceof CarbonInterface
                ? max(0, now()->getTimestamp() - $startedAt->getTimestamp())
                : null;
            $queueWaitSeconds = $queuedAt instanceof CarbonInterface
                ? max(0, now()->getTimestamp() - $queuedAt->getTimestamp())
                : null;
            $averageSeconds = $durationHistory === []
                ? $defaultEstimate
                : (int) ceil(array_sum($durationHistory) / count($durationHistory));

            if (in_array($status, ['thinking', 'working'], true)) {
                $etaSeconds = max(0, $averageSeconds - ($elapsedSeconds ?? 0));
                $etaBasis = $durationHistory === [] ? 'baseline' : 'history';
            }

            $workers[$role] = [
                'role' => $role,
                'name' => $agent['name'],
                'model' => $agent['model'],
                'status' => $status,
                'focus' => $focus,
                'queue' => $queue,
                'started_at' => $startedAt?->toIso8601String(),
                'elapsed_seconds' => $elapsedSeconds,
                'queue_wait_seconds' => $queueWaitSeconds,
                'eta_seconds' => $etaSeconds,
                'eta_basis' => $etaBasis,
                'last_reply_duration_seconds' => $lastReplyDurations[$role]['seconds'] ?? null,
                'last_reply_duration_kind' => $lastReplyDurations[$role]['kind'] ?? null,
                'error_type' => $errorType,
            ];
        }

        $formattedWorkPlans = [];

        foreach ($workPlans as $workPlan) {

            $formattedWorkPlans[] = $this->formatWorkPlan($workPlan);
        }

        return response()->json([
            'data' => [
                'workers' => $workers,
                'work_plans' => $formattedWorkPlans,
                'updated_at' => now()->toIso8601String(),
            ],
        ]);
    }

    /**
     * @param  Collection<int, WorkPlanTask>  $tasks
     */
    private function taskIsReady(WorkPlanTask $task, Collection $tasks): bool
    {
        if ($task->depends_on === []) {
            return true;
        }

        foreach ($task->depends_on as $dependencyKey) {
            if ($tasks->firstWhere('task_key', $dependencyKey)?->status !== 'completed') {
                return false;
            }
        }

        return true;
    }

    /**
     * @return array{
     *     id: int,
     *     objective: string,
     *     status: string,
     *     progress: array{completed: int, total: int},
     *     tasks: list<array{
     *         id: int,
     *         title: string,
     *         assigned_agent: string,
     *         status: string,
     *         summary: string|null,
     *         duration_seconds: int|null,
     *         duration_kind: 'ai'|'end_to_end'|null,
     *         error_message: string|null,
     *         files: list<string>
     *     }>
     * }
     */
    private function formatWorkPlan(WorkPlan $workPlan): array
    {
        $tasks = $workPlan->tasks->map(static function (WorkPlanTask $task): array {
            $artifact = $task->artifact_payload ?? [];
            $files = [];

            if (is_string($artifact['name'] ?? null)) {
                $files[] = $artifact['name'];
            }

            foreach ($artifact['files'] ?? [] as $file) {
                if (is_array($file) && is_string($file['path'] ?? null)) {
                    $files[] = $file['path'];
                }
            }

            $duration = $task->result_payload['generation_seconds'] ?? null;
            $durationKind = null;

            if (is_numeric($duration)) {
                $duration = (int) $duration;
                $durationKind = 'ai';
            } elseif (
                $task->status === 'completed'
                && $task->created_at instanceof CarbonInterface
                && $task->updated_at instanceof CarbonInterface
            ) {
                $duration = max(
                    0,
                    $task->updated_at->getTimestamp() - $task->created_at->getTimestamp(),
                );
                $durationKind = 'end_to_end';
            } else {
                $duration = null;
            }

            return [
                'id' => $task->id,
                'title' => $task->title,
                'assigned_agent' => $task->assigned_agent,
                'status' => $task->status,
                'summary' => $task->output_summary === null
                    ? null
                    : Str::limit(Str::squish($task->output_summary), 220),
                'duration_seconds' => $duration,
                'duration_kind' => $durationKind,
                'error_message' => $task->status === 'failed'
                    ? $task->error_message
                    : null,
                'files' => array_values(array_unique($files)),
            ];
        });
        $objective = $workPlan->plan['objective'] ?? null;

        return [
            'id' => $workPlan->id,
            'objective' => is_string($objective) ? $objective : 'Work plan #'.$workPlan->id,
            'status' => $workPlan->status,
            'progress' => [
                'completed' => $workPlan->tasks->where('status', 'completed')->count(),
                'total' => $workPlan->tasks->count(),
            ],
            'tasks' => array_values($tasks->all()),
        ];
    }
}
