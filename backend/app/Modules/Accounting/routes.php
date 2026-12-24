<?php

use App\Modules\Accounting\Controllers\AccountController;
use App\Modules\Accounting\Controllers\JournalEntryController;
use Illuminate\Support\Facades\Route;

// Financial reports live in the Reports module (/api/reports/*).
Route::prefix('accounting')->middleware('permission:view-accounting')->group(function () {
    Route::apiResource('accounts',        AccountController::class)->except(['destroy']);
    Route::apiResource('journal-entries', JournalEntryController::class);
    Route::post('journal-entries/{id}/post', [JournalEntryController::class, 'post'])
        ->middleware('permission:manage-journals');
});
