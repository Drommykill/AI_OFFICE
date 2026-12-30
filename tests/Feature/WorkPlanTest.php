<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateAtlasWorkPlanJob;
use App\Jobs\GenerateWorkPlanReportJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Models\WorkPlan;
use App\Models\WorkPlanTask;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;
use App\Services\Ai\WorkPlanSchemaValidator;
use Illuminate\Support\Facades\Queue;
use Illuminate\Validation\ValidationException;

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
        'expected_outputs' => ['nova-brief.txt', 'atlas-summary.txt'],
        'acceptance_criteria' => ['Semua temuan memiliki sumber.'],
    ];
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
});

it('generates and stores a valid work plan as a draft', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation();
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
        ->and($provider->lastOptions['format']['type'])->toBe('object')
        ->and($provider->lastOptions['format']['additionalProperties'])->toBeFalse()
        ->and($provider->lastOptions['format']['properties']['tasks']['items']['additionalProperties'])
        ->toBeFalse()
        ->and($provider->lastOptions['format']['properties']['tasks']['items']['properties']['assigned_role']['enum'])
        ->toBe(AgentRegistry::keys())
        ->and($provider->lastOptions['system'])
        ->toBe(app(AgentRegistry::class)->get('atlas')['work_plan_system_prompt'])
        ->and($provider->lastOptions['model'])->toBe('qwen3:4b')
        ->and($provider->lastOptions['options']['num_predict'])->toBe(2048);

    $this->getJson("/atlas/conversations/{$conversation->id}/work-plans")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $workPlan->id);
});

it('limits work-plan generation requests per authenticated user', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation();

    for ($request = 1; $request <= 3; $request++) {
        $this->postJson("/atlas/conversations/{$conversation->id}/work-plans")
            ->assertAccepted();
    }

    $this->postJson("/atlas/conversations/{$conversation->id}/work-plans")
        ->assertTooManyRequests();
});

it('allows separate tasks to share a dependency but rejects duplicate dependencies within one task', function () {
    $validator = app(WorkPlanSchemaValidator::class);
    $payload = validWorkPlanPayload();
    $payload['tasks'][] = [
        'id' => 'design-review',
        'title' => 'Meninjau kebutuhan desain',
        'assigned_role' => 'pixel',
        'depends_on' => ['research'],
    ];
    $payload['expected_outputs'][] = 'design-review.txt';

    expect($validator->validate($payload))->toBe($payload);

    $payload['tasks'][2]['depends_on'] = ['research', 'research'];

    expect(fn () => $validator->validate($payload))
        ->toThrow(ValidationException::class);
});

it('rejects a work plan unless every task has exactly one expected output', function () {
    $validator = app(WorkPlanSchemaValidator::class);
    $payload = validWorkPlanPayload();
    $payload['expected_outputs'] = ['only-one-output.txt'];

    expect(fn () => $validator->validate($payload))
        ->toThrow(ValidationException::class);

    $payload = validWorkPlanPayload();
    $payload['expected_outputs'][0] = 'output voice-script.txt';

    expect(fn () => $validator->validate($payload))
        ->toThrow(ValidationException::class);
});

