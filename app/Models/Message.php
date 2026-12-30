<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * @property array<string, mixed>|null $metadata
 * @property CarbonImmutable|null $processing_at
 */
#[Fillable([
    'conversation_id',
    'sender_type',
    'agent_role',
    'role',
    'content',
    'metadata',
    'status',
    'error_type',
    'error_message',
    'processing_at',
    'in_reply_to_message_id',
])]
class Message extends Model
{
    /**
     * @return BelongsTo<Conversation, $this>
     */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /**
     * @return HasOne<Message, $this>
     */
    public function reply(): HasOne
    {
        return $this->hasOne(self::class, 'in_reply_to_message_id');
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'metadata' => 'array',
            'processing_at' => 'immutable_datetime',
        ];
    }
}
