<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Support\Facades\Log;

beforeEach(function () {
    config(['ai.default' => 'fake']);
});

it('creates and lists Atlas conversations with their messages in order', function () {
    expect(app(AiProviderInterface::class))->toBeInstanceOf(FakeAiProvider::class);

    $created = $this->postJson('/api/atlas/conversations', [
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

    $this->getJson('/api/atlas/conversations')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.messages.0.content', 'First message')
        ->assertJsonPath('data.0.messages.1.content', 'Second message');

    $this->getJson("/api/atlas/conversations/{$conversationId}")
        ->assertOk()
        ->assertJsonPath('data.messages.0.content', 'First message')
        ->assertJsonPath('data.messages.1.content', 'Second message');
});

it('stores a Director message and returns the persisted Atlas reply', function () {
    expect(app(AiProviderInterface::class))->toBeInstanceOf(FakeAiProvider::class);

    $conversation = Conversation::query()->create(['title' => 'Atlas session']);

    $response = $this->postJson(
        "/api/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Bantu saya menyusun rencana.'],
    )->assertOk()
        ->assertJsonPath('data.director_message.sender_type', 'director')
        ->assertJsonPath('data.director_message.role', 'user')
        ->assertJsonPath('data.atlas_message.sender_type', 'agent')
        ->assertJsonPath('data.atlas_message.agent_role', 'atlas')
        ->assertJsonPath('data.atlas_message.role', 'assistant')
        ->assertJsonPath('data.atlas_message.content', 'Fake response: Bantu saya menyusun rencana.')
        ->assertJsonPath('data.atlas_message.metadata.model', 'fake');

    expect($conversation->messages()->orderBy('id')->get())->toHaveCount(2)
        ->and(Message::query()->where('role', 'assistant')->firstOrFail()->metadata)
        ->toBe(['model' => 'fake'])
        ->and($response->json('data.atlas_message.content'))
        ->toBe('Fake response: Bantu saya menyusun rencana.');
});

it('returns a friendly error and logs when the AI provider fails', function () {
    $this->app->instance(AiProviderInterface::class, new class implements AiProviderInterface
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

    $this->postJson(
        "/api/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Coba lagi nanti.'],
    )->assertStatus(503)
        ->assertJsonPath(
            'message',
            'Tidak dapat terhubung ke Ollama. Pastikan Ollama berjalan, lalu coba lagi. Pesan Anda tersimpan; silakan coba lagi.',
        )
        ->assertJsonPath('error_type', AiProviderException::CONNECTION_FAILED)
        ->assertJsonMissing(['message' => 'The local model is unavailable.']);

    expect($conversation->messages()->count())->toBe(1);
    Log::shouldHaveReceived('warning')
        ->once()
        ->withArgs(fn (string $message, array $context): bool => $message === 'Atlas chat provider failed to generate a reply.'
            && $context['provider'] === 'fake'
            && $context['model'] === 'qwen3:4b'
            && $context['error_type'] === AiProviderException::CONNECTION_FAILED
            && $context['conversation_id'] === $conversation->id
            && ! array_key_exists('exception', $context));
});

it('validates message content before saving it', function () {
    $conversation = Conversation::query()->create(['title' => 'Validation']);

    $this->postJson("/api/atlas/conversations/{$conversation->id}/messages", [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('content');

    $this->postJson("/api/atlas/conversations/{$conversation->id}/messages", [
        'content' => str_repeat('x', 4001),
    ])->assertUnprocessable()
        ->assertJsonValidationErrors('content');

    expect($conversation->messages()->count())->toBe(0);
});
