<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateAtlasReplyJob;
use App\Jobs\GenerateAtlasWorkPlanJob;
use App\Jobs\GenerateWorkPlanReportJob;
use App\Jobs\RunWorkPlanTaskJob;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\WorkPlan;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;
use App\Services\Ai\WorkPlanSchemaValidator;
use Illuminate\Support\Facades\Queue;

final class M4IntegrationFakeAiProvider extends FakeAiProvider
{
    public bool $failWorkPlanGeneration = false;

    /**
     * @param  array<string, mixed>  $options
     * @return array{content: string, model: string, raw: array<string, mixed>}
     */
    public function generate(string $prompt, array $options = []): array
    {
        $format = $options['format'] ?? null;

        if ($format !== 'json' && ! is_array($format)) {
            return parent::generate($prompt, $options);
        }

        if ($this->failWorkPlanGeneration) {
            throw new AiProviderException(
                'Simulated fake provider failure.',
                AiProviderException::PROVIDER_ERROR,
                model: 'fake',
            );
        }

        $content = json_encode([
            'objective' => 'Menyiapkan dokumen rencana untuk ditinjau.',
            'requirements' => ['Semua langkah hanya berupa usulan.'],
            'tasks' => [
                [
                    'id' => 'draft-document',
                    'title' => 'Siapkan usulan artifact dalam payload',
                    'assigned_role' => 'atlas',
                    'depends_on' => [],
                ],
            ],
            'expected_outputs' => ['work-plan.md'],
            'acceptance_criteria' => ['Artifact tetap berupa payload dan tidak menulis file.'],
        ], JSON_THROW_ON_ERROR);

        return [
            'content' => $content,
            'model' => 'fake',
            'raw' => ['response' => $content],
        ];
    }
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
});

it('approves the Atlas work plan and queues task execution without changing files', function () {
    Queue::fake();
    $provider = new M4IntegrationFakeAiProvider;
    app()->instance(AiProviderInterface::class, $provider);

    $generatedFile = base_path('tests/Feature/m4-generated-by-plan.php');
    expect(file_exists($generatedFile))->toBeFalse();

    $conversationResponse = $this->postJson('/atlas/conversations', [
        'title' => 'M4 integration acceptance',
    ])->assertCreated()
        ->assertJsonPath('data.agent_role', 'atlas');

    $conversationId = $conversationResponse->json('data.id');

    $pendingMessage = $this->postJson("/atlas/conversations/{$conversationId}/messages", [
        'content' => 'Siapkan work plan yang tidak mengeksekusi perubahan.',
    ])->assertStatus(202)
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasReplyJob::class, 1);
    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class), app(AgentRegistry::class));

    $history = $this->getJson("/atlas/conversations/{$conversationId}")
        ->assertOk()
        ->assertJsonCount(2, 'data.messages')
        ->assertJsonPath('data.messages.0.sender_type', 'director')
        ->assertJsonPath('data.messages.1.sender_type', 'agent');

    expect(Conversation::query()->findOrFail($conversationId)->messages)->toHaveCount(2)
        ->and(Message::query()->where('conversation_id', $conversationId)->count())->toBe(2)
        ->and($history->json('data.messages.0.content'))
        ->toBe('Siapkan work plan yang tidak mengeksekusi perubahan.');

    $workPlanResponse = $this->postJson(
        "/atlas/conversations/{$conversationId}/work-plans",
    )->assertStatus(202)
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasWorkPlanJob::class, 1);
    Queue::pushed(GenerateAtlasWorkPlanJob::class)
        ->first()
        ->handle(
            app(AiProviderInterface::class),
            app(WorkPlanSchemaValidator::class),
            app(AgentRegistry::class),
        );

    $this->getJson("/work-plans/{$workPlanResponse->json('data.id')}")
        ->assertOk()
        ->assertJsonPath('data.status', 'draft');

    $workPlanId = $workPlanResponse->json('data.id');
    $this->postJson("/work-plans/{$workPlanId}/approve")
        ->assertOk()
        ->assertJsonPath('data.status', 'approved');

    expect(WorkPlan::query()->findOrFail($workPlanId)->status)->toBe('approved')
        ->and(WorkPlan::query()->where('conversation_id', $conversationId)->count())->toBe(1)
        ->and(WorkPlan::query()->findOrFail($workPlanId)->tasks()->firstOrFail()->status)
        ->toBe('pending')
        ->and(file_exists($generatedFile))->toBeFalse();

    Queue::assertPushed(RunWorkPlanTaskJob::class, 1);
    Queue::assertNotPushed(GenerateWorkPlanReportJob::class);
});

it('returns a provider error and does not persist a work-plan draft', function () {
    Queue::fake();
    $provider = new M4IntegrationFakeAiProvider;
    $provider->failWorkPlanGeneration = true;
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = createWorkspaceConversation([
        'title' => 'M4 provider failure',
        'agent_role' => 'atlas',
    ]);

    expect($conversation->workPlans()->count())->toBe(0);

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

    $this->getJson("/work-plans/{$response->json('data.id')}")
        ->assertOk()
        ->assertJsonPath('data.status', 'failed')
        ->assertJsonPath('data.error_type', AiProviderException::PROVIDER_ERROR);

    expect($conversation->workPlans()->where('status', 'draft')->count())->toBe(0)
        ->and($conversation->workPlans()->where('status', 'failed')->count())->toBe(1)
        ->and(WorkPlan::query()->count())->toBe(1);
});
