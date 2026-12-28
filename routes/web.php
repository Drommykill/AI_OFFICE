<?php

use App\Http\Controllers\AtlasChatController;
use App\Http\Controllers\MeetingRoomController;
use App\Http\Controllers\WorkPlanController;
use Illuminate\Support\Facades\Route;

Route::inertia('/w', 'welcome')->name('home');

Route::inertia('/office', 'office')->name('office');

Route::inertia('/director', 'director-dashboard')->name('director');

Route::inertia('/employees', 'ai-employees')->name('employees');

Route::inertia('/manager', 'manager-chat')->name('manager');

Route::inertia('/tasks', 'tasks')->name('tasks');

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
