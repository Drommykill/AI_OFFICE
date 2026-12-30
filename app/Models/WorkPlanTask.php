<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $work_plan_id
 * @property string $task_key
 * @property string $title
 * @property string $assigned_agent
 * @property list<string> $depends_on
 * @property string $status
 * @property string|null $output_summary
 * @property array{evidence: list<string>, assumptions: list<string>, model: string, generation_seconds?: int}|null $result_payload
 * @property array<string, mixed>|null $artifact_payload
 * @property string|null $error_type
 * @property string|null $error_message
 * @property CarbonImmutable|null $processing_at
 */
#[Fillable([
    'work_plan_id',
    'task_key',
    'title',
    'assigned_agent',
    'depends_on',
    'status',
    'output_summary',
    'result_payload',
    'artifact_payload',
    'error_type',
    'error_message',
    'processing_at',
])]
class WorkPlanTask extends Model
{
    /**
     * @return BelongsTo<WorkPlan, $this>
     */
    public function workPlan(): BelongsTo
    {
        return $this->belongsTo(WorkPlan::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'depends_on' => 'array',
            'result_payload' => 'array',
            'artifact_payload' => 'array',
            'processing_at' => 'immutable_datetime',
        ];
    }
}
