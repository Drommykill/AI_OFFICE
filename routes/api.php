<?php

use App\Http\Controllers\AtlasChatController;
use App\Http\Controllers\WorkPlanController;
use Illuminate\Support\Facades\Route;

Route::prefix('atlas')
    ->name('atlas.')
    ->controller(AtlasChatController::class)
    ->group(function () {
        Route::get('/conversations', 'index')->name('conversations.index');
        Route::post('/conversations', 'store')->name('conversations.store');
        Route::get('/conversations/{conversation}', 'show')->name('conversations.show');
        Route::post('/conversations/{conversation}/messages', 'storeMessage')->name('messages.store');
    });

Route::get(
    '/atlas/conversations/{conversation}/work-plans',
    [WorkPlanController::class, 'index'],
)->name('atlas.conversations.work-plans.index');

Route::post(
    '/atlas/conversations/{conversation}/work-plans',
    [WorkPlanController::class, 'store'],
)->name('atlas.conversations.work-plans.store');

Route::post(
    '/work-plans/{workPlan}/approve',
    [WorkPlanController::class, 'approve'],
)->name('work-plans.approve');

Route::post(
    '/work-plans/{workPlan}/reject',
    [WorkPlanController::class, 'reject'],
)->name('work-plans.reject');
