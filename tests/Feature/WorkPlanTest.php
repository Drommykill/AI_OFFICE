<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateAtlasWorkPlanJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Models\Conversation;
use App\Models\WorkPlan;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;
use App\Services\Ai\WorkPlanSchemaValidator;
use Illuminate\Support\Facades\Queue;

final class WorkPlanResponseFakeProvider extends FakeAiProvider
{
    /**
     * @var array<string, mixed>
     */
    public array $lastOptions = [];

    public int $generationCount = 0;

    public function __construct(private readonly string $responseContent) {}

    /**
     * @param  array<string, mixed>  $options
     * @return array{content: string, model: string, raw: array<string, mixed>}
     */
    public function generate(string $prompt, array $options = []): array
    {
        $this->generationCount++;
        $this->lastOptions = $options;

        return [
            'content' => $this->responseContent,
            'model' => 'fake',
            'raw' => ['response' => $this->responseContent],
        ];
    }
}

function bindWorkPlanResponse(string $responseContent): WorkPlanResponseFakeProvider
{
    $provider = new WorkPlanResponseFakeProvider($responseContent);
    app()->instance(AiProviderInterface::class, $provider);

    return $provider;
}

function validWorkPlanPayload(): array
{
    return [
        'objective' => 'Menyusun ringkasan riset pasar.',
        'requirements' => ['Gunakan sumber yang dapat diverifikasi.'],
        'tasks' => [
            [
                'id' => 'research',
                'title' => 'Mengumpulkan data pasar',
                'assigned_role' => 'nova',
                'depends_on' => [],
            ],
            [
                'id' => 'summary',
                'title' => 'Menyusun ringkasan',
                'assigned_role' => 'atlas',
                'depends_on' => ['research'],
            ],
        ],
        'expected_outputs' => ['Ringkasan riset pasar.'],
        'acceptance_criteria' => ['Semua temuan memiliki sumber.'],
    ];
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
});

it('generates and stores a valid work plan as a draft', function () {
    Queue::fake();
    $conversation = Conversation::query()->create();
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Tolong siapkan ringkasan riset pasar.',
    ]);

    $payload = validWorkPlanPayload();
    $provider = bindWorkPlanResponse(json_encode($payload, JSON_THROW_ON_ERROR));

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/work-plans",
    )->assertStatus(202)
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasWorkPlanJob::class, 1);
    $this->getJson("/atlas/conversations/{$conversation->id}/work-plans")
        ->assertOk()
        ->assertJsonPath('data.0.status', 'pending');

    Queue::pushed(GenerateAtlasWorkPlanJob::class)
        ->first()
        ->handle(
            app(AiProviderInterface::class),
            app(WorkPlanSchemaValidator::class),
            app(AgentRegistry::class),
        );
    Queue::pushed(GenerateAtlasWorkPlanJob::class)
        ->first()
        ->handle(
            app(AiProviderInterface::class),
            app(WorkPlanSchemaValidator::class),
            app(AgentRegistry::class),
        );

    $workPlan = WorkPlan::query()->findOrFail($response->json('data.id'));

    expect($workPlan->conversation->is($conversation))->toBeTrue()
        ->and($workPlan->plan)->toBe($payload)
        ->and($workPlan->status)->toBe('draft')
        ->and($provider->generationCount)->toBe(1)
        ->and($provider->lastOptions['format'])->toBe('json')
        ->and($provider->lastOptions['system'])
        ->toBe(app(AgentRegistry::class)->get('atlas')['work_plan_system_prompt'])
        ->and($provider->lastOptions['model'])->toBe('qwen3:4b');

    $this->getJson("/atlas/conversations/{$conversation->id}/work-plans")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $workPlan->id);
});

it('marks invalid JSON failed without storing a draft work plan', function () {
    Queue::fake();
    $conversation = Conversation::query()->create();
    bindWorkPlanResponse('not JSON');

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/work-plans",
    )->assertStatus(202)
        ->assertJsonPath('data.status', 'pending');

    Queue::pushed(GenerateAtlasWorkPlanJob::class)
        ->first()
        ->handle(
            app(AiProviderInterface::class),
            app(WorkPlanSchemaValidator::class),
            app(AgentRegistry::class),
        );

    $workPlan = $conversation->workPlans()->findOrFail($response->json('data.id'));
    expect($workPlan->status)->toBe('failed')
        ->and($workPlan->error_type)->toBe(AiProviderException::INVALID_JSON)
        ->and($workPlan->plan)->toBeNull();
});