it('marks invalid JSON failed without storing a draft work plan', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation();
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
    $conversation = createWorkspaceConversation();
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
    $conversation = createWorkspaceConversation();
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
    $conversation = createWorkspaceConversation();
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

it('retries failed and blocked tasks without rerunning completed dependencies', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $plan = validWorkPlanPayload();
    $plan['tasks'][] = [
        'id' => 'final-review',
        'title' => 'Meninjau hasil akhir',
        'assigned_role' => 'sentinel',
        'depends_on' => ['summary'],
    ];
    $workPlan = $conversation->workPlans()->create([
        'plan' => $plan,
        'status' => 'failed',
        'error_type' => AiProviderException::INVALID_RESPONSE,
        'error_message' => 'Satu task gagal.',
    ]);

    $researchTask = $workPlan->tasks()->create([
        'task_key' => 'research',
        'title' => 'Mengumpulkan data pasar',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Riset tersedia.',
    ]);
    $summaryTask = $workPlan->tasks()->create([
        'task_key' => 'summary',
        'title' => 'Menyusun ringkasan',
        'assigned_agent' => 'atlas',
        'depends_on' => ['research'],
        'status' => 'failed',
        'error_type' => AiProviderException::INVALID_RESPONSE,
        'error_message' => 'Output tidak valid.',
    ]);
    $finalTask = $workPlan->tasks()->create([
        'task_key' => 'final-review',
        'title' => 'Meninjau hasil akhir',
        'assigned_agent' => 'sentinel',
        'depends_on' => ['summary'],
        'status' => 'blocked',
        'error_type' => 'dependency_failed',
        'error_message' => 'Menunggu task sebelumnya.',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/retry")
        ->assertStatus(202)
        ->assertJsonPath('data.status', 'approved');

    expect($workPlan->refresh()->status)->toBe('approved')
        ->and($workPlan->error_message)->toBeNull()
        ->and($researchTask->refresh()->status)->toBe('completed')
        ->and($summaryTask->refresh()->status)->toBe('pending')
        ->and($summaryTask->error_message)->toBeNull()
        ->and($finalTask->refresh()->status)->toBe('pending')
        ->and($finalTask->error_message)->toBeNull();

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    expect(Queue::pushed(RunWorkPlanTaskJob::class)->first()->taskId)
        ->toBe($summaryTask->id);
});

it('revalidates completed artifacts and retries invalid tasks with their dependents', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $plan = validWorkPlanPayload();
    $plan['expected_outputs'] = ['nova-brief.txt', 'index.html'];
    $workPlan = $conversation->workPlans()->create([
        'plan' => $plan,
        'status' => 'completed',
        'report' => 'Selesai.',
    ]);

    $researchTask = $workPlan->tasks()->create([
        'task_key' => 'research',
        'title' => 'Mengumpulkan data pasar',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Riset lengkap dan dapat ditinjau.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
        'artifact_payload' => [
            'name' => 'nova-brief.txt',
            'media_type' => 'text/plain',
            'content' => 'Ringkasan riset lengkap dengan temuan dan konteks yang dapat ditinjau oleh tim terkait.',
        ],
    ]);
    $summaryTask = $workPlan->tasks()->create([
        'task_key' => 'summary',
        'title' => 'Menyusun ringkasan',
        'assigned_agent' => 'atlas',
        'depends_on' => ['research'],
        'status' => 'completed',
        'output_summary' => 'Ringkasan selesai.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
        'artifact_payload' => [
            'name' => 'index.html',
            'media_type' => 'text/html',
            'content' => '<!doctype html><html><body><p>Kode akan disisipkan di sini.</p>'
                .str_repeat('x', 1900)
                .'</body></html>',
        ],
    ]);
    $finalTask = $workPlan->tasks()->create([
        'task_key' => 'final-review',
        'title' => 'Meninjau hasil akhir',
        'assigned_agent' => 'sentinel',
        'depends_on' => ['summary'],
        'status' => 'completed',
        'output_summary' => 'Review selesai.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/retry")
        ->assertStatus(202)
        ->assertJsonPath('data.status', 'approved');

    expect($workPlan->refresh()->report)->toBeNull()
        ->and($researchTask->refresh()->status)->toBe('completed')
        ->and($summaryTask->refresh()->status)->toBe('pending')
        ->and($summaryTask->artifact_payload)->toBeNull()
        ->and($finalTask->refresh()->status)->toBe('pending');

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    expect(Queue::pushed(RunWorkPlanTaskJob::class)->first()->taskId)
        ->toBe($summaryTask->id);
});

it('retries the final report when every task is complete but the report failed', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => null,
        'status' => 'failed',
        'error_type' => AiProviderException::INVALID_RESPONSE,
        'error_message' => 'Laporan akhir gagal.',
    ]);
    $workPlan->tasks()->create([
        'task_key' => 'completed-task',
        'title' => 'Task selesai',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Hasil tersedia.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/retry")
        ->assertAccepted()
        ->assertJsonPath('data.status', 'summarizing');

    expect($workPlan->refresh()->status)->toBe('summarizing');
    Queue::assertPushed(GenerateWorkPlanReportJob::class, 1);
    Queue::assertNotPushed(RunWorkPlanTaskJob::class);
});

it('revalidates completed dependencies before retrying a failed work plan', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $plan = validWorkPlanPayload();
    $plan['expected_outputs'] = ['nova-brief.txt', 'index.html'];
    $workPlan = $conversation->workPlans()->create([
        'plan' => $plan,
        'status' => 'failed',
        'error_message' => 'Task implementasi gagal.',
    ]);
    $researchTask = $workPlan->tasks()->create([
        'task_key' => 'research',
        'title' => 'Mengumpulkan data pasar',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'completed',
        'output_summary' => 'Riset selesai.',
        'result_payload' => ['evidence' => [], 'assumptions' => []],
        'artifact_payload' => [
            'name' => 'nova-brief.txt',
            'media_type' => 'text/plain',
            'content' => 'Work Plan untuk membuat aplikasi. '.str_repeat('rencana lama ', 10),
        ],
    ]);
    $summaryTask = $workPlan->tasks()->create([
        'task_key' => 'summary',
        'title' => 'Menyusun ringkasan',
        'assigned_agent' => 'atlas',
        'depends_on' => ['research'],
        'status' => 'failed',
        'error_message' => 'Task implementasi gagal.',
    ]);

    $this->postJson("/work-plans/{$workPlan->id}/retry")
        ->assertStatus(202)
        ->assertJsonPath('data.status', 'approved');

    expect($researchTask->refresh()->status)->toBe('pending')
        ->and($researchTask->artifact_payload)->toBeNull()
        ->and($summaryTask->refresh()->status)->toBe('pending');

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    expect(Queue::pushed(RunWorkPlanTaskJob::class)->first()->taskId)
        ->toBe($researchTask->id);
});

it('deletes an inactive Atlas work plan and cascades its task records', function () {
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => validWorkPlanPayload(),
        'status' => 'failed',
    ]);
    $task = $workPlan->tasks()->create([
        'task_key' => 'research',
        'title' => 'Mengumpulkan data pasar',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'failed',
    ]);

    $this->deleteJson("/work-plans/{$workPlan->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $workPlan->id);

    expect(WorkPlan::query()->find($workPlan->id))->toBeNull()
        ->and(WorkPlanTask::query()->whereKey($task->id)->exists())->toBeFalse();
});

it('prevents deleting an active work plan', function () {
    $conversation = createWorkspaceConversation(['agent_role' => 'atlas']);
    $workPlan = $conversation->workPlans()->create([
        'plan' => validWorkPlanPayload(),
        'status' => 'processing',
    ]);

    $this->deleteJson("/work-plans/{$workPlan->id}")
        ->assertStatus(409)
        ->assertJsonPath('message', 'Work plan yang sedang berjalan tidak dapat dihapus.');

    expect($workPlan->refresh()->status)->toBe('processing');
});

it('rejects a draft without executing its tasks', function () {
    $conversation = createWorkspaceConversation();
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
    $conversation = createWorkspaceConversation();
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
