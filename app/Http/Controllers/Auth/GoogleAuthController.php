<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Fortify\Events\TwoFactorAuthenticationChallenged;
use Laravel\Socialite\Facades\Socialite;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Throwable;

class GoogleAuthController extends Controller
{
    public function redirect(): RedirectResponse
    {
        return Socialite::driver('google')->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (Throwable $exception) {
            report($exception);

            return redirect('/login')->withErrors([
                'email' => 'Login Google gagal. Silakan coba lagi.',
            ]);
        }

        $googleId = $googleUser->getId();
        $email = $googleUser->getEmail();
        $name = $googleUser->getName() ?: 'Google User';

        $verified = filter_var(
            $googleUser->user['verified_email'] ?? false,
            FILTER_VALIDATE_BOOLEAN
        );

        if (! $googleId || ! $email || ! $verified) {
            return redirect('/login')->withErrors([
                'email' => 'Google harus memberikan email terverifikasi.',
            ]);
        }

        $user = DB::transaction(function () use ($googleId, $email, $name): ?User {
            $user = User::where('google_id', $googleId)->first();

            if (! $user) {
                $user = User::where('email', $email)->first();

                if ($user) {
                    if ($user->email_verified_at === null) {
                        return null;
                    }

                    $user->forceFill([
                        'google_id' => $googleId,
                    ])->save();
                } else {
                    $user = User::create([
                        'name' => $name,
                        'email' => $email,
                        'password' => Str::random(64),
                        'google_id' => $googleId,
                        'email_verified_at' => now(),
                    ]);
                }
            }

            $user->provisionWorkspace();

            return $user;
        });

        if (! $user instanceof User) {
            return redirect('/login')->withErrors([
                'email' => 'Login gagal. Masuk menggunakan metode yang sebelumnya dipakai untuk akun ini.',
            ]);
        }

        if ($user->two_factor_secret && $user->two_factor_confirmed_at !== null) {
            $request->session()->regenerate();
            $request->session()->put([
                'login.id' => $user->getKey(),
                'login.remember' => true,
            ]);

            TwoFactorAuthenticationChallenged::dispatch($user);

            return redirect()->route('two-factor.login');
        }

        Auth::login($user, true);
        $request->session()->regenerate();

        return redirect()->route('director.access');
    }
}
