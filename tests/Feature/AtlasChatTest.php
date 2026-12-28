<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateAtlasReplyJob;
use App\Jobs\GenerateConversationTitleJob;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;

final class CountingAtlasFakeProvider extends FakeAiProvider
{
    public int $calls = 0;

    public function generate(string $prompt, array $options = []): array
    {
        $this->calls++;

        return parent::generate($prompt, $options);
    }
}

final class ConversationTitleFakeProvider extends FakeAiProvider
{
    /**
     * @var array<string, mixed>|null
     */
    public ?array $optionsSeen = null;

    public function generate(string $prompt, array $options = []): array
    {
        $this->optionsSeen = $options;

        return [
            'content' => 'Absensi Sekolah Sederhana',
            'model' => is_string($options['model'] ?? null) ? $options['model'] : 'fake',
            'raw' => ['response' => 'Absensi Sekolah Sederhana'],
        ];
    }
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
});

it('creates and lists Atlas conversations with their messages in order', function () {
    expect(app(AiProviderInterface::class))->toBeInstanceOf(FakeAiProvider::class);

    $created = $this->postJson('/atlas/conversations', [
        'title' => 'Milestone planning',
    ])->assertCreated()
        ->assertJsonPath('data.agent_role', 'atlas')
        ->assertJsonPath('data.status', 'active');

    $conversationId = $created->json('data.id');
    $conversation = Conversation::query()->findOrFail($conversationId);

    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'First message',
    ]);

    $conversation->messages()->create([
        'sender_type' => 'agent',
        'agent_role' => 'atlas',
        'role' => 'assistant',
        'content' => 'Second message',
    ]);

    Conversation::query()->create([
        'agent_role' => 'researcher',
        'title' => 'Not Atlas',
    ]);

    $this->getJson('/atlas/conversations')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.messages.0.content', 'First message')
        ->assertJsonPath('data.0.messages.1.content', 'Second message');

    $this->getJson("/atlas/conversations/{$conversationId}")
        ->assertOk()
        ->assertJsonPath('data.messages.0.content', 'First message')
        ->assertJsonPath('data.messages.1.content', 'Second message');
});

it('stores a Director message and returns the persisted Atlas reply', function () {
    $provider = new CountingAtlasFakeProvider;
    app()->instance(AiProviderInterface::class, $provider);
    Queue::fake();

    $conversation = Conversation::query()->create(['title' => 'Percakapan 1']);

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Bantu saya menyusun rencana.'],
    )->assertStatus(202)
        ->assertJsonPath('data.sender_type', 'director')
        ->assertJsonPath('data.role', 'user')
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasReplyJob::class, 1);
    Queue::assertPushed(GenerateConversationTitleJob::class, 1);
    expect($conversation->refresh()->title_status)->toBe('pending');
    expect(Queue::pushed(GenerateAtlasReplyJob::class)->first()->connection)
        ->toBe('database');

    $this->getJson("/atlas/conversations/{$conversation->id}")
        ->assertOk()
        ->assertJsonPath('data.messages.0.status', 'pending');

    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class), app(AgentRegistry::class));
    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class), app(AgentRegistry::class));

    $pollResponse = $this->getJson(
        "/atlas/conversations/{$conversation->id}/messages/{$response->json('data.id')}",
    )->assertOk()
        ->assertJsonPath('data.message.status', 'completed')
        ->assertJsonPath('data.reply.sender_type', 'agent')
        ->assertJsonPath('data.reply.agent_role', 'atlas')
        ->assertJsonPath('data.reply.role', 'assistant')
        ->assertJsonPath('data.reply.content', 'Fake response: Bantu saya menyusun rencana.')
        ->assertJsonPath('data.reply.metadata.model', 'qwen3:4b');

    expect($conversation->messages()->orderBy('id')->get())->toHaveCount(2)
        ->and($provider->calls)->toBe(1)
        ->and(Message::query()->where('role', 'assistant')->firstOrFail()->metadata)
        ->toBe(['model' => 'qwen3:4b'])
        ->and($pollResponse->json('data.reply.content'))
        ->toBe('Fake response: Bantu saya menyusun rencana.');
});

