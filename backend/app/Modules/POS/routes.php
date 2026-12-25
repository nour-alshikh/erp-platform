<?php

use App\Modules\POS\Controllers\PosReturnController;
use App\Modules\POS\Controllers\PosSessionController;
use App\Modules\POS\Controllers\PosTransactionController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->middleware('permission:use-pos')->group(function () {
    Route::get('sessions',              [PosSessionController::class, 'index'])->middleware('permission:manage-pos-sessions');
    Route::post('sessions/open',        [PosSessionController::class, 'open']);
    Route::post('sessions/{id}/close',  [PosSessionController::class, 'close']);
    Route::get('sessions/current',      [PosSessionController::class, 'current']);

    Route::get('sessions/{id}/report',  [PosSessionController::class, 'report']);

    Route::get('transactions',          [PosTransactionController::class, 'index']);
    Route::post('transactions',         [PosTransactionController::class, 'store']);
    Route::get('transactions/{id}',     [PosTransactionController::class, 'show']);
    Route::post('transactions/{id}/void', [PosTransactionController::class, 'void'])->middleware('permission:manage-pos-sessions');

    Route::get('returns',               [PosReturnController::class, 'index']);
    Route::middleware('permission:manage-pos-sessions')->group(function () {
        Route::get('receipts/{number}', [PosReturnController::class, 'receipt']);
        Route::post('returns',          [PosReturnController::class, 'store']);
        Route::post('returns/{id}/cancel', [PosReturnController::class, 'cancel']);
    });
});
