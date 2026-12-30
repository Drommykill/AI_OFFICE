<?php

namespace App\Services\Ai;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class WorkPlanSchemaValidator
{
    public function __construct(private AgentTaskOutputValidator $outputValidator) {}

    /**
     * @return array{
     *     objective: string,
     *     requirements: list<string>,
     *     tasks: list<array{
     *         id: string,
     *         title: string,
     *         assigned_role: string,
     *         depends_on: list<string>
     *     }>,
     *     expected_outputs: list<string>,
     *     acceptance_criteria: list<string>
     * }
     *
     * @throws ValidationException
     */
    public function validate(mixed $plan): array
    {
        if (! is_array($plan) || array_is_list($plan)) {
            throw ValidationException::withMessages([
                'plan' => ['Rencana kerja harus berupa objek JSON.'],
            ]);
        }

        /** @var array{
         *     objective: string,
         *     requirements: list<string>,
         *     tasks: list<array{
         *         id: string,
         *         title: string,
         *         assigned_role: string,
         *         depends_on: list<string>
         *     }>,
         *     expected_outputs: list<string>,
         *     acceptance_criteria: list<string>
         * } $validated
         */
        $validated = Validator::make($plan, [
            'objective' => ['required', 'string'],
            'requirements' => ['present', 'array', 'list'],
            'requirements.*' => ['required', 'string'],
            'tasks' => ['required', 'array', 'list', 'min:1'],
            'tasks.*' => [
                'required',
                'array:id,title,assigned_role,depends_on',
            ],
            'tasks.*.id' => ['required', 'string', 'distinct:strict'],
            'tasks.*.title' => ['required', 'string'],
            'tasks.*.assigned_role' => [
                'required',
                'string',
                Rule::in(AgentRegistry::keys()),
            ],
            'tasks.*.depends_on' => ['present', 'array', 'list'],
            'tasks.*.depends_on.*' => [
                'required',
                'string',
            ],
            'expected_outputs' => ['present', 'array', 'list'],
            'expected_outputs.*' => ['required', 'string', 'distinct:strict'],
            'acceptance_criteria' => ['present', 'array', 'list'],
            'acceptance_criteria.*' => ['required', 'string'],
        ], [
            'tasks.*.assigned_role.in' => 'Role penanggung jawab tidak valid.',
        ])->validate();

        if (count($validated['tasks']) !== count($validated['expected_outputs'])) {
            throw ValidationException::withMessages([
                'expected_outputs' => ['Setiap task harus memiliki tepat satu expected output dalam urutan yang sama.'],
            ]);
        }

        foreach ($validated['expected_outputs'] as $index => $outputPath) {
            if (! $this->outputValidator->isSafeRelativeArtifactPath($outputPath)) {
                throw ValidationException::withMessages([
                    "expected_outputs.{$index}" => ['Expected output harus berupa path relatif yang aman tanpa spasi.'],
                ]);
            }
        }

        $tasksById = [];

        foreach ($validated['tasks'] as $task) {
            $tasksById[$task['id']] = $task;
        }

        $dependencyErrors = [];

        foreach ($validated['tasks'] as $taskIndex => $task) {
            $seenDependencies = [];

            foreach ($task['depends_on'] as $dependencyIndex => $dependency) {
                if (isset($seenDependencies[$dependency])) {
                    $dependencyErrors["tasks.{$taskIndex}.depends_on.{$dependencyIndex}"][] =
                        'Dependensi yang sama tidak boleh muncul lebih dari sekali dalam satu task.';

                    continue;
                }

                $seenDependencies[$dependency] = true;

                if (! array_key_exists($dependency, $tasksById)) {
                    $dependencyErrors["tasks.{$taskIndex}.depends_on.{$dependencyIndex}"][] =
                        'Referensi depends_on tidak ditemukan.';

                    continue;
                }

                if ($dependency === $task['id']) {
                    $dependencyErrors["tasks.{$taskIndex}.depends_on.{$dependencyIndex}"][] =
                        'Task tidak boleh bergantung pada dirinya sendiri.';
                }
            }
        }

        if ($dependencyErrors !== []) {
            throw ValidationException::withMessages($dependencyErrors);
        }

        $visiting = [];
        $visited = [];
        $hasCycle = false;

        $visit = function (string $taskId) use (
            &$visit,
            &$visiting,
            &$visited,
            &$hasCycle,
            $tasksById,
        ): void {
            if (isset($visiting[$taskId])) {
                $hasCycle = true;

                return;
            }

            if (isset($visited[$taskId])) {
                return;
            }

            $visiting[$taskId] = true;

            foreach ($tasksById[$taskId]['depends_on'] as $dependency) {
                $visit($dependency);
            }

            unset($visiting[$taskId]);
            $visited[$taskId] = true;
        };

        foreach (array_keys($tasksById) as $taskId) {
            $visit($taskId);
        }

        if ($hasCycle) {
            throw ValidationException::withMessages([
                'tasks' => ['Dependensi antar-task tidak boleh membentuk siklus.'],
            ]);
        }

        return $validated;
    }
}
