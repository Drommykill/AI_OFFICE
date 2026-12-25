<?php

use Illuminate\Support\Facades\Route;

Route::inertia('/w', 'welcome')->name('home');

Route::inertia('/office', 'office')->name('office');
