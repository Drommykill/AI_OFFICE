<?php

namespace App\Services\Ai;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class AgentTaskOutputValidator
{
    /**
     * @return array{
     *     summary: string,
     *     evidence: list<string>,
     *     assumptions: list<string>,
     *     artifact: array{name: string, media_type: string, content: string}|null
     * }
     *
     * @throws ValidationException
     */
    public function validate(mixed $output): array
    {
        if (! is_array($output) || array_is_list($output)) {
            throw ValidationException::withMessages([
                'output' => ['Hasil task harus berupa objek JSON.'],
            ]);
        }

        /** @var array{
         *     summary: string,
         *     evidence: list<string>,
         *     assumptions: list<string>,
         *     artifact: array{name: string, media_type: string, content: string}|null
         * } $validated
         */
        $validated = Validator::make($output, [
            'summary' => ['required', 'string', 'min:1', 'max:4000'],
            'evidence' => ['required', 'array', 'list'],
            'evidence.*' => ['required', 'string', 'min:1', 'max:4000'],
            'assumptions' => ['required', 'array', 'list'],
            'assumptions.*' => ['required', 'string', 'min:1', 'max:4000'],
            'artifact' => ['present', 'nullable', 'array:name,media_type,content'],
            'artifact.name' => ['required_with:artifact', 'string', 'min:1', 'max:255'],
            'artifact.media_type' => ['required_with:artifact', 'string', 'min:1', 'max:100'],
            'artifact.content' => ['required_with:artifact', 'string', 'max:100000'],
        ])->validate();

        return $validated;
    }
}
