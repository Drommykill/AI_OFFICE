<?php

use App\Http\Controllers\AtlasChatController;
use App\Http\Controllers\WorkPlanController;
use Illuminate\Support\Facades\Route;

Route::inertia('/w', 'welcome')->name('home');

Route::inertia('/office', 'office')->name('office');

Route::inertia('/director', 'director-dashboard')->name('director');

Route::inertia('/employees', 'ai-employees')->name('employees');

Route::inertia('/manager', 'manager-chat')->name('manager');

Route::inertia('/tasks', 'tasks')->name('tasks');

Route::prefix('atlas')
    ->name('atlas.')
    ->controller(AtlasChatController::class)
    ->group(function () {
        Route::get('/conversations', 'index')->name('conversations.index');
        Route::post('/conversations', 'store')->name('conversations.store');
        Route::get('/conversations/{conversation}', 'show')->name('conversations.show');
        Route::post('/conversations/{conversation}/messages', 'storeMessage')->name('messages.store');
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
        )->name('conversations.work-plans.store');
    });

Route::get(
    '/work-plans/{workPlan}',
    [WorkPlanController::class, 'show'],
)->name('work-plans.show');

Route::post(
    '/work-plans/{workPlan}/approve',
    [WorkPlanController::class, 'approve'],
)->name('work-plans.approve');

Route::post(
    '/work-plans/{workPlan}/reject',
    [WorkPlanController::class, 'reject'],
)->name('work-plans.reject');
