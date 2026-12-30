<?php

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Jobs\RunMeetingTurnJob;
use App\Models\Meeting;
use App\Models\MeetingMessage;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;

final class MeetingRoomFakeAiProvider extends FakeAiProvider
{
    /**
     * @var list<array{prompt: string, options: array<string, mixed>}>
     */
    public array $requests = [];

    public function generate(string $prompt, array $options = []): array
    {
        $this->requests[] = ['prompt' => $prompt, 'options' => $options];

        return parent::generate($prompt, $options);
    }
}

beforeEach(function () {
    config(['ai.default' => 'fake']);
    Queue::fake();
});

it('runs two reciprocal rounds for all employees and stores an Atlas summary', function () {
    $provider = new MeetingRoomFakeAiProvider;
    app()->instance(AiProviderInterface::class, $provider);

    $response = $this->postJson('/meeting-room/meetings', [
        'objective' => 'Rancang peluncuran produk lokal.',
    ])->assertStatus(202)
        ->assertJsonPath('data.status', 'running')
        ->assertJsonPath('data.title', 'Rapat: Rancang peluncuran produk lokal.')
        ->assertJsonPath('data.messages.0.speaker_type', 'director')
        ->assertJsonPath('data.messages.1.status', 'pending');

    $meetingId = $response->json('data.id');
    Queue::assertPushed(RunMeetingTurnJob::class, 1);
    expect(Queue::pushed(RunMeetingTurnJob::class)->first()->connection)
        ->toBe('database');

    for ($turn = 0; $turn < 15; $turn++) {
        $job = Queue::pushed(RunMeetingTurnJob::class)->last();
        $job->handle($provider, app(AgentRegistry::class));
    }

    $meeting = Meeting::query()->with('messages')->findOrFail($meetingId);
    $employeeResponses = $meeting->messages
        ->where('kind', 'response');
    $cipherFirstTurn = $employeeResponses
        ->first(fn (MeetingMessage $message): bool => $message->speaker_key === 'cipher'
            && $message->round === 1);
    $secondRoundAtlas = $employeeResponses
        ->first(fn (MeetingMessage $message): bool => $message->speaker_key === 'atlas'
            && $message->round === 2);

    expect($meeting->status)->toBe('awaiting_director')
        ->and($meeting->rounds_completed)->toBe(2)
        ->and($employeeResponses)->toHaveCount(14)
        ->and($meeting->messages->last()->kind)->toBe('summary')
        ->and($meeting->messages->last()->speaker_key)->toBe('atlas')
        ->and($meeting->messages->last()->status)->toBe('completed')
        ->and($cipherFirstTurn?->content)->toContain('Nova:')
        ->and($secondRoundAtlas?->content)->toContain('Grace:')
        ->and($provider->requests)->toHaveCount(15)
        ->and($provider->requests[1]['options']['model'])->toBe('qwen3:1.7b')
        ->and($provider->requests[1]['options']['options']['num_predict'])->toBe(384)
        ->and($provider->requests[1]['options']['timeout'])->toBe(60)
        ->and($provider->requests[1]['options']['system'])->toContain('Kamu adalah Nova')
        ->and($provider->requests[2]['options']['system'])->toContain('Kamu adalah Cipher')
        ->and($provider->requests[1]['options']['system'])->toContain('Rapat ini berjalan lokal');

    foreach (AgentRegistry::keys() as $agentKey) {
        expect($employeeResponses->where('speaker_key', $agentKey))->toHaveCount(2);
    }
});

