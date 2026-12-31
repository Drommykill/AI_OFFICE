<?php

use App\Contracts\AiProviderInterface;
use App\Jobs\GenerateOfficeAgentBehaviorJob;
use App\Models\Conversation;
use App\Models\Meeting;
use App\Models\User;
use App\Services\Ai\AgentRegistry;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;

it('limits conversations and all nested message actions to the users workspace', function () {
    Queue::fake();

    $userA = auth()->user();
    $conversationA = createWorkspaceConversation([
        'title' => 'Workspace A conversation',
        'agent_role' => 'atlas',
    ]);
    $userB = User::factory()->create();
    $conversationB = createWorkspaceConversation([
        'title' => 'Workspace B conversation',
        'title_status' => 'pending',
        'agent_role' => 'atlas',
    ], $userB);
    $messageB = $conversationB->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Private message from workspace B.',
        'status' => 'completed',
    ]);

    $this->getJson('/atlas/conversations')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $conversationA->id);

    $this->actingAs($userB)
        ->getJson('/atlas/conversations')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $conversationB->id);

    $this->actingAs($userA)
        ->getJson("/atlas/conversations/{$conversationB->id}")
        ->assertNotFound();
    $this->getJson("/atlas/conversations/{$conversationB->id}/title")->assertNotFound();
    $this->postJson("/atlas/conversations/{$conversationB->id}/title")->assertNotFound();
    $this->postJson("/atlas/conversations/{$conversationB->id}/messages", [
        'content' => 'Unauthorized message',
    ])->assertNotFound();
    $this->getJson("/atlas/conversations/{$conversationB->id}/messages/{$messageB->id}")
        ->assertNotFound();
    $this->deleteJson("/atlas/conversations/{$conversationB->id}")->assertNotFound();

    expect($conversationB->refresh()->title_status)->toBe('pending')
        ->and($conversationB->messages()->count())->toBe(1)
        ->and($messageB->refresh()->content)->toBe('Private message from workspace B.');

    Queue::assertNothingPushed();
});

it('scopes meeting reads and transactional actions to the owning workspace', function () {
    Queue::fake();

    $userA = auth()->user();
    $meetingA = createWorkspaceMeeting([
        'title' => 'Workspace A meeting',
        'objective' => 'Discuss workspace A.',
        'status' => 'awaiting_director',
    ]);
    $userB = User::factory()->create();
    $meetingB = createWorkspaceMeeting([
        'title' => 'Workspace B meeting',
        'objective' => 'Discuss workspace B.',
        'status' => 'awaiting_director',
        'metadata' => ['participants' => ['atlas']],
    ], $userB);
    $meetingB->messages()->create([
        'round' => 1,
        'turn_order' => 1,
        'speaker_type' => 'agent',
        'speaker_key' => 'atlas',
        'kind' => 'response',
        'status' => 'pending',
        'content' => '',
    ]);
    $failedMeetingB = createWorkspaceMeeting([
        'title' => 'Failed workspace B meeting',
        'objective' => 'Retry workspace B.',
        'status' => 'failed',
    ], $userB);
    $failedTurn = $failedMeetingB->messages()->create([
        'round' => 1,
        'turn_order' => 1,
        'speaker_type' => 'agent',
        'speaker_key' => 'atlas',
        'kind' => 'response',
        'status' => 'failed',
        'content' => '',
    ]);

    $this->getJson('/meeting-room/meetings')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $meetingA->id);

    $this->getJson("/meeting-room/meetings/{$meetingB->id}")->assertNotFound();
    $this->postJson("/meeting-room/meetings/{$meetingB->id}/continue")->assertNotFound();
    $this->postJson("/meeting-room/meetings/{$failedMeetingB->id}/retry")->assertNotFound();
    $this->postJson("/meeting-room/meetings/{$meetingB->id}/finish")->assertNotFound();
    $this->deleteJson("/meeting-room/meetings/{$meetingB->id}")->assertNotFound();

    expect($meetingB->refresh()->status)->toBe('awaiting_director')
        ->and($meetingB->messages()->count())->toBe(1)
        ->and($failedMeetingB->refresh()->status)->toBe('failed')
        ->and($failedTurn->refresh()->status)->toBe('failed');

    Queue::assertNothingPushed();
});