it('uses Atlas AI to name a chat from its messages', function () {
    $conversation = Conversation::query()->create([
        'title' => 'Percakapan #12',
        'title_status' => 'pending',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Saya ingin membuat web absen sekolah sederhana.',
        'status' => 'completed',
    ]);
    $provider = new ConversationTitleFakeProvider;

    (new GenerateConversationTitleJob($conversation->id))
        ->handle($provider, app(AgentRegistry::class));

    expect($conversation->refresh()->title)->toBe('Absensi Sekolah Sederhana')
        ->and($conversation->title_status)->toBe('completed')
        ->and($provider->optionsSeen['model'])->toBe('qwen3:4b')
        ->and($provider->optionsSeen['system'])->toContain('satu judul singkat');
});

it('queues AI title generation for an existing generic conversation title', function () {
    Queue::fake();
    $conversation = Conversation::query()->create([
        'title' => 'Percakapan #4',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Bahas rencana operasional sekolah.',
    ]);

    $this->postJson("/atlas/conversations/{$conversation->id}/title")
        ->assertAccepted()
        ->assertJsonPath('data.title_status', 'pending');

    Queue::assertPushed(GenerateConversationTitleJob::class, 1);
});

it('retries AI title generation when a generic conversation title previously failed', function () {
    Queue::fake();
    $conversation = Conversation::query()->create([
        'title' => 'Percakapan #5',
        'title_status' => 'failed',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Bahas jadwal kegiatan sekolah.',
    ]);

    $this->postJson("/atlas/conversations/{$conversation->id}/title")
        ->assertAccepted()
        ->assertJsonPath('data.title_status', 'pending');

    expect($conversation->refresh()->title_status)->toBe('pending');
    Queue::assertPushed(GenerateConversationTitleJob::class, 1);
});

it('deletes only the selected Atlas chat and cascades its messages and work plans', function () {
    $conversation = Conversation::query()->create([
        'title' => 'Rencana sekolah',
        'agent_role' => 'atlas',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Mulai rencana.',
    ]);
    $workPlan = $conversation->workPlans()->create([
        'plan' => [
            'objective' => 'Rencana sekolah',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'draft',
    ]);
    $otherConversation = Conversation::query()->create([
        'title' => 'Percakapan lain',
        'agent_role' => 'atlas',
    ]);

    $this->deleteJson("/atlas/conversations/{$conversation->id}")
        ->assertOk()
        ->assertJsonPath('data.deleted', true);

    expect(Conversation::query()->find($conversation->id))->toBeNull()
        ->and(Message::query()->where('conversation_id', $conversation->id)->count())->toBe(0)
        ->and($workPlan->fresh())->toBeNull()
        ->and($otherConversation->fresh())->not->toBeNull();
});

it('returns a friendly error and logs when the AI provider fails', function () {
    Queue::fake();
    $this->app->instance(AiProviderInterface::class, new class extends FakeAiProvider
    {
        public function generate(string $prompt, array $options = []): array
        {
            throw new AiProviderException(
                'The local model is unavailable.',
                AiProviderException::CONNECTION_FAILED,
                model: 'qwen3:4b',
            );
        }
    });

    Log::spy();

    $conversation = Conversation::query()->create(['title' => 'Provider failure']);

    $pendingResponse = $this->postJson(
        "/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Coba lagi nanti.'],
    )->assertStatus(202)
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasReplyJob::class, 1);
    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class), app(AgentRegistry::class));

    $this->getJson(
        "/atlas/conversations/{$conversation->id}/messages/{$pendingResponse->json('data.id')}",
    )->assertOk()
        ->assertJsonPath('data.message.status', 'failed')
        ->assertJsonPath('data.message.error_type', AiProviderException::CONNECTION_FAILED)
        ->assertJsonPath('data.reply', null);

    expect($conversation->messages()->count())->toBe(1);
    Log::shouldHaveReceived('warning')
        ->once()
        ->withArgs(fn (string $message, array $context): bool => $message === 'Atlas chat job failed to generate a reply.'
            && $context['provider'] === 'fake'
            && $context['model'] === 'qwen3:4b'
            && $context['error_type'] === AiProviderException::CONNECTION_FAILED
            && $context['conversation_id'] === $conversation->id
            && ! array_key_exists('exception', $context));
});

it('validates message content before saving it', function () {
    $conversation = Conversation::query()->create(['title' => 'Validation']);

    $this->postJson("/atlas/conversations/{$conversation->id}/messages", [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('content');

    $this->postJson("/atlas/conversations/{$conversation->id}/messages", [
        'content' => str_repeat('x', 4001),
    ])->assertUnprocessable()
        ->assertJsonValidationErrors('content');

    expect($conversation->messages()->count())->toBe(0);
});
