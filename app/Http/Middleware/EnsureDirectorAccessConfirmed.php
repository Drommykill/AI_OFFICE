<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureDirectorAccessConfirmed
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->session()->get('director_access_confirmed') !== true) {
            return redirect()->route('director.access');
        }

        return $next($request);
    }
}