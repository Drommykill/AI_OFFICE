<?php

use Illuminate\Support\Facades\Route;

Route::inertia('/w', 'welcome')->name('home');

Route::inertia('/office', 'office')->name('office');

Route::inertia('/director', 'director-dashboard')->name('director');

Route::inertia('/employees', 'ai-employees')->name('employees');

Route::inertia('/manager', 'manager-chat')->name('manager');

Route::inertia('/tasks', 'tasks')->name('tasks');
