<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\GenerateAtlasReplyJob;
use App\Models\Conversation;
use App\Models\Message;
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

    $conversation = Conversation::query()->create(['title' => 'Atlas session']);

    $response = $this->postJson(
        "/atlas/conversations/{$conversation->id}/messages",
        ['content' => 'Bantu saya menyusun rencana.'],
    )->assertStatus(202)
        ->assertJsonPath('data.sender_type', 'director')
        ->assertJsonPath('data.role', 'user')
        ->assertJsonPath('data.status', 'pending');

    Queue::assertPushed(GenerateAtlasReplyJob::class, 1);
    expect(Queue::pushed(GenerateAtlasReplyJob::class)->first()->connection)
        ->toBe('database');

    $this->getJson("/atlas/conversations/{$conversation->id}")
        ->assertOk()
        ->assertJsonPath('data.messages.0.status', 'pending');

    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class));
    Queue::pushed(GenerateAtlasReplyJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class));

    $pollResponse = $this->getJson(
        "/atlas/conversations/{$conversation->id}/messages/{$response->json('data.id')}",
    )->assertOk()
        ->assertJsonPath('data.message.status', 'completed')
        ->assertJsonPath('data.reply.sender_type', 'agent')
        ->assertJsonPath('data.reply.agent_role', 'atlas')
        ->assertJsonPath('data.reply.role', 'assistant')
        ->assertJsonPath('data.reply.content', 'Fake response: Bantu saya menyusun rencana.')
        ->assertJsonPath('data.reply.metadata.model', 'fake');

    expect($conversation->messages()->orderBy('id')->get())->toHaveCount(2)
        ->and($provider->calls)->toBe(1)
        ->and(Message::query()->where('role', 'assistant')->firstOrFail()->metadata)
        ->toBe(['model' => 'fake'])
        ->and($pollResponse->json('data.reply.content'))
        ->toBe('Fake response: Bantu saya menyusun rencana.');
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
        ->handle(app(AiProviderInterface::class));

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
