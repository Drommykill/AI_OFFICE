<?php

namespace App\Console\Commands;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;
use App\Services\Ai\AgentRegistry;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use InvalidArgumentException;

#[Signature('agents:ping {agent}')]
#[Description('Send a short introduction request to an AI employee.')]
class PingAgent extends Command
{
    public function handle(AgentRegistry $agentRegistry, AiProviderInterface $aiProvider): int
    {
        $agentKey = $this->argument('agent');

        if (! is_string($agentKey)) {
            $this->error('The agent argument must be a string.');

            return self::INVALID;
        }

        try {
            $agent = $agentRegistry->get($agentKey);
        } catch (InvalidArgumentException $exception) {
            $this->error($exception->getMessage());
            $this->line('Agen tersedia: '.implode(', ', AgentRegistry::keys()));

            return self::INVALID;
        }

        $prompt = "Perkenalkan dirimu sebagai {$agent['name']} dan jelaskan peranmu sebagai {$agent['role']} di kantor virtual.";
        $startedAt = hrtime(true);

        try {
            $response = $aiProvider->generate(
                $prompt,
                $agentRegistry->generateOptions($agentKey),
            );
        } catch (AiProviderException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $durationSeconds = (hrtime(true) - $startedAt) / 1_000_000_000;

        $this->line($response['content']);
        $this->line("Model: {$response['model']}");
        $this->line(sprintf('Durasi: %.2f detik', $durationSeconds));

        return self::SUCCESS;
    }
}
