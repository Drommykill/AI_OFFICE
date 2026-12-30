<?php

use App\Contracts\AiProviderInterface;
use App\Jobs\GenerateOfficeAgentBehaviorJob;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;

it('returns only the active Atlas work plan and task fields needed by the office', function () {
    Cache::flush();
    Queue::fake();
    $conversation = createWorkspaceConversation();
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Menyusun ringkasan riset pasar.',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'processing',
    ]);

    WorkPlanTask::query()->create([
        'work_plan_id' => $workPlan->id,
        'task_key' => 'research',
        'title' => 'Mengumpulkan data pasar',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'processing',
        'output_summary' => 'Internal result not exposed here.',
    ]);

    $this->getJson('/office/activity')
        ->assertOk()
        ->assertJsonPath('data.work_plan.id', $workPlan->id)
        ->assertJsonPath('data.work_plan.objective', 'Menyusun ringkasan riset pasar.')
        ->assertJsonPath('data.work_plan.tasks.0.assigned_agent', 'nova')
        ->assertJsonPath('data.work_plan.tasks.0.status', 'processing')
        ->assertJsonMissingPath('data.work_plan.tasks.0.output_summary')
        ->assertJsonMissingPath('data.work_plan.tasks.0.result_payload');

    Queue::assertPushedOn('office', GenerateOfficeAgentBehaviorJob::class);
});

it('returns no office activity when no Atlas work plan is active', function () {
    Cache::flush();
    Queue::fake();
    $conversation = createWorkspaceConversation();
    $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'draft',
    ]);
    $otherConversation = createWorkspaceConversation([
        'agent_role' => 'nova',
    ]);
    $otherConversation->workPlans()->create([
        'plan' => null,
        'status' => 'processing',
    ]);

    $this->getJson('/office/activity')
        ->assertOk()
        ->assertJsonPath('data.work_plan', null)
        ->assertJsonPath('data.agents.atlas', null);

    Queue::assertPushedOn('office', GenerateOfficeAgentBehaviorJob::class);
});

it('uses Grace model and a timeout long enough for a validated office action', function () {
    Cache::flush();
    $provider = new class implements AiProviderInterface
    {
        public array $optionsSeen = [];

        public function generate(string $prompt, array $options = []): array
        {
            $this->optionsSeen = $options;

            return [
                'content' => '{"destination":"meeting","partner":"nova","speech":"Saya ingin berdiskusi sebentar."}',
                'model' => 'qwen3:1.7b',
                'raw' => [],
            ];
        }
    };

    $workspaceId = auth()->user()->workspace()->firstOrFail()->id;
    $job = new GenerateOfficeAgentBehaviorJob('grace', $workspaceId);
    $job->handle(
        $provider,
        app(AgentRegistry::class),
    );

    expect(Cache::get("office:autonomy:workspace:{$workspaceId}:latest:grace"))
        ->toMatchArray([
            'destination' => 'meeting',
            'partner' => 'nova',
            'speech' => 'Saya ingin berdiskusi sebentar.',
        ])
        ->and($provider->optionsSeen['model'])->toBe('gemma3:1b')
        ->and($provider->optionsSeen['options']['num_predict'])->toBe(96)
        ->and($provider->optionsSeen['timeout'])->toBe(120)
        ->and($job->timeout)->toBeGreaterThan($provider->optionsSeen['timeout']);
});

it('does not save invalid AI-generated office actions', function () {
    Cache::flush();
    $provider = new class implements AiProviderInterface
    {
        public function generate(string $prompt, array $options = []): array
        {
            return [
                'content' => '{"destination":"outside","speech":"Saya keluar."}',
                'model' => 'qwen3:1.7b',
                'raw' => [],
            ];
        }
    };

    $workspaceId = auth()->user()->workspace()->firstOrFail()->id;

    (new GenerateOfficeAgentBehaviorJob('nova', $workspaceId))->handle(
        $provider,
        app(AgentRegistry::class),
    );

    expect(Cache::get("office:autonomy:workspace:{$workspaceId}:latest:nova"))->toBeNull()
        ->and(Cache::has("office:autonomy:workspace:{$workspaceId}:error:nova"))->toBeTrue();
});
