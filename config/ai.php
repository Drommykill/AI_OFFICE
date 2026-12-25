<?php

return [
    'default' => env('AI_PROVIDER', 'ollama'),
    'ollama' => [
        'base_url' => env('OLLAMA_BASE_URL', 'http://127.0.0.1:11434'),
        'timeout' => (int) env('OLLAMA_TIMEOUT', 120),
        'retry_times' => 1,
        'retry_sleep_ms' => 250,
        'models' => [
            'atlas' => env('OLLAMA_MODEL_ATLAS', 'qwen3:4b'),
        ],
    ],
];
