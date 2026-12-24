<?php

use App\Modules\Accounting\Controllers\AccountController;
use App\Modules\Accounting\Controllers\JournalEntryController;
use App\Modules\Accounting\Controllers\LedgerController;
use App\Modules\Accounting\Controllers\VoucherController;
use Illuminate\Support\Facades\Route;

// Financial reports live in the Reports module (/api/reports/*).
Route::prefix('accounting')->middleware('permission:view-accounting')->group(function () {
    Route::apiResource('accounts',        AccountController::class)->except(['destroy']);
    Route::apiResource('journal-entries', JournalEntryController::class);
    Route::post('journal-entries/{id}/post', [JournalEntryController::class, 'post'])
        ->middleware('permission:manage-journals');

    Route::get('ledger', [LedgerController::class, 'show']);

    Route::get('vouchers/parties',        [VoucherController::class, 'parties']);
    Route::get('vouchers/open-documents', [VoucherController::class, 'openDocuments']);
    Route::apiResource('vouchers', VoucherController::class)->only(['index', 'show']);
    Route::middleware('permission:manage-journals')->group(function () {
        Route::post('vouchers',               [VoucherController::class, 'store']);
        Route::post('vouchers/{id}/allocate', [VoucherController::class, 'allocate']);
        Route::post('vouchers/{id}/cancel',   [VoucherController::class, 'cancel']);
    });
});
