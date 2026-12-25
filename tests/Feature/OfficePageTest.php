<?php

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
