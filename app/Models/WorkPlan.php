<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property int $conversation_id
 * @property array{
 *     objective: string,
 *     requirements: list<string>,
 *     tasks: list<array{id: string, title: string, assigned_role: string, depends_on: list<string>}>,
 *     expected_outputs: list<string>,
 *     acceptance_criteria: list<string>
 * }|null $plan
 * @property string|null $report
 * @property string $status
 * @property string|null $error_type
 * @property string|null $error_message
 * @property CarbonImmutable|null $processing_at
 */
#[Fillable([
    'conversation_id',
    'plan',
    'report',
    'status',
    'approved_at',
    'error_type',
    'error_message',
    'processing_at',
])]
class WorkPlan extends Model
{
    /**
     * @return BelongsTo<Conversation, $this>
     */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /**
     * @return HasMany<WorkPlanTask, $this>
     */
    public function tasks(): HasMany
    {
        return $this->hasMany(WorkPlanTask::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'plan' => 'array',
            'approved_at' => 'immutable_datetime',
            'processing_at' => 'immutable_datetime',
        ];
    }
}
