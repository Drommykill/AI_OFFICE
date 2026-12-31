<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class DirectorAccessController extends Controller
{
    public function show(Request $request): Response
    {
        if (! $request->session()->has('director_access_code')) {
            $request->session()->put('director_access_code', Str::upper(Str::random(6)));
        }

        return Inertia::render('auth/access-confirmation', [
            'accessCode' => $request->session()->get('director_access_code'),
            'userName' => $request->user()->name,
        ]);
    }

    public function confirm(Request $request): RedirectResponse
    {
        $expected = $request->session()->get('director_access_code');
        $provided = Str::upper(trim((string) $request->input('code')));

        if (! is_string($expected) || ! hash_equals($expected, $provided)) {
            return back()->withErrors([
                'code' => 'ID konfirmasi tidak cocok. Periksa kembali ID yang ditampilkan.',
            ]);
        }

        $request->session()->forget('director_access_code');
        $request->session()->put('director_access_confirmed', true);

        return redirect()->route('director');
    }
}