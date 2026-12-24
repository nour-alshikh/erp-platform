<?php

use App\Modules\Notifications\Controllers\NotificationController;
use Illuminate\Support\Facades\Route;

// Open to every user: each one gets only the alerts their permissions cover.
Route::get('notifications',       [NotificationController::class, 'index']);
Route::post('notifications/read', [NotificationController::class, 'read']);
