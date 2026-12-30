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

final class RecordingAgentFakeProvider extends FakeAiProvider
{
    public ?string $promptSeen = null;

    /**
     * @var array<string, mixed>|null
     */
    public ?array $optionsSeen = null;

    public function generate(string $prompt, array $options = []): array
    {
        $this->promptSeen = $prompt;
        $this->optionsSeen = $options;

        return parent::generate($prompt, $options);
    }
}

final class ConversationTitleFakeProvider extends FakeAiProvider
{
    public ?string $promptSeen = null;

    public ?string $titleStatusAtGeneration = null;

    /**
     * @var array<string, mixed>|null
     */
    public ?array $optionsSeen = null;

    public function generate(string $prompt, array $options = []): array
    {
        $this->promptSeen = $prompt;
        $this->optionsSeen = $options;
        $this->titleStatusAtGeneration = Conversation::query()->value('title_status');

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

    createWorkspaceConversation([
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

    $conversation = createWorkspaceConversation(['title' => 'Percakapan 1']);

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Bantu saya menyusun rencana.'],
    )->assertStatus(202)
        ->assertJsonPath('data.sender_type', 'director')
        ->assertJsonPath('data.role', 'user')
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasReplyJob::class, 1);
    Queue::assertPushedOn('chat', GenerateAtlasReplyJob::class);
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
        ->and(Message::query()->where('role', 'user')->firstOrFail()->metadata['generation_seconds'])
        ->toBeInt()
        ->and($pollResponse->json('data.reply.content'))
        ->toBe('Fake response: Bantu saya menyusun rencana.');
});

it('limits Atlas message generation requests per authenticated user', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation();

    for ($request = 1; $request <= 10; $request++) {
        $this->postJson(
            "/atlas/conversations/{$conversation->id}/messages",
            ['content' => "Pesan uji {$request}."],
        )->assertAccepted();
    }

    $this->postJson(
        "/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Permintaan di atas batas.'],
    )->assertTooManyRequests();
});

it('creates, lists, sends, and polls a conversation for its selected agent', function () {
    $provider = new RecordingAgentFakeProvider;
    app()->instance(AiProviderInterface::class, $provider);
    Queue::fake();

    $created = $this->postJson('/atlas/conversations', [
        'agent_role' => 'nova',
    ])->assertCreated()
        ->assertJsonPath('data.agent_role', 'nova');

    $conversation = Conversation::query()->findOrFail($created->json('data.id'));
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'nova',
        'role' => 'user',
        'content' => 'Kita sedang merancang aplikasi kantor virtual.',
        'status' => 'completed',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'agent',
        'agent_role' => 'nova',
        'role' => 'assistant',
        'content' => 'Private reasoning should not be repeated.</think> Saya akan membandingkan pendekatan arsitektur.',
        'status' => 'completed',
    ]);

    $this->getJson('/atlas/conversations?agent_role=nova')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.agent_role', 'nova')
        ->assertJsonPath('data.0.messages.1.content', 'Saya akan membandingkan pendekatan arsitektur.');

    $this->getJson('/atlas/conversations')
        ->assertOk()
        ->assertJsonCount(0, 'data');

    $message = $this->postJson(
        "/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Apa opsi paling sederhana?'],
    )->assertStatus(202)
        ->assertJsonPath('data.agent_role', 'nova');

    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class), app(AgentRegistry::class));

    $this->getJson(
        "/atlas/conversations/{$conversation->id}/messages/{$message->json('data.id')}",
    )->assertOk()
        ->assertJsonPath('data.reply.agent_role', 'nova')
        ->assertJsonPath('data.reply.metadata.model', 'qwen3:1.7b');

    expect($provider->optionsSeen['model'])->toBe('qwen3:1.7b')
        ->and($provider->optionsSeen['options']['num_predict'])->toBe(384)
        ->and($provider->optionsSeen['timeout'])->toBe(60)
        ->and($provider->promptSeen)->toContain('Kita sedang merancang aplikasi kantor virtual.')
        ->and($provider->promptSeen)->toContain('Saya akan membandingkan pendekatan arsitektur.')
        ->and($provider->promptSeen)->not->toContain('Private reasoning')
        ->and($provider->promptSeen)->toContain('Apa opsi paling sederhana?');
});

it('uses Atlas AI to name a chat from its messages', function () {
    $conversation = createWorkspaceConversation([
        'title' => 'Percakapan #12',
        'title_status' => 'pending',
        'agent_role' => 'nova',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'nova',
        'role' => 'user',
        'content' => 'Saya ingin membuat web absen sekolah sederhana.',
        'status' => 'completed',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'agent',
        'agent_role' => 'nova',
        'role' => 'assistant',
        'content' => '<think>Private title context.</think> Saran struktur absensi.',
        'status' => 'completed',
    ]);
    $provider = new ConversationTitleFakeProvider;

    (new GenerateConversationTitleJob($conversation->id))
        ->handle($provider, app(AgentRegistry::class));

    expect($conversation->refresh()->title)->toBe('Absensi Sekolah Sederhana')
        ->and($conversation->title_status)->toBe('completed')
        ->and($provider->titleStatusAtGeneration)->toBe('processing')
        ->and($provider->optionsSeen['model'])->toBe('qwen3:1.7b')
        ->and($provider->optionsSeen['system'])->toContain('satu judul singkat')
        ->and($provider->promptSeen)->toContain('Saran struktur absensi.')
        ->and($provider->promptSeen)->not->toContain('Private title context.');
});

it('queues AI title generation for an existing generic conversation title', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation([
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
    $conversation = createWorkspaceConversation([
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

it('does not queue a duplicate title job while its title is processing', function () {
    Queue::fake();
    $conversation = createWorkspaceConversation([
        'title' => 'Percakapan #6',
        'title_status' => 'processing',
    ]);
    $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Bahas rencana kegiatan.',
        'status' => 'completed',
    ]);

    $this->postJson("/atlas/conversations/{$conversation->id}/title")
        ->assertAccepted()
        ->assertJsonPath('data.title_status', 'processing');
    $this->postJson("/atlas/conversations/{$conversation->id}/messages", [
        'content' => 'Tambahkan satu detail.',
    ])->assertAccepted();

    expect($conversation->refresh()->title_status)->toBe('processing');
    Queue::assertNotPushed(GenerateConversationTitleJob::class);
});

it('deletes only the selected Atlas chat and cascades its messages and work plans', function () {
    $conversation = createWorkspaceConversation([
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
    $otherConversation = createWorkspaceConversation([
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

    $conversation = createWorkspaceConversation(['title' => 'Provider failure']);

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
        ->withArgs(fn (string $message, array $context): bool => $message === 'AI agent chat job failed to generate a reply.'
            && $context['provider'] === 'fake'
            && $context['agent'] === 'atlas'
            && $context['model'] === 'qwen3:4b'
            && $context['error_type'] === AiProviderException::CONNECTION_FAILED
            && $context['conversation_id'] === $conversation->id
            && ! array_key_exists('exception', $context));
});

it('validates message content before saving it', function () {
    $conversation = createWorkspaceConversation(['title' => 'Validation']);

    $this->postJson("/atlas/conversations/{$conversation->id}/messages", [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('content');

    $this->postJson("/atlas/conversations/{$conversation->id}/messages", [
        'content' => str_repeat('x', 4001),
    ])->assertUnprocessable()
        ->assertJsonValidationErrors('content');

    expect($conversation->messages()->count())->toBe(0);
});
