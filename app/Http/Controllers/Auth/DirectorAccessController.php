<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class DirectorAccessController extends Controller
{
    public function show(Request $request): View|RedirectResponse
    {
        if ($request->session()->get('director_access_confirmed') === true) {
            return redirect()->route('director');
        }

        $accessCode = $request->session()->get('director_access_code');
        $expiresAt = $request->session()->get('director_access_code_expires_at');

        if (! is_string($accessCode) || ! is_int($expiresAt) || $expiresAt <= now()->timestamp) {
            $accessCode = Str::upper(Str::random(6));
            $expiresAt = now()->addSeconds(60)->timestamp;
            $request->session()->put([
                'director_access_code' => $accessCode,
                'director_access_code_expires_at' => $expiresAt,
            ]);
        }

        return view('director-access-gate', [
            'accessCode' => $accessCode,
            'expiresAt' => $expiresAt,
            'userName' => $request->user()->name,
        ]);
    }

    public function regenerate(Request $request): RedirectResponse
    {
        if ($request->session()->get('director_access_confirmed') === true) {
            return redirect()->route('director');
        }

        $request->session()->put([
            'director_access_code' => Str::upper(Str::random(6)),
            'director_access_code_expires_at' => now()->addSeconds(60)->timestamp,
        ]);

        return redirect()->route('director.access');
    }

    public function confirm(Request $request): RedirectResponse
    {
        $expected = $request->session()->get('director_access_code');
        $expiresAt = $request->session()->get('director_access_code_expires_at');
        $provided = Str::upper(trim((string) $request->input('code')));
        $isExpired = is_int($expiresAt) && $expiresAt <= now()->timestamp;

        if (! is_string($expected) || ! is_int($expiresAt) || $isExpired || ! hash_equals($expected, $provided)) {
            if ($isExpired) {
                $request->session()->forget([
                    'director_access_code',
                    'director_access_code_expires_at',
                ]);
            }

            return back()->withErrors([
                'code' => $isExpired
                    ? 'Kode kedaluwarsa. Muat ulang halaman untuk kode baru.'
                    : 'ID konfirmasi tidak cocok. Periksa kembali ID yang ditampilkan.',
            ]);
        }

        $request->session()->forget([
            'director_access_code',
            'director_access_code_expires_at',
        ]);
        $request->session()->put('director_access_confirmed', true);

        return redirect()->route('director');
    }
}
