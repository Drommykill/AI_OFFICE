<?php

namespace App\Http\Resources;

use App\Models\Message;
use App\Services\Ai\AgentResponseSanitizer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Message */
class MessageResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'conversation_id' => $this->conversation_id,
            'sender_type' => $this->sender_type,
            'agent_role' => $this->agent_role,
            'role' => $this->role,
            'content' => $this->sender_type === 'agent'
                ? AgentResponseSanitizer::sanitize($this->content)
                : $this->content,
            'metadata' => $this->metadata,
            'status' => $this->status,
            'error_type' => $this->error_type,
            'error_message' => $this->error_message,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
