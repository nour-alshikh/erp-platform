<?php

use App\Modules\Auth\Controllers\AuthController;
use App\Modules\Auth\Controllers\RoleController;
use App\Modules\Auth\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout',  [AuthController::class, 'logout']);
        Route::get('/me',       [AuthController::class, 'me']);
        Route::put('/company',  [AuthController::class, 'switchCompany']);
        Route::put('/password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1');

        Route::middleware('permission:manage-users')->group(function () {
            Route::get('users/available', [UserController::class, 'available']);
            Route::post('users/{user}/join', [UserController::class, 'join']);
            Route::apiResource('users', UserController::class);
            Route::apiResource('roles', RoleController::class)->except(['show']);
            Route::get('permissions', [RoleController::class, 'permissions']);
        });
    });
});
