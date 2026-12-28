<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateWorkPlanReportJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Models\Conversation;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\AgentTaskOutputValidator;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Support\Facades\Queue;

final class OrchestrationFakeAiProvider extends FakeAiProvider
{
    /**
     * @var list<array<string, mixed>>
     */
    public array $optionsSeen = [];

    public function generate(string $prompt, array $options = []): array
    {
        $this->optionsSeen[] = $options;
        $model = is_string($options['model'] ?? null) ? $options['model'] : 'fake';

        if (($options['format'] ?? null) === 'json') {
            $content = json_encode([
                'summary' => 'Task selesai dengan hasil yang dapat ditinjau.',
                'evidence' => ['Bukti lokal yang tersedia.'],
                'assumptions' => ['Data eksternal tidak digunakan.'],
                'artifact' => [
                    'name' => 'ringkasan.txt',
                    'media_type' => 'text/plain',
                    'content' => 'Artifact disimpan sebagai payload.',
                ],
            ], JSON_THROW_ON_ERROR);
        } else {
            $content = 'Laporan Atlas: seluruh task selesai dan artifact tersedia sebagai payload.';
        }

        return [
            'content' => $content,
            'model' => $model,
            'raw' => ['response' => $content],
        ];
    }
}

function orchestrationPlanPayload(): array
{
    return [
        'objective' => 'Menyusun ringkasan hasil riset.',
        'requirements' => ['Gunakan hasil task dan nyatakan asumsi.'],
        'tasks' => [
            [
                'id' => 'research',
                'title' => 'Kumpulkan bukti lokal',
                'assigned_role' => 'nova',
                'depends_on' => [],
            ],
            [
                'id' => 'technical-review',
                'title' => 'Tinjau implikasi teknis',
                'assigned_role' => 'cipher',
                'depends_on' => ['research'],
            ],
        ],
        'expected_outputs' => ['Ringkasan dan artifact payload.'],
        'acceptance_criteria' => ['Task selesai dan hasil tercatat.'],
    ];
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
    Queue::fake();
});

it('executes Atlas plan tasks through Nova and Cipher, stores artifacts, and reports to the Director', function () {
    $provider = new OrchestrationFakeAiProvider;
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = Conversation::query()->create(['title' => 'Orchestration']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")
        ->assertOk()
        ->assertJsonPath('data.status', 'approved')
        ->assertJsonCount(2, 'data.tasks');

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    $firstTaskJob = Queue::pushed(RunWorkPlanTaskJob::class)->first();
    $firstTaskJob->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );

    $novaTask = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();
    $cipherTask = $workPlan->tasks()->where('assigned_agent', 'cipher')->firstOrFail();

    expect($novaTask->refresh()->status)->toBe('completed')
        ->and($novaTask->output_summary)->toBe('Task selesai dengan hasil yang dapat ditinjau.')
        ->and($novaTask->artifact_payload['name'])->toBe('ringkasan.txt')
        ->and($novaTask->result_payload['evidence'])->toBe(['Bukti lokal yang tersedia.'])
        ->and($cipherTask->refresh()->status)->toBe('pending');

    Queue::assertPushed(RunWorkPlanTaskJob::class, 2);
    $dependentTaskJob = Queue::pushed(RunWorkPlanTaskJob::class)->last();
    $dependentTaskJob->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );
    $firstTaskJob->handle(
        $provider,
        app(AgentRegistry::class),
        app(AgentTaskOutputValidator::class),
    );

    expect($cipherTask->refresh()->status)->toBe('completed')
        ->and(Queue::pushed(RunWorkPlanTaskJob::class))->toHaveCount(2)
        ->and($workPlan->refresh()->status)->toBe('summarizing');

    Queue::assertPushed(GenerateWorkPlanReportJob::class, 1);
    Queue::pushed(GenerateWorkPlanReportJob::class)
        ->first()
        ->handle($provider, app(AgentRegistry::class));

    expect($workPlan->refresh()->status)->toBe('completed')
        ->and($workPlan->report)->toContain('Laporan Atlas')
        ->and($workPlan->tasks()->where('status', 'completed')->count())->toBe(2)
        ->and($provider->optionsSeen)->toHaveCount(3)
        ->and($provider->optionsSeen[0]['model'])->toBe('qwen3:4b')
        ->and($provider->optionsSeen[1]['model'])->toBe('qwen3:4b')
        ->and($provider->optionsSeen[2]['model'])->toBe('qwen3:4b')
        ->and($provider->optionsSeen[1]['system'])->toContain('local-first');
});

it('records provider failures explicitly on the task and work plan', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            throw new AiProviderException(
                'Ollama is offline.',
                AiProviderException::CONNECTION_FAILED,
                model: 'qwen3:4b',
            );
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = Conversation::query()->create();
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")->assertOk();
    $task = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();

    Queue::pushed(RunWorkPlanTaskJob::class)
        ->first()
        ->handle(
            $provider,
            app(AgentRegistry::class),
            app(AgentTaskOutputValidator::class),
        );

    expect($task->refresh()->status)->toBe('failed')
        ->and($task->error_type)->toBe(AiProviderException::CONNECTION_FAILED)
        ->and($task->error_message)->toContain('Tidak dapat terhubung ke Ollama')
        ->and($workPlan->refresh()->status)->toBe('failed')
        ->and($workPlan->error_type)->toBe(AiProviderException::CONNECTION_FAILED)
        ->and($workPlan->error_message)->not->toBeEmpty()
        ->and($workPlan->tasks()->where('status', 'blocked')->count())->toBe(1);
});

it('marks a task failed when its structured JSON output is invalid', function () {
    $provider = new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            return [
                'content' => 'not JSON',
                'model' => 'qwen3:4b',
                'raw' => ['response' => 'not JSON'],
            ];
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = Conversation::query()->create();
    $workPlan = $conversation->workPlans()->create([
        'plan' => orchestrationPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/approve")->assertOk();
    $task = $workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail();

    Queue::pushed(RunWorkPlanTaskJob::class)
        ->first()
        ->handle(
            $provider,
            app(AgentRegistry::class),
            app(AgentTaskOutputValidator::class),
        );

    expect($task->refresh()->status)->toBe('failed')
        ->and($task->error_type)->toBe(AiProviderException::INVALID_JSON)
        ->and($task->error_message)->toContain('JSON task yang tidak valid')
        ->and($workPlan->refresh()->status)->toBe('failed')
        ->and($task->artifact_payload)->toBeNull();
});

it('keeps queue visibility beyond the worst-case AI job execution time', function () {
    $job = new RunWorkPlanTaskJob(1);

    expect(config('queue.connections.database.retry_after'))
        ->toBeGreaterThan($job->timeout * $job->tries + max($job->backoff));
});
