<?php

use App\Modules\Accounting\Controllers\AccountController;
use App\Modules\Accounting\Controllers\BankAccountController;
use App\Modules\Accounting\Controllers\BankStatementController;
use App\Modules\Accounting\Controllers\CurrencyController;
use App\Modules\Accounting\Controllers\JournalEntryController;
use App\Modules\Accounting\Controllers\LedgerController;
use App\Modules\Accounting\Controllers\OpeningBalanceController;
use App\Modules\Accounting\Controllers\VoucherController;
use Illuminate\Support\Facades\Route;

// Quotations, invoices and purchase orders offer the currencies.
Route::get('accounting/currencies', [CurrencyController::class, 'index']);

// Financial reports live in the Reports module (/api/reports/*).
Route::prefix('accounting')->middleware('permission:view-accounting')->group(function () {
    Route::apiResource('accounts',        AccountController::class)->except(['destroy'])
        ->middlewareFor('store', 'permission:create-accounting')
        ->middlewareFor('update', 'permission:edit-accounting');
    Route::apiResource('journal-entries', JournalEntryController::class)
        ->middlewareFor('store', 'permission:create-accounting')
        ->middlewareFor('update', 'permission:edit-accounting')
        ->middlewareFor('destroy', 'permission:delete-accounting');
    Route::post('journal-entries/{id}/post', [JournalEntryController::class, 'post'])
        ->middleware('permission:manage-journals');

    Route::get('ledger', [LedgerController::class, 'show']);

    Route::get('opening-balances', [OpeningBalanceController::class, 'show']);
    Route::middleware('permission:manage-journals')->group(function () {
        Route::get('opening-balances/choices', [OpeningBalanceController::class, 'choices']);
        Route::post('opening-balances',        [OpeningBalanceController::class, 'store']);
    });

    Route::get('vouchers/parties',        [VoucherController::class, 'parties']);
    Route::get('vouchers/open-documents', [VoucherController::class, 'openDocuments']);
    Route::apiResource('vouchers', VoucherController::class)->only(['index', 'show']);
    Route::middleware('permission:manage-journals')->group(function () {
        Route::post('vouchers',               [VoucherController::class, 'store']);
        Route::post('vouchers/{id}/allocate', [VoucherController::class, 'allocate']);
        Route::post('vouchers/{id}/cancel',   [VoucherController::class, 'cancel']);
    });

    Route::apiResource('currencies', CurrencyController::class)->only(['store', 'update', 'destroy'])
        ->middleware('permission:manage-journals');

    Route::apiResource('bank-accounts', BankAccountController::class)->except(['destroy'])
        ->middlewareFor('store', 'permission:create-accounting')
        ->middlewareFor('update', 'permission:edit-accounting');
    Route::get('bank-statements/{id}', [BankStatementController::class, 'show']);
    Route::middleware('permission:manage-journals')->group(function () {
        Route::post('bank-statements/preview',         [BankStatementController::class, 'preview']);
        Route::post('bank-statements',                 [BankStatementController::class, 'store']);
        Route::delete('bank-statements/{id}',          [BankStatementController::class, 'destroy']);
        Route::post('bank-statements/{id}/auto-match', [BankStatementController::class, 'autoMatch']);
        Route::post('bank-statements/{id}/matches',    [BankStatementController::class, 'match']);
        Route::post('bank-statements/{id}/vouchers',   [BankStatementController::class, 'storeVoucher']);
        Route::post('bank-statements/{id}/close',      [BankStatementController::class, 'close']);
        Route::post('bank-statements/{id}/reopen',     [BankStatementController::class, 'reopen']);
        Route::delete('bank-matches/{id}',             [BankStatementController::class, 'unmatch']);
    });
});
