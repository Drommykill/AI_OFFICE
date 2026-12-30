<?php

test('redirects guests to the login page', function () {
    $this->app['auth']->guard()->logout();

    $this->get(route('home'))
        ->assertRedirect(route('login'));
});

test('uses the forwarded HTTPS scheme when generating redirects', function () {
    $response = $this->withHeader('X-Forwarded-Proto', 'https')
        ->get(route('home'));

    expect(parse_url($response->headers->get('Location'), PHP_URL_SCHEME))
        ->toBe('https');
});

test('serves login assets over the forwarded HTTPS scheme', function () {
    $this->app['auth']->guard()->logout();

    $response = $this->withHeader('X-Forwarded-Proto', 'https')
        ->get('/login')
        ->assertOk();

    $this->assertMatchesRegularExpression(
        '~href="https://[^"]+/build/assets/app-[^"]+\.css"~',
        $response->getContent(),
    );
    $this->assertDoesNotMatchRegularExpression(
        '~href="http://[^"]+/build/assets/app-[^"]+\.css"~',
        $response->getContent(),
    );
});
