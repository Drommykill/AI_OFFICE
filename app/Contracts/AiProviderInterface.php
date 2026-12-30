<?php

namespace App\Contracts;

interface AiProviderInterface
{
    /**
     * @param  array<string, mixed>  $options
     * @return array{content: string, model: string, raw: array<string, mixed>}
     */
    public function generate(string $prompt, array $options = []): array;
}
