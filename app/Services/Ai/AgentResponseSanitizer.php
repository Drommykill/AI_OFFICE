<?php

namespace App\Services\Ai;

use RuntimeException;

class AgentResponseSanitizer
{
    public static function sanitize(string $content): string
    {
        $sanitizedContent = preg_replace(
            '/<think\b[^>]*>.*?(?:<\/think>|\z)|\A.*?<\/think>/is',
            '',
            $content,
        );

        if ($sanitizedContent === null) {
            throw new RuntimeException('Unable to sanitize AI agent response content.');
        }

        return trim($sanitizedContent);
    }
}
