<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use PragmaRX\Google2FA\Google2FA;

it('redirects to the Google OAuth provider', function () {
    $provider = Mockery::mock(Provider::class);
    $provider->shouldReceive('redirect')
        ->once()
        ->andReturn(redirect()->away('https://accounts.google.test/oauth'));
    Socialite::shouldReceive('driver')
        ->with('google')
        ->once()
        ->andReturn($provider);

    $this->get('/auth/google/redirect')
        ->assertRedirect('https://accounts.google.test/oauth');
});

it('handles Google OAuth provider errors without authenticating the user', function () {
    auth()->logout();

    $provider = Mockery::mock(Provider::class);
    $provider->shouldReceive('user')
        ->once()
        ->andThrow(new RuntimeException('OAuth provider failure'));
    Socialite::shouldReceive('driver')
        ->with('google')
        ->once()
        ->andReturn($provider);

    $this->get('/auth/google/callback')
        ->assertRedirect('/login')
        ->assertSessionHasErrors('email');

    $this->assertGuest();
});

it('redirects guests away from the protected director access page', function () {
    auth()->logout();

    $this->get('/director/access')
        ->assertRedirect('/login');
});

it('does not link Google to an unverified password account', function () {
    auth()->logout();

    $localUser = User::factory()->unverified()->create([
        'email' => 'unverified-local@example.test',
    ]);
    $googleUser = GoogleUser::fake([
        'id' => 'verified-google-user',
        'email' => 'unverified-local@example.test',
        'name' => 'Verified Google User',
        'verified_email' => true,
    ]);
    $provider = Mockery::mock(Provider::class);
    $provider->shouldReceive('user')->once()->andReturn($googleUser);
    Socialite::shouldReceive('driver')
        ->with('google')
        ->once()
        ->andReturn($provider);

    $this->get('/auth/google/callback')
        ->assertRedirect('/login')
        ->assertSessionHasErrors('email');

    expect($localUser->refresh()->google_id)->toBeNull()
        ->and($localUser->email_verified_at)->toBeNull();

    $this->assertGuest();
});

it('continues to link Google to an existing verified password account', function () {
    auth()->logout();

    $localUser = User::factory()->create([
        'email' => 'verified-local@example.test',
    ]);
    $googleUser = GoogleUser::fake([
        'id' => 'verified-google-user',
        'email' => 'verified-local@example.test',
        'name' => 'Verified Google User',
        'verified_email' => true,
    ]);
    $provider = Mockery::mock(Provider::class);
    $provider->shouldReceive('user')->once()->andReturn($googleUser);
    Socialite::shouldReceive('driver')
        ->with('google')
        ->once()
        ->andReturn($provider);

    $this->get('/auth/google/callback')->assertRedirect('/director/access');

    expect($localUser->refresh()->google_id)->toBe('verified-google-user');
    $this->assertAuthenticatedAs($localUser);
});

it('requires the second-factor challenge for a confirmed 2fa account', function () {
    auth()->logout();

    $user = User::factory()->create([
        'two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'),
        'two_factor_recovery_codes' => encrypt(json_encode(['recovery-code'], JSON_THROW_ON_ERROR)),
        'two_factor_confirmed_at' => now(),
    ]);

    $this->post('/login', [
        'email' => $user->email,
        'password' => 'password',
    ])
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHas('login.id', $user->id);

    $this->assertGuest();

    $this->withoutVite()
        ->get('/two-factor-challenge')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('auth/two-factor-challenge'));

    $this->post('/two-factor-challenge', [
        'recovery_code' => 'invalid-code',
    ])
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHasErrors('recovery_code')
        ->assertSessionHas('login.id', $user->id);

    $this->assertGuest();

    $this->post('/two-factor-challenge', [
        'recovery_code' => 'recovery-code',
    ])->assertRedirect('/director/access');

    $this->assertAuthenticatedAs($user);
    expect($user->fresh()->recoveryCodes())->not->toContain('recovery-code');
});

it('authenticates a confirmed 2fa account with a valid one-time code', function () {
    auth()->logout();

    $secret = 'JBSWY3DPEHPK3PXP';
    $user = User::factory()->create([
        'two_factor_secret' => encrypt($secret),
        'two_factor_recovery_codes' => encrypt(json_encode(['recovery-code'], JSON_THROW_ON_ERROR)),
        'two_factor_confirmed_at' => now(),
    ]);

    $this->post('/login', [
        'email' => $user->email,
        'password' => 'password',
    ])
        ->assertRedirect(route('two-factor.login'))
        ->assertSessionHas('login.id', $user->id);

    $code = app(Google2FA::class)->getCurrentOtp($secret);

    $this->post('/two-factor-challenge', [
        'code' => $code,
    ])->assertRedirect('/director/access');

    $this->assertAuthenticatedAs($user);
});

it('adds security headers to web responses', function () {
    $this->withoutVite()
        ->get('/login')
        ->assertOk()
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('X-Frame-Options', 'DENY')
        ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
        ->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

// Director access confirmation gate

it('blocks an authenticated user from the director dashboard before confirmation', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get('/director')
        ->assertRedirect('/director/access');
});

it('rejects an incorrect director access confirmation code', function () {
    $user = User::factory()->create();

    $this->actingAs($user);

    $this->get('/director/access')
        ->assertOk()
        ->assertSee('action="/director/access/confirm"', false)
        ->assertSee('name="_token"', false)
        ->assertSee(session('director_access_code'), false);

    $this->post('/director/access/confirm', [
        'code' => 'WRONG-CODE-123',
    ])->assertSessionHasErrors('code');

    $this->get('/director')
        ->assertRedirect('/director/access');
});

it('allows an authenticated user into the director dashboard after correct confirmation', function () {
    $user = User::factory()->create();

    $this->actingAs($user);

    $this->get('/director/access')->assertOk();

    $code = session('director_access_code');

    expect($code)->toBeString();

    $this->post('/director/access/confirm', [
        'code' => $code,
    ])->assertRedirect('/director');

    $this->get('/director')->assertOk();
});

it('issues a new server-side Director code after the session code expires', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->withSession([
        'director_access_code' => 'OLD123',
        'director_access_code_expires_at' => now()->subSecond()->timestamp,
    ]);

    $this->get('/director/access')->assertOk();

    expect(session('director_access_code'))
        ->toBeString()
        ->not->toBe('OLD123')
        ->and(session('director_access_code_expires_at'))
        ->toBeGreaterThan(now()->timestamp);
});

it('regenerates the Director code through the protected server route', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->get('/director/access');
    $previousCode = session('director_access_code');

    $this->post('/director/access/regenerate')
        ->assertRedirect('/director/access');

    expect(session('director_access_code'))
        ->toBeString()
        ->not->toBe($previousCode)
        ->and(session('director_access_code_expires_at'))
        ->toBeGreaterThan(now()->timestamp);
});

it('rejects an expired Director code on the server', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->withSession([
        'director_access_code' => 'OLD123',
        'director_access_code_expires_at' => now()->subSecond()->timestamp,
    ]);

    $this->withHeader('Referer', '/director/access')
        ->post('/director/access/confirm', [
            'code' => 'OLD123',
        ])
        ->assertRedirect('/director/access')
        ->assertSessionHasErrors('code')
        ->assertSessionMissing('director_access_code');
});
