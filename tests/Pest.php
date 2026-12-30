<?php

use App\Models\Conversation;
use App\Models\Meeting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

pest()->beforeEach(function (): void {
    $user = User::factory()->create();
    $user->provisionWorkspace();

    $this->actingAs($user);
})->in('Feature');

function createWorkspaceConversation(array $attributes = [], ?User $user = null): Conversation
{
    $user ??= auth()->user();

    if (! $user instanceof User) {
        throw new LogicException('A user is required to create a workspace conversation.');
    }

    return $user->provisionWorkspace()->conversations()->create($attributes);
}

function createWorkspaceMeeting(array $attributes = [], ?User $user = null): Meeting
{
    $user ??= auth()->user();

    if (! $user instanceof User) {
        throw new LogicException('A user is required to create a workspace meeting.');
    }

    return $user->provisionWorkspace()->meetings()->create($attributes);
}
