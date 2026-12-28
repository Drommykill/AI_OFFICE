<?php

namespace App\Services\Ai;

use InvalidArgumentException;

/**
 * @phpstan-type AgentDefinition array{
 *     name: string,
 *     role: string,
 *     office_role: string,
 *     description: string,
 *     system_prompt: string,
 *     work_plan_system_prompt?: string,
 *     model: string,
 *     options: array<string, mixed>,
 *     tools: list<string>,
 *     permissions: list<string>,
 *     enabled: bool
 * }
 */
class AgentRegistry
{
    private const AGENT_KEYS = [
        'atlas',
        'nova',
        'cipher',
        'pixel',
        'ledger',
        'sentinel',
        'grace',
    ];

    /**
     * @return list<string>
     */
    public static function keys(): array
    {
        return self::AGENT_KEYS;
    }

    /**
     * @return array<string, AgentDefinition>
     */
    public function all(): array
    {
        $configuredAgents = config('agents');

        if (! is_array($configuredAgents)) {
            throw new InvalidArgumentException('The agent registry configuration must be an array.');
        }

        $configuredKeys = array_keys($configuredAgents);
        $expectedKeys = self::AGENT_KEYS;
        sort($configuredKeys);
        sort($expectedKeys);

        if ($configuredKeys !== $expectedKeys) {
            throw new InvalidArgumentException('The agent registry must define exactly the supported agents.');
        }

        $agents = [];

        foreach (self::AGENT_KEYS as $key) {
            $agents[$key] = $this->validateAgent($key, $configuredAgents[$key]);
        }

        return $agents;
    }

    /**
     * @return AgentDefinition
     */
    public function get(string $key): array
    {
        if (! in_array($key, self::AGENT_KEYS, true)) {
            throw new InvalidArgumentException("Unknown agent [{$key}].");
        }

        return $this->all()[$key];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public function generateOptions(
        string $key,
        ?string $systemPrompt = null,
        array $overrides = [],
    ): array {
        $agent = $this->get($key);

        return array_merge($agent['options'], [
            'model' => $agent['model'],
            'system' => $systemPrompt ?? $agent['system_prompt'],
        ], $overrides);
    }

    /**
     * @return AgentDefinition
     */
    private function validateAgent(string $key, mixed $agent): array
    {
        if (! is_array($agent)) {
            throw new InvalidArgumentException("Agent [{$key}] must be configured as an array.");
        }

        foreach (['name', 'role', 'office_role', 'description', 'system_prompt', 'model'] as $field) {
            if (! is_string($agent[$field] ?? null) || trim($agent[$field]) === '') {
                throw new InvalidArgumentException("Agent [{$key}] requires a non-empty [{$field}].");
            }
        }

        if (! is_array($agent['options'] ?? null)) {
            throw new InvalidArgumentException("Agent [{$key}] options must be an array.");
        }

        foreach (['tools', 'permissions'] as $field) {
            if (! is_array($agent[$field] ?? null)
                || ! array_is_list($agent[$field])
                || array_filter($agent[$field], static fn (mixed $value): bool => ! is_string($value)) !== []) {
                throw new InvalidArgumentException("Agent [{$key}] {$field} must be a list of strings.");
            }
        }

        if (! is_bool($agent['enabled'] ?? null)) {
            throw new InvalidArgumentException("Agent [{$key}] enabled must be a boolean.");
        }

        if (array_key_exists('work_plan_system_prompt', $agent)
            && (! is_string($agent['work_plan_system_prompt'])
                || trim($agent['work_plan_system_prompt']) === '')) {
            throw new InvalidArgumentException("Agent [{$key}] work_plan_system_prompt must be a non-empty string.");
        }

        /** @var AgentDefinition $validatedAgent */
        $validatedAgent = [
            'name' => $agent['name'],
            'role' => $agent['role'],
            'office_role' => $agent['office_role'],
            'description' => $agent['description'],
            'system_prompt' => $agent['system_prompt'],
            'model' => $agent['model'],
            'options' => $agent['options'],
            'tools' => $agent['tools'],
            'permissions' => $agent['permissions'],
            'enabled' => $agent['enabled'],
        ];

        if (isset($agent['work_plan_system_prompt'])) {
            $validatedAgent['work_plan_system_prompt'] = $agent['work_plan_system_prompt'];
        }

        return $validatedAgent;
    }
}
