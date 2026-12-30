<?php

namespace App\Jobs;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Models\Workspace;
use App\Services\Ai\AgentRegistry;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use InvalidArgumentException;
use JsonException;
use Throwable;

class GenerateOfficeAgentBehaviorJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 130;

    public ?int $workspaceId = null;

    public function __construct(
        public readonly string $agentRole,
        ?int $workspaceId = null,
    ) {
        $this->workspaceId = $workspaceId;
    }

    public function handle(AiProviderInterface $aiProvider, AgentRegistry $agentRegistry): void
    {
        $workspaceId = $this->workspaceId;

        if ($workspaceId === null || ! Workspace::query()->whereKey($workspaceId)->exists()) {
            Log::warning('AI office behavior job skipped because its workspace is unavailable.', [
                'agent' => $this->agentRole,
                'workspace_id' => $workspaceId,
            ]);

            return;
        }

        try {
            $agent = $agentRegistry->get($this->agentRole);
            $reply = $aiProvider->generate(
                'Pilih satu lokasi untuk dikunjungi: workstation, meeting, pantry, atau research. '
                    .'Tulis satu kalimat singkat dalam Bahasa Indonesia yang sesuai dengan kepribadian dan peranmu. '
                    .'Jangan mengarang bahwa pekerjaan nyata telah selesai. '
                    .'Pilih partner lain atau null. Keluarkan hanya JSON dengan format {"destination":"meeting","partner":null,"speech":"kalimat singkat"}.',
                $agentRegistry->generateOptions(
                    $this->agentRole,
                    systemPrompt: $agent['system_prompt']
                        ."\nUntuk gerak kantor, putuskan sendiri secara alami; utamakan respons singkat dan jangan mengulang prompt.",
                    overrides: [
                        'format' => 'json',
                        'options' => ['num_predict' => 96],
                        'timeout' => 120,
                        'retry_times' => 0,
                    ],
                ),
            );
            $behavior = $this->parseBehavior($reply['content']);

            Cache::put($this->autonomyKey($workspaceId, 'latest:'.$this->agentRole), [
                'action_id' => (string) Str::uuid(),
                'destination' => $behavior['destination'],
                'partner' => $behavior['partner'],
                'speech' => $behavior['speech'],
                'created_at' => now()->timestamp,
            ], now()->addMinutes(15));
            Cache::forget($this->autonomyKey($workspaceId, 'error:'.$this->agentRole));
        } catch (AiProviderException|InvalidArgumentException|JsonException $exception) {
            Log::warning('AI office behavior generation failed.', [
                'agent' => $this->agentRole,
                'workspace_id' => $workspaceId,
                'error_type' => $exception instanceof AiProviderException
                    ? $exception->errorType
                    : 'invalid_response',
            ]);
            Cache::put(
                $this->autonomyKey($workspaceId, 'error:'.$this->agentRole),
                now()->addSeconds(45)->timestamp,
                45,
            );
        } finally {
            Cache::forget($this->autonomyKey($workspaceId, 'active'));
        }
    }

    public function failed(?Throwable $exception): void
    {
        if ($this->workspaceId !== null) {
            Cache::forget($this->autonomyKey($this->workspaceId, 'active'));
        }

        Log::error('AI office behavior job exhausted its attempts.', [
            'agent' => $this->agentRole,
            'workspace_id' => $this->workspaceId,
            'exception_class' => $exception === null ? null : $exception::class,
        ]);
    }

    private function autonomyKey(int $workspaceId, string $key): string
    {
        return "office:autonomy:workspace:{$workspaceId}:{$key}";
    }

    /**
     * @return array{destination: string, partner: ?string, speech: string}
     *
     * @throws JsonException
     */
    private function parseBehavior(string $content): array
    {
        $behavior = json_decode($content, true, flags: JSON_THROW_ON_ERROR);

        if (! \is_array($behavior)) {
            throw new InvalidArgumentException('The office behavior response must be a JSON object.');
        }

        $partner = $behavior['partner'] ?? null;

        if (! \in_array($behavior['destination'] ?? null, ['workstation', 'meeting', 'pantry', 'research'], true)
            || ! \is_string($behavior['speech'] ?? null)
            || trim($behavior['speech']) === '') {
            throw new InvalidArgumentException('The office behavior response did not match the required shape.');
        }

        $validPartner = \is_string($partner)
            && \in_array($partner, AgentRegistry::keys(), true)
            && $partner !== $this->agentRole
                ? $partner
                : null;

        if ($partner !== null && $validPartner === null) {
            Log::warning('AI office agent selected an invalid interaction partner.', [
                'agent' => $this->agentRole,
                'error_type' => 'invalid_partner',
            ]);
        }

        return [
            'destination' => $behavior['destination'],
            'partner' => $validPartner,
            'speech' => Str::limit(trim(preg_replace('/\s+/u', ' ', $behavior['speech']) ?? ''), 120, ''),
        ];
    }
}
