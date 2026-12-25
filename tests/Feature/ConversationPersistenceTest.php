<?php

use App\Models\Conversation;
use App\Models\Message;

it('persists conversations and messages with their metadata', function () {
    $conversation = Conversation::create([
        'title' => 'Project planning',
        'metadata' => [
            'source' => 'feature-test',
            'context' => ['topic' => 'M4'],
        ],
    ]);

    $conversation->messages()->create([
        'sender_type' => 'user',
        'agent_role' => null,
        'role' => 'user',
        'content' => 'Plan the next milestone.',
        'metadata' => ['sequence' => 1],
    ]);

    $conversation->messages()->create([
        'sender_type' => 'agent',
        'agent_role' => 'atlas',
        'role' => 'assistant',
        'content' => 'I will prepare a plan.',
        'metadata' => ['sequence' => 2],
    ]);

    $storedConversation = Conversation::with('messages')->findOrFail($conversation->id);
    $messagesByContent = $storedConversation->messages->keyBy('content');

    expect($storedConversation->agent_role)->toBe('atlas')
        ->and($storedConversation->status)->toBe('active')
        ->and($storedConversation->metadata)->toBe([
            'source' => 'feature-test',
            'context' => ['topic' => 'M4'],
        ])
        ->and($messagesByContent)->toHaveCount(2)
        ->and($messagesByContent['Plan the next milestone.']->metadata)->toBe(['sequence' => 1])
        ->and($messagesByContent['I will prepare a plan.']->metadata)->toBe(['sequence' => 2]);
});

it('deletes messages when their conversation is deleted', function () {
    $conversation = Conversation::create(['title' => 'Temporary conversation']);
    $conversation->messages()->create([
        'sender_type' => 'user',
        'role' => 'user',
        'content' => 'This message should be deleted.',
    ]);

    $conversationId = $conversation->id;

    $conversation->delete();

    expect(Conversation::query()->find($conversationId))->toBeNull()
        ->and(Message::query()->where('conversation_id', $conversationId)->exists())->toBeFalse();
});