it('rejects a work plan with an unsupported assigned role', function () {
    Queue::fake();
    $conversation = Conversation::query()->create();
    $payload = validWorkPlanPayload();
    $payload['tasks'][0]['assigned_role'] = 'developer';
    bindWorkPlanResponse(json_encode($payload, JSON_THROW_ON_ERROR));

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/work-plans",
    )->assertStatus(202);

    Queue::pushed(GenerateAtlasWorkPlanJob::class)
        ->first()
        ->handle(
            app(AiProviderInterface::class),
            app(WorkPlanSchemaValidator::class),
            app(AgentRegistry::class),
        );

    $workPlan = $conversation->workPlans()->findOrFail($response->json('data.id'));
    expect($workPlan->status)->toBe('failed')
        ->and($workPlan->error_type)->toBe(AiProviderException::INVALID_RESPONSE)
        ->and($workPlan->plan)->toBeNull();
});

it('rejects missing references, self dependencies, and dependency cycles', function () {
    Queue::fake();
    $conversation = Conversation::query()->create();
    $validPayload = validWorkPlanPayload();

    $missingReference = $validPayload;
    $missingReference['tasks'][0]['depends_on'] = ['unknown'];

    $selfDependency = $validPayload;
    $selfDependency['tasks'][0]['depends_on'] = ['research'];

    $cycle = $validPayload;
    $cycle['tasks'][0]['depends_on'] = ['summary'];

    foreach ([$missingReference, $selfDependency, $cycle] as $payload) {
        bindWorkPlanResponse(json_encode($payload, JSON_THROW_ON_ERROR));

        $response = $this->postJson(
            "/atlas/conversations/{$conversation->id}/work-plans",
        )->assertStatus(202);

        Queue::pushed(GenerateAtlasWorkPlanJob::class)
            ->last()
            ->handle(
                app(AiProviderInterface::class),
                app(WorkPlanSchemaValidator::class),
                app(AgentRegistry::class),
            );

        expect(WorkPlan::query()->findOrFail($response->json('data.id'))->status)
            ->toBe('failed');
    }

    expect($conversation->workPlans()->where('status', 'draft')->count())->toBe(0);
});

it('approves a draft and queues only its ready tasks', function () {
    Queue::fake();
    $conversation = Conversation::query()->create();
    $workPlan = $conversation->workPlans()->create([
        'plan' => validWorkPlanPayload(),
        'status' => 'draft',
    ]);

    $response = $this->postJson("/work-plans/{$workPlan->id}/approve")
        ->assertOk()
        ->assertJsonPath('data.status', 'approved');

    expect($response->json('data.approved_at'))->not->toBeNull()
        ->and($workPlan->refresh()->status)->toBe('approved')
        ->and($workPlan->approved_at)->not->toBeNull()
        ->and($workPlan->tasks()->count())->toBe(2)
        ->and($workPlan->tasks()->where('assigned_agent', 'nova')->firstOrFail()->status)
        ->toBe('pending')
        ->and($conversation->messages()->count())->toBe(0);

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    expect(Queue::pushed(RunWorkPlanTaskJob::class)->first()->taskId)
        ->toBe($workPlan->tasks()->where('task_key', 'research')->firstOrFail()->id);
});

it('rejects a draft without executing its tasks', function () {
    $conversation = Conversation::query()->create();
    $workPlan = $conversation->workPlans()->create([
        'plan' => validWorkPlanPayload(),
        'status' => 'draft',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/reject")
        ->assertOk()
        ->assertJsonPath('data.status', 'rejected')
        ->assertJsonPath('data.approved_at', null);

    expect($workPlan->refresh()->status)->toBe('rejected')
        ->and($workPlan->approved_at)->toBeNull()
        ->and($conversation->messages()->count())->toBe(0);
});

it('returns a structured provider error without storing an invalid plan', function () {
    Queue::fake();
    $conversation = Conversation::query()->create();
    $this->app->instance(AiProviderInterface::class, new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            throw new AiProviderException(
                'The local model is unavailable.',
                AiProviderException::MODEL_NOT_FOUND,
                statusCode: 404,
                model: 'qwen3:4b',
            );
        }
    });

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/work-plans",
    )->assertStatus(202);

    Queue::pushed(GenerateAtlasWorkPlanJob::class)
        ->first()
        ->handle(
            app(AiProviderInterface::class),
            app(WorkPlanSchemaValidator::class),
            app(AgentRegistry::class),
        );

    $workPlan = $conversation->workPlans()->findOrFail($response->json('data.id'));
    expect($workPlan->status)->toBe('failed')
        ->and($workPlan->error_type)->toBe(AiProviderException::MODEL_NOT_FOUND)
        ->and($workPlan->plan)->toBeNull();
});
