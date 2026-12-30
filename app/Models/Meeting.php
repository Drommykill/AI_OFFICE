<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property string $title
 * @property string $objective
 * @property string $status
 * @property int $rounds_completed
 * @property array{participants: list<string>}|null $metadata
 * @property string|null $error_type
 * @property string|null $error_message
 */
#[Fillable([
    'title',
    'objective',
    'status',
    'rounds_completed',
    'metadata',
    'error_type',
    'error_message',
    'processing_at',
])]
class Meeting extends Model
{
    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * @return HasMany<MeetingMessage, $this>
     */
    public function messages(): HasMany
    {
        return $this->hasMany(MeetingMessage::class)
            ->orderBy('round')
            ->orderBy('turn_order')
            ->orderBy('id');
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'rounds_completed' => 'integer',
            'metadata' => 'array',
            'processing_at' => 'immutable_datetime',
        ];
    }
}
