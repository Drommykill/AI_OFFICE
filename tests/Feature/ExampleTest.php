<?php

test('redirects guests to the login page', function () {
    $this->get(route('home'))
        ->assertRedirect('/login');
});
