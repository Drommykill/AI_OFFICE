<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Workspace;
use Illuminate\Http\Request;

abstract class Controller
{
    protected function workspaceFor(Request $request): Workspace
    {
        $user = $request->user();
        abort_unless($user instanceof User, 404);

        return $user->workspace()->firstOrFail();
    }
}
