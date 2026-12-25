<?php

namespace App\Services\Ai;

use App\Contracts\AiProviderInterface;
use App\Exceptions\AiProviderException;

class FakeAiProvider implements AiProviderInterface
{
    public function generate(string $prompt, array $options = []): array
    {
        $model = $options['model'] ?? 'fake';

        if (! \is_string($model) || $model === '') {
            throw new AiProviderException('The fake model must be a non-empty string.');
        }

        $content = 'Fake response: '.$prompt;

        return [
            'content' => $content,
            'model' => $model,
            'raw' => [
                'response' => $content,
            ],
        ];
    }
}