it('scopes work-plan listing, creation, approval, rejection, retry, and deletion', function () {
    Queue::fake();

    $userB = User::factory()->create();
    $conversationB = createWorkspaceConversation([
        'title' => 'Private Atlas conversation',
        'agent_role' => 'atlas',
    ], $userB);
    $draftPlan = $conversationB->workPlans()->create([
        'plan' => ['objective' => 'Workspace B draft', 'tasks' => []],
        'status' => 'draft',
    ]);
    $failedPlan = $conversationB->workPlans()->create([
        'plan' => ['objective' => 'Workspace B failed plan', 'tasks' => []],
        'status' => 'failed',
    ]);
    $failedTask = $failedPlan->tasks()->create([
        'task_key' => 'failed-task',
        'title' => 'Failed private task',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'failed',
    ]);

    $this->getJson("/atlas/conversations/{$conversationB->id}/work-plans")->assertNotFound();
    $this->postJson("/atlas/conversations/{$conversationB->id}/work-plans")->assertNotFound();
    $this->getJson("/work-plans/{$draftPlan->id}")->assertNotFound();
    $this->postJson("/work-plans/{$draftPlan->id}/approve")->assertNotFound();
    $this->postJson("/work-plans/{$draftPlan->id}/reject")->assertNotFound();
    $this->postJson("/work-plans/{$failedPlan->id}/retry")->assertNotFound();
    $this->deleteJson("/work-plans/{$draftPlan->id}")->assertNotFound();

    expect($draftPlan->refresh()->status)->toBe('draft')
        ->and($failedPlan->refresh()->status)->toBe('failed')
        ->and($failedTask->refresh()->status)->toBe('failed')
        ->and($conversationB->workPlans()->count())->toBe(2);

    Queue::assertNothingPushed();
});

it('protects project pages and every artifact endpoint from cross-workspace access', function () {
    $userB = User::factory()->create();
    $conversationB = createWorkspaceConversation([
        'agent_role' => 'atlas',
        'title' => 'Private project',
    ], $userB);
    $workPlanB = $conversationB->workPlans()->create([
        'plan' => [
            'objective' => 'Private objective',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'completed',
    ]);
    $taskB = $workPlanB->tasks()->create([
        'task_key' => 'private-artifact',
        'title' => 'Private artifact',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'private.html',
            'media_type' => 'text/html',
            'content' => '<!doctype html><html><body>Workspace B secret.</body></html>',
        ],
    ]);

    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('projects')
            ->has('projects', 0));

    $this->getJson("/projects/artifacts/{$taskB->id}/preview")->assertNotFound();
    $this->postJson("/projects/artifacts/{$taskB->id}/render-video", [])->assertNotFound();
    $this->postJson("/projects/artifacts/{$taskB->id}/revise", [
        'instruction' => 'Revise private artifact.',
        'content' => 'Current content',
        'agent_role' => 'cipher',
    ])->assertNotFound();
    $this->get("/projects/artifacts/{$taskB->id}/download")->assertNotFound();
    $this->get("/projects/artifacts/{$taskB->id}/archive")->assertNotFound();

    expect($taskB->refresh()->artifact_payload['content'])
        ->toBe('<!doctype html><html><body>Workspace B secret.</body></html>');
});

it('isolates worker and office activity and autonomy cache by workspace', function () {
    Cache::flush();
    Queue::fake();

    $userA = auth()->user();
    $workspaceAId = $userA->workspace()->firstOrFail()->id;
    $userB = User::factory()->create();
    $workspaceB = $userB->provisionWorkspace();
    $conversationB = createWorkspaceConversation([
        'title' => 'Secret worker conversation',
        'title_status' => 'pending',
        'agent_role' => 'atlas',
    ], $userB);
    $conversationB->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Workspace B private activity payload.',
        'status' => 'processing',
    ]);
    $workPlanB = $conversationB->workPlans()->create([
        'plan' => [
            'objective' => 'Workspace B private objective.',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'processing',
    ]);
    $workPlanB->tasks()->create([
        'task_key' => 'private-task',
        'title' => 'Workspace B private task',
        'assigned_agent' => 'nova',
        'depends_on' => [],
        'status' => 'processing',
    ]);

    $this->getJson('/worker-activity')
        ->assertOk()
        ->assertJsonCount(0, 'data.work_plans')
        ->assertDontSee('Workspace B private activity payload.')
        ->assertDontSee('Workspace B private objective.')
        ->assertDontSee('Workspace B private task');
    $this->getJson('/office/activity')
        ->assertOk()
        ->assertJsonPath('data.work_plan', null)
        ->assertDontSee('Workspace B private objective.');

    Queue::assertPushed(
        GenerateOfficeAgentBehaviorJob::class,
        fn (GenerateOfficeAgentBehaviorJob $job): bool => $job->workspaceId === $workspaceAId,
    );

    $provider = new class implements AiProviderInterface
    {
        public function generate(string $prompt, array $options = []): array
        {
            return [
                'content' => '{"destination":"meeting","partner":"nova","speech":"Aktivitas workspace B."}',
                'model' => 'fake',
                'raw' => [],
            ];
        }
    };
    (new GenerateOfficeAgentBehaviorJob('grace', $workspaceB->id))
        ->handle($provider, app(AgentRegistry::class));

    $this->actingAs($userA)
        ->getJson('/office/activity')
        ->assertOk()
        ->assertJsonPath('data.agents.grace', null);
    $this->actingAs($userB)
        ->getJson('/office/activity')
        ->assertOk()
        ->assertJsonPath('data.agents.grace.speech', 'Aktivitas workspace B.');
});