it('can continue a completed discussion, finish it, and delete its transcript', function () {
    $provider = new MeetingRoomFakeAiProvider;
    app()->instance(AiProviderInterface::class, $provider);

    $meeting = createWorkspaceMeeting([
        'title' => 'Rapat lanjutan',
        'objective' => 'Diskusikan kebutuhan tim.',
        'status' => 'awaiting_director',
        'rounds_completed' => 2,
        'metadata' => ['participants' => AgentRegistry::keys()],
    ]);

    $this->postJson("/meeting-room/meetings/{$meeting->id}/continue")
        ->assertStatus(202)
        ->assertJsonPath('data.status', 'running');

    Queue::assertPushed(RunMeetingTurnJob::class, 1);
    expect($meeting->messages()->where('round', 3)->count())->toBe(7)
        ->and($meeting->messages()->where('round', 4)->count())->toBe(8);

    $this->postJson("/meeting-room/meetings/{$meeting->id}/finish")
        ->assertOk()
        ->assertJsonPath('data.status', 'completed');

    expect($meeting->messages()->where('status', 'pending')->count())->toBe(0);

    $this->deleteJson("/meeting-room/meetings/{$meeting->id}")
        ->assertOk()
        ->assertJsonPath('data.deleted', true);

    expect(Meeting::query()->find($meeting->id))->toBeNull()
        ->and(MeetingMessage::query()->where('meeting_id', $meeting->id)->count())->toBe(0);
});

it('retries a failed meeting from the first failed turn', function () {
    $meeting = createWorkspaceMeeting([
        'title' => 'Rapat yang gagal',
        'objective' => 'Ulangi diskusi setelah worker diperbarui.',
        'status' => 'failed',
        'error_type' => AiProviderException::PROVIDER_ERROR,
        'error_message' => 'Worker sebelumnya memakai konfigurasi lama.',
        'metadata' => ['participants' => AgentRegistry::keys()],
    ]);
    $failedTurn = $meeting->messages()->create([
        'round' => 1,
        'turn_order' => 1,
        'speaker_type' => 'agent',
        'speaker_key' => 'atlas',
        'kind' => 'response',
        'status' => 'failed',
        'content' => '',
        'error_type' => AiProviderException::PROVIDER_ERROR,
        'error_message' => 'Worker sebelumnya memakai konfigurasi lama.',
    ]);
    $cancelledTurn = $meeting->messages()->create([
        'round' => 1,
        'turn_order' => 2,
        'speaker_type' => 'agent',
        'speaker_key' => 'nova',
        'kind' => 'response',
        'status' => 'cancelled',
        'content' => '',
        'error_message' => 'Giliran ini dibatalkan karena rapat gagal.',
    ]);

    $this->postJson("/meeting-room/meetings/{$meeting->id}/retry")
        ->assertStatus(202)
        ->assertJsonPath('data.status', 'running')
        ->assertJsonPath('data.error_message', null);

    expect($meeting->refresh()->error_type)->toBeNull()
        ->and($failedTurn->refresh()->status)->toBe('pending')
        ->and($failedTurn->error_message)->toBeNull()
        ->and($cancelledTurn->refresh()->status)->toBe('pending')
        ->and($cancelledTurn->error_message)->toBeNull();

    Queue::assertPushed(RunMeetingTurnJob::class, fn (RunMeetingTurnJob $job): bool => $job->meetingMessageId === $failedTurn->id);
});

it('marks a meeting and pending turns failed when an AI provider fails', function () {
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

    $response = $this->postJson('/meeting-room/meetings', [
        'objective' => 'Evaluasi rencana peluncuran.',
    ])->assertStatus(202);

    Queue::pushed(RunMeetingTurnJob::class)
        ->first()
        ->handle(app(AiProviderInterface::class), app(AgentRegistry::class));

    $meeting = Meeting::query()->with('messages')->findOrFail($response->json('data.id'));

    expect($meeting->status)->toBe('failed')
        ->and($meeting->error_type)->toBe(AiProviderException::CONNECTION_FAILED)
        ->and($meeting->messages->where('status', 'failed'))->toHaveCount(1)
        ->and($meeting->messages->where('status', 'cancelled'))->toHaveCount(14);

    Log::shouldHaveReceived('warning')
        ->once()
        ->withArgs(fn (string $message, array $context): bool => $message === 'AI meeting turn failed to generate a response.'
            && $context['provider'] === 'fake'
            && $context['model'] === 'qwen3:4b'
            && $context['error_type'] === AiProviderException::CONNECTION_FAILED
            && $context['meeting_id'] === $meeting->id);
});

it('validates new meeting objectives before persisting a meeting', function () {
    $this->postJson('/meeting-room/meetings', ['objective' => ''])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('objective');

    expect(Meeting::query()->count())->toBe(0);
});
