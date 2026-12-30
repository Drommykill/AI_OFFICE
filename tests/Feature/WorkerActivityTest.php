<?php

use App\Models\User;
use App\Models\WorkPlanTask;
use Illuminate\Support\Facades\DB;

it('distinguishes a queued conversation title from an AI reply in progress', function () {
    $conversation = createWorkspaceConversation([
        'title' => 'Percakapan 17',
        'title_status' => 'pending',
        'agent_role' => 'atlas',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Pesan sudah selesai dibalas.',
        'status' => 'completed',
    ]);

    $response = $this->getJson('/worker-activity')
        ->assertOk()
        ->assertJsonCount(7, 'data.workers')
        ->assertJsonPath('data.workers.atlas.status', 'queued')
        ->assertJsonPath('data.workers.atlas.focus', 'Menunggu judul percakapan')
        ->assertJsonPath('data.workers.atlas.started_at', null)
        ->assertJsonPath('data.workers.atlas.eta_seconds', null);

    expect($response->json('data.workers.atlas.queue_wait_seconds'))->toBeInt();
});

it('does not expose global queue counts on a workspace activity response', function () {
    $userB = User::factory()->create();
    $workspaceB = $userB->provisionWorkspace();

    DB::table('jobs')->insert([
        'queue' => 'workspace-'.$workspaceB->id,
        'payload' => json_encode(['workspace_id' => $workspaceB->id], JSON_THROW_ON_ERROR),
        'attempts' => 0,
        'reserved_at' => null,
        'available_at' => now()->timestamp,
        'created_at' => now()->timestamp,
    ]);

    $this->getJson('/worker-activity')
        ->assertOk()
        ->assertJsonMissingPath('data.queues')
        ->assertDontSee('workspace-'.$workspaceB->id);
});

it('shows a queued Atlas work-plan generation separately from active thinking', function () {
    $conversation = createWorkspaceConversation([
        'title' => 'Rencana baru',
        'agent_role' => 'atlas',
    ]);
    $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'pending',
    ]);

    $this->getJson('/worker-activity')
        ->assertOk()
        ->assertJsonPath('data.workers.atlas.status', 'queued')
        ->assertJsonPath('data.workers.atlas.focus', 'Menunggu penyusunan work plan')
        ->assertJsonPath('data.workers.atlas.eta_seconds', null);
});

it('shows completed task durations and file names without exposing artifact contents', function () {
    $conversation = createWorkspaceConversation([
        'title' => 'Laporan operasional',
        'title_status' => 'completed',
        'agent_role' => 'atlas',
    ]);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Membuat laporan operasional.',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'completed',
    ]);

    WorkPlanTask::query()->create([
        'work_plan_id' => $workPlan->id,
        'task_key' => 'report',
        'title' => 'Menyusun laporan',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Laporan selesai dan siap ditinjau.',
        'result_payload' => [
            'evidence' => [],
            'assumptions' => [],
            'model' => 'qwen3:1.7b',
            'generation_seconds' => 27,
        ],
        'artifact_payload' => [
            'name' => 'laporan.html',
            'media_type' => 'text/html',
            'content' => '<h1>Konten privat artifact</h1>',
            'files' => [
                [
                    'path' => 'assets/laporan.css',
                    'media_type' => 'text/css',
                    'content' => 'body { color: green; }',
                ],
            ],
        ],
    ]);

    $this->getJson('/worker-activity')
        ->assertOk()
        ->assertJsonPath('data.work_plans.0.objective', 'Membuat laporan operasional.')
        ->assertJsonPath('data.work_plans.0.progress.completed', 1)
        ->assertJsonPath('data.work_plans.0.tasks.0.duration_seconds', 27)
        ->assertJsonPath('data.work_plans.0.tasks.0.files.0', 'laporan.html')
        ->assertJsonPath('data.work_plans.0.tasks.0.files.1', 'assets/laporan.css')
        ->assertJsonMissingPath('data.work_plans.0.tasks.0.artifact_payload')
        ->assertDontSee('Konten privat artifact');
});

it('shows an honest end-to-end duration for completed legacy tasks and replies', function () {
    $conversation = createWorkspaceConversation([
        'title' => 'Percakapan lama',
        'title_status' => 'completed',
        'agent_role' => 'atlas',
    ]);
    $message = $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Pesan lama.',
        'status' => 'completed',
    ]);
    DB::table('messages')
        ->where('id', $message->id)
        ->update([
            'created_at' => now()->subMinutes(8),
            'updated_at' => now(),
        ]);
    $message->reply()->create([
        'conversation_id' => $conversation->id,
        'sender_type' => 'agent',
        'agent_role' => 'atlas',
        'role' => 'assistant',
        'content' => 'Balasan lama.',
        'status' => 'completed',
    ]);

    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Task lama',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'completed',
    ]);
    $legacyTask = WorkPlanTask::query()->create([
        'work_plan_id' => $workPlan->id,
        'task_key' => 'legacy',
        'title' => 'Task lama tanpa durasi tersimpan',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Task selesai.',
    ]);
    DB::table('work_plan_tasks')
        ->where('id', $legacyTask->id)
        ->update([
            'created_at' => now()->subMinutes(8),
            'updated_at' => now(),
        ]);

    $response = $this->getJson('/worker-activity')->assertOk();

    expect($response->json('data.workers.atlas.last_reply_duration_kind'))
        ->toBe('end_to_end')
        ->and($response->json('data.workers.atlas.last_reply_duration_seconds'))
        ->toBeGreaterThanOrEqual(480)
        ->and($response->json('data.work_plans.0.tasks.0.duration_kind'))
        ->toBe('end_to_end')
        ->and($response->json('data.work_plans.0.tasks.0.duration_seconds'))
        ->toBeGreaterThanOrEqual(480);
});
