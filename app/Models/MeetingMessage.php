<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $meeting_id
 * @property int $round
 * @property int $turn_order
 * @property string $speaker_type
 * @property string|null $speaker_key
 * @property string $kind
 * @property string $status
 * @property string $content
 * @property string|null $model
 * @property string|null $error_type
 * @property string|null $error_message
 */
#[Fillable([
    'meeting_id',
    'round',
    'turn_order',
    'speaker_type',
    'speaker_key',
    'kind',
    'status',
    'content',
    'model',
    'error_type',
    'error_message',
    'processing_at',
    'completed_at',
])]
class MeetingMessage extends Model
{
    /**
     * @return BelongsTo<Meeting, $this>
     */
    public function meeting(): BelongsTo
    {
        return $this->belongsTo(Meeting::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'round' => 'integer',
            'turn_order' => 'integer',
            'processing_at' => 'immutable_datetime',
            'completed_at' => 'immutable_datetime',
        ];
    }
}
