<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\WorkPlan;
use App\Services\Ai\FakeAiProvider;

final class M4IntegrationFakeAiProvider extends FakeAiProvider
{
    public bool $failWorkPlanGeneration = false;

    /**
     * @param  array<string, mixed>  $options
     * @return array{content: string, model: string, raw: array<string, mixed>}
     */
    public function generate(string $prompt, array $options = []): array
    {
        if (($options['format'] ?? null) !== 'json') {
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
                    'title' => 'Usulkan pembuatan file tests/Feature/m4-generated-by-plan.php',
                    'assigned_role' => 'atlas',
                    'depends_on' => [],
                ],
            ],
            'expected_outputs' => ['Work plan yang disetujui.'],
            'acceptance_criteria' => ['Tidak ada file yang dibuat saat plan disetujui.'],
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

it('completes the Atlas conversation and work-plan approval flow without executing plan tasks', function () {
    $provider = new M4IntegrationFakeAiProvider;
    app()->instance(AiProviderInterface::class, $provider);

    $generatedFile = base_path('tests/Feature/m4-generated-by-plan.php');
    expect(file_exists($generatedFile))->toBeFalse();

    $conversationResponse = $this->postJson('/api/atlas/conversations', [
        'title' => 'M4 integration acceptance',
    ])->assertCreated()
        ->assertJsonPath('data.agent_role', 'atlas');

    $conversationId = $conversationResponse->json('data.id');

    $this->postJson("/api/atlas/conversations/{$conversationId}/messages", [
        'content' => 'Siapkan work plan yang tidak mengeksekusi perubahan.',
    ])->assertOk()
        ->assertJsonPath(
            'data.atlas_message.content',
            'Fake response: Siapkan work plan yang tidak mengeksekusi perubahan.',
        );

    $history = $this->getJson("/api/atlas/conversations/{$conversationId}")
        ->assertOk()
        ->assertJsonCount(2, 'data.messages')
        ->assertJsonPath('data.messages.0.sender_type', 'director')
        ->assertJsonPath('data.messages.1.sender_type', 'agent');

    expect(Conversation::query()->findOrFail($conversationId)->messages)->toHaveCount(2)
        ->and(Message::query()->where('conversation_id', $conversationId)->count())->toBe(2)
        ->and($history->json('data.messages.0.content'))
        ->toBe('Siapkan work plan yang tidak mengeksekusi perubahan.');

    $workPlanResponse = $this->postJson(
        "/api/atlas/conversations/{$conversationId}/work-plans",
    )->assertCreated()
        ->assertJsonPath('data.status', 'draft');

    $workPlanId = $workPlanResponse->json('data.id');
    $this->postJson("/api/work-plans/{$workPlanId}/approve")
        ->assertOk()
        ->assertJsonPath('data.status', 'approved');

    expect(WorkPlan::query()->findOrFail($workPlanId)->status)->toBe('approved')
        ->and(WorkPlan::query()->where('conversation_id', $conversationId)->count())->toBe(1)
        ->and(file_exists($generatedFile))->toBeFalse();
});

it('returns a provider error and does not persist a work-plan draft', function () {
    $provider = new M4IntegrationFakeAiProvider;
    $provider->failWorkPlanGeneration = true;
    app()->instance(AiProviderInterface::class, $provider);

    $conversation = Conversation::query()->create([
        'title' => 'M4 provider failure',
        'agent_role' => 'atlas',
    ]);

    expect($conversation->workPlans()->count())->toBe(0);

    $this->postJson(
        "/api/atlas/conversations/{$conversation->id}/work-plans",
    )->assertStatus(502)
        ->assertJsonPath('error_type', AiProviderException::PROVIDER_ERROR)
        ->assertJsonPath(
            'message',
            'Atlas tidak dapat menghubungi penyedia AI saat ini. Silakan coba lagi.',
        );

    expect($conversation->workPlans()->count())->toBe(0)
        ->and(WorkPlan::query()->count())->toBe(0);
});
