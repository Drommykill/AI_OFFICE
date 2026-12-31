<?php

use App\Http\Controllers\AtlasChatController;
use App\Http\Controllers\Auth\DirectorAccessController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\MeetingRoomController;
use App\Http\Controllers\OfficeActivityController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\WorkerActivityController;
use App\Http\Controllers\WorkPlanController;
use App\Http\Middleware\EnsureDirectorAccessConfirmed;
use App\Http\Middleware\EnsureWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Http\Controllers\TwoFactorAuthenticatedSessionController;

Route::get('/', function (Request $request): RedirectResponse {
    return redirect()->route($request->user() !== null ? 'director.access' : 'login');
})->name('home');

Route::inertia('/w', 'welcome');

Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('auth.google.redirect');
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('auth.google.callback');

Route::middleware(['auth', EnsureWorkspace::class])->group(function () {

    Route::get('/director/access', [DirectorAccessController::class, 'show'])->name('director.access');
    Route::post('/director/access/confirm', [DirectorAccessController::class, 'confirm'])->middleware('throttle:10,1')->name('director.access.confirm');
    Route::post('/director/access/regenerate', [DirectorAccessController::class, 'regenerate'])->middleware('throttle:3,1')->name('director.access.regenerate');

    Route::inertia('/office', 'office')->name('office');

    Route::get('/office/activity', OfficeActivityController::class)->name('office.activity');

    Route::get('/worker-activity', WorkerActivityController::class)->name('worker-activity');

    Route::inertia('/director', 'director-dashboard')->middleware(EnsureDirectorAccessConfirmed::class)->name('director');

    Route::inertia('/ai-monitor', 'ai-monitor')->name('ai-monitor');

    Route::inertia('/employees', 'ai-employees')->name('employees');

    Route::inertia('/manager', 'manager-chat')->name('manager');

    Route::inertia('/tasks', 'tasks')->name('tasks');

    Route::get('/projects', [ProjectController::class, 'index'])->name('projects.index');

    Route::get(
        '/projects/artifacts/{task}/preview',
        [ProjectController::class, 'previewArtifact'],
    )->name('projects.artifacts.preview');

    Route::post(
        '/projects/artifacts/{task}/render-video',
        [ProjectController::class, 'storeRenderedVideo'],
    )->middleware('throttle:3,1')->name('projects.artifacts.render-video');

    Route::post(
        '/projects/artifacts/{task}/revise',
        [ProjectController::class, 'reviseArtifact'],
    )->middleware('throttle:10,1')->name('projects.artifacts.revise');

    Route::get(
        '/projects/artifacts/{task}/download',
        [ProjectController::class, 'downloadArtifact'],
    )->name('projects.artifacts.download');

    Route::get(
        '/projects/artifacts/{task}/archive',
        [ProjectController::class, 'downloadArtifactArchive'],
    )->name('projects.artifacts.archive');

    Route::inertia('/meeting-room', 'meeting-room')->name('meeting-room');

    Route::prefix('meeting-room/meetings')
        ->name('meeting-room.meetings.')
        ->controller(MeetingRoomController::class)
        ->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/', 'store')->middleware('throttle:10,1')->name('store');
            Route::get('/{meeting}', 'show')->name('show');
            Route::post('/{meeting}/continue', 'continue')->middleware('throttle:10,1')->name('continue');
            Route::post('/{meeting}/retry', 'retry')->middleware('throttle:10,1')->name('retry');
            Route::post('/{meeting}/finish', 'finish')->middleware('throttle:10,1')->name('finish');
            Route::delete('/{meeting}', 'destroy')->middleware('throttle:10,1')->name('destroy');
        });

    Route::prefix('atlas')
        ->name('atlas.')
        ->controller(AtlasChatController::class)
        ->group(function () {
            Route::get('/conversations', 'index')->name('conversations.index');
            Route::post('/conversations', 'store')->name('conversations.store');
            Route::get('/conversations/{conversation}/title', 'showTitle')->name('conversations.title.show');
            Route::post('/conversations/{conversation}/title', 'requestTitle')
                ->middleware('throttle:60,1')
                ->name('conversations.title.request');
            Route::delete('/conversations/{conversation}', 'destroy')
                ->middleware('throttle:10,1')
                ->name('conversations.destroy');
            Route::get('/conversations/{conversation}', 'show')->name('conversations.show');
            Route::post('/conversations/{conversation}/messages', 'storeMessage')
                ->middleware('throttle:10,1')
                ->name('messages.store');
            Route::get(
                '/conversations/{conversation}/messages/{message}',
                'showMessage',
            )->name('messages.show');
            Route::get(
                '/conversations/{conversation}/work-plans',
                [WorkPlanController::class, 'index'],
            )->name('conversations.work-plans.index');
            Route::post(
                '/conversations/{conversation}/work-plans',
                [WorkPlanController::class, 'store'],
            )->middleware('throttle:3,1')->name('conversations.work-plans.store');
        });

    Route::get(
        '/work-plans/{workPlan}',
        [WorkPlanController::class, 'show'],
    )->name('work-plans.show');

    Route::post(
        '/work-plans/{workPlan}/retry',
        [WorkPlanController::class, 'retry'],
    )->middleware('throttle:10,1')->name('work-plans.retry');

    Route::delete(
        '/work-plans/{workPlan}',
        [WorkPlanController::class, 'destroy'],
    )->middleware('throttle:10,1')->name('work-plans.destroy');

    Route::post(
        '/work-plans/{workPlan}/approve',
        [WorkPlanController::class, 'approve'],
    )->middleware('throttle:3,1')->name('work-plans.approve');

    Route::post(
        '/work-plans/{workPlan}/reject',
        [WorkPlanController::class, 'reject'],
    )->name('work-plans.reject');

});

Route::inertia('/login', 'auth/login')->name('login');
Route::get('/two-factor-challenge', [TwoFactorAuthenticatedSessionController::class, 'create'])
    ->middleware('guest')
    ->name('two-factor.login');
