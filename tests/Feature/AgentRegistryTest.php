<?php

use App\Contracts\AiProviderInterface;
use App\Jobs\GenerateAtlasReplyJob;
use App\Services\Ai\AgentRegistry;
use App\Services\Ai\FakeAiProvider;

it('provides seven distinct configured agents with office role mappings', function () {
    $agents = app(AgentRegistry::class)->all();

    expect(array_keys($agents))->toBe(AgentRegistry::keys())
        ->and(array_unique(array_column($agents, 'system_prompt')))->toHaveCount(7);

    expect(array_map(static fn (array $agent): string => $agent['model'], $agents))->toBe([
        'atlas' => 'qwen3:4b',
        'nova' => 'qwen3:1.7b',
        'cipher' => 'qwen3:4b',
        'pixel' => 'gemma3:4b',
        'ledger' => 'phi4-mini',
        'sentinel' => 'qwen2.5-coder:1.5b',
        'grace' => 'gemma3:1b',
    ]);

    foreach ($agents as $agent) {
        expect($agent['enabled'])->toBeTrue()
            ->and($agent['tools'])->toBe([])
            ->and($agent['permissions'])->toBe([])
            ->and($agent['system_prompt'])->not->toBeEmpty();
    }

    expect($agents['atlas']['office_role'])->toBe('manager')
        ->and($agents['nova']['office_role'])->toBe('researcher')
        ->and($agents['cipher']['office_role'])->toBe('developer')
        ->and($agents['pixel']['office_role'])->toBe('designer')
        ->and($agents['ledger']['office_role'])->toBe('analyst')
        ->and($agents['sentinel']['office_role'])->toBe('qa_tester')
        ->and($agents['grace']['office_role'])->toBe('secretary');
});

it('rejects unknown agents and invalid registry configurations', function () {
    $registry = app(AgentRegistry::class);

    expect(fn () => $registry->get('developer'))
        ->toThrow(InvalidArgumentException::class, 'Unknown agent [developer].');

    config(['agents' => []]);

    expect(fn () => $registry->all())
        ->toThrow(InvalidArgumentException::class, 'exactly the supported agents');
});

it('keeps Nova and Cipher local-first and requires a structured artifact contract', function () {
    $registry = app(AgentRegistry::class);

    foreach (['nova', 'cipher'] as $agentKey) {
        $prompt = $registry->generateOptions($agentKey)['system'];

        expect($prompt)->toContain('local-first')
            ->and($prompt)->toContain('layanan cloud')
            ->and($prompt)->toContain('evidence')
            ->and($prompt)->toContain('assumptions')
            ->and($prompt)->toContain('artifact');
    }

    expect($registry->get('cipher')['tools'])->toBe([])
        ->and($registry->get('cipher')['permissions'])->toBe([]);
});

it('uses the Atlas registry prompt and configured model when generating a chat reply', function () {
    $provider = new class extends FakeAiProvider
    {
        /**
         * @var array<string, mixed>
         */
        public array $lastOptions = [];

        public function generate(string $prompt, array $options = []): array
        {
            $this->lastOptions = $options;

            return parent::generate($prompt, $options);
        }
    };

    $conversation = createWorkspaceConversation();
    $message = $conversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Perkenalkan tim virtual.',
        'status' => 'pending',
    ]);

    (new GenerateAtlasReplyJob($message->id))->handle(
        $provider,
        app(AgentRegistry::class),
    );

    $agent = app(AgentRegistry::class)->get('atlas');

    expect($provider->lastOptions['system'])->toStartWith($agent['system_prompt'])
        ->and($provider->lastOptions['system'])->toContain('Dahulukan jawaban inti')
        ->and($provider->lastOptions['model'])->toBe($agent['model'])
        ->and($message->refresh()->status)->toBe('completed')
        ->and($message->reply()->firstOrFail()->metadata['model'])->toBe('qwen3:4b');
});

it('pings an agent through the configured fake provider and prints the response duration', function () {
    $provider = new class extends FakeAiProvider
    {
        /**
         * @var array<string, mixed>
         */
        public array $lastOptions = [];

        public function generate(string $prompt, array $options = []): array
        {
            $this->lastOptions = $options;

            return parent::generate($prompt, $options);
        }
    };
    app()->instance(AiProviderInterface::class, $provider);

    $this->artisan('agents:ping', ['agent' => 'nova'])
        ->assertSuccessful()
        ->expectsOutputToContain('Fake response: Perkenalkan dirimu sebagai Nova')
        ->expectsOutputToContain('Model: qwen3:1.7b')
        ->expectsOutputToContain('Durasi:');

    expect($provider->lastOptions['model'])->toBe('qwen3:1.7b')
        ->and($provider->lastOptions['system'])->toBe(app(AgentRegistry::class)->get('nova')['system_prompt']);
});