it('keeps legacy records without a workspace inaccessible and unchanged', function () {
    $legacyConversation = Conversation::query()->create([
        'title' => 'Unowned legacy conversation',
        'agent_role' => 'atlas',
    ]);
    $legacyMessage = $legacyConversation->messages()->create([
        'sender_type' => 'director',
        'agent_role' => 'atlas',
        'role' => 'user',
        'content' => 'Legacy private message.',
        'status' => 'completed',
    ]);
    $legacyMeeting = Meeting::query()->create([
        'title' => 'Unowned legacy meeting',
        'objective' => 'Legacy objective.',
        'status' => 'awaiting_director',
    ]);
    $legacyPlan = $legacyConversation->workPlans()->create([
        'plan' => [
            'objective' => 'Legacy project.',
            'requirements' => [],
            'tasks' => [],
            'expected_outputs' => [],
            'acceptance_criteria' => [],
        ],
        'status' => 'failed',
    ]);
    $legacyTask = $legacyPlan->tasks()->create([
        'task_key' => 'legacy-task',
        'title' => 'Legacy artifact',
        'assigned_agent' => 'cipher',
        'depends_on' => [],
        'status' => 'completed',
        'artifact_payload' => [
            'name' => 'legacy.txt',
            'media_type' => 'text/plain',
            'content' => 'Legacy artifact content.',
        ],
    ]);

    $this->getJson('/atlas/conversations')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson("/atlas/conversations/{$legacyConversation->id}")->assertNotFound();
    $this->getJson("/atlas/conversations/{$legacyConversation->id}/messages/{$legacyMessage->id}")
        ->assertNotFound();
    $this->deleteJson("/atlas/conversations/{$legacyConversation->id}")->assertNotFound();
    $this->getJson('/meeting-room/meetings')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson("/meeting-room/meetings/{$legacyMeeting->id}")->assertNotFound();
    $this->deleteJson("/meeting-room/meetings/{$legacyMeeting->id}")->assertNotFound();
    $this->getJson("/work-plans/{$legacyPlan->id}")->assertNotFound();
    $this->deleteJson("/work-plans/{$legacyPlan->id}")->assertNotFound();
    $this->get('/projects')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('projects')
            ->has('projects', 0));
    $this->getJson("/projects/artifacts/{$legacyTask->id}/preview")->assertNotFound();
    $this->getJson('/worker-activity')
        ->assertOk()
        ->assertJsonCount(0, 'data.work_plans')
        ->assertDontSee('Legacy artifact content.');
    $this->getJson('/office/activity')
        ->assertOk()
        ->assertJsonPath('data.work_plan', null);

    expect($legacyConversation->refresh()->workspace_id)->toBeNull()
        ->and($legacyMeeting->refresh()->workspace_id)->toBeNull()
        ->and($legacyMessage->refresh()->content)->toBe('Legacy private message.')
        ->and($legacyTask->refresh()->artifact_payload['content'])->toBe('Legacy artifact content.');
});

it('provisions one workspace during password registration and upgrades old users once', function () {
    auth()->logout();

    $this->post('/register', [
        'name' => 'Registered Director',
        'email' => 'registered-director@example.test',
        'password' => 'SecurePassword123!',
        'password_confirmation' => 'SecurePassword123!',
    ])->assertSessionHasNoErrors();

    $registeredUser = User::query()
        ->where('email', 'registered-director@example.test')
        ->firstOrFail();
    $workspaceId = $registeredUser->workspace()->firstOrFail()->id;

    expect($registeredUser->workspace()->count())->toBe(1);

    $oldUser = User::factory()->create();
    $this->actingAs($oldUser)->getJson('/worker-activity')->assertOk();
    $oldWorkspaceId = $oldUser->workspace()->firstOrFail()->id;
    $this->getJson('/worker-activity')->assertOk();

    expect($oldUser->workspace()->count())->toBe(1)
        ->and($oldUser->workspace()->firstOrFail()->id)->toBe($oldWorkspaceId)
        ->and($registeredUser->workspace()->firstOrFail()->id)->toBe($workspaceId);
});

it('provisions only one workspace across repeated Google OAuth callbacks', function () {
    $googleUser = GoogleUser::fake([
        'id' => 'google-workspace-user',
        'email' => 'google-director@example.test',
        'name' => 'Google Director',
        'verified_email' => true,
    ]);
    $provider = Mockery::mock(Provider::class);
    $provider->shouldReceive('user')->twice()->andReturn($googleUser);
    Socialite::shouldReceive('driver')
        ->with('google')
        ->twice()
        ->andReturn($provider);

    $this->get('/auth/google/callback')->assertRedirect('/director/access');
    $this->get('/auth/google/callback')->assertRedirect('/director/access');

    $user = User::query()->where('google_id', 'google-workspace-user')->firstOrFail();

    expect($user->workspace()->count())->toBe(1)
        ->and(User::query()->where('email', 'google-director@example.test')->count())->toBe(1);

    $this->assertAuthenticatedAs($user);
    $this->get('/director/access')
        ->assertOk()
        ->assertSessionHas('director_access_code');
});
