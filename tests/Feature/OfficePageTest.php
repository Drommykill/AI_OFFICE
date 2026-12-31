<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

it('renders the virtual office page', function () {
    $this->get('/office')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('office')
        );
});

it('keeps the welcome route intact', function () {
    $this->get('/w')
        ->assertOk();
});

it('renders the director dashboard page after access confirmation', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession([
            'director_access_confirmed' => true,
        ])
        ->get('/director')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('director-dashboard')
        );
});

it('renders the AI worker monitoring page', function () {
    $this->get('/ai-monitor')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('ai-monitor')
        );
});

it('renders the ai employees page', function () {
    $this->get('/employees')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('ai-employees')
        );
});

it('renders the manager chat page', function () {
    $this->get('/manager')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('manager-chat')
        );
});

it('renders the task management page', function () {
    $this->get('/tasks')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('tasks')
        );
});

it('renders the AI meeting room page', function () {
    $this->get('/meeting-room')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('meeting-room')
        );
});
