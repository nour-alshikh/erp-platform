<?php

use App\Modules\Purchasing\Controllers\VendorController;
use App\Modules\Purchasing\Controllers\PurchaseOrderController;
use App\Modules\Purchasing\Controllers\GrnController;
use App\Modules\Purchasing\Controllers\VendorBillController;
use App\Modules\Purchasing\Controllers\PurchaseReturnController;
use Illuminate\Support\Facades\Route;

Route::prefix('purchasing')->middleware('permission:view-purchasing')->group(function () {
    Route::apiResource('vendors',         VendorController::class)
        ->middlewareFor('store', 'permission:create-purchasing')
        ->middlewareFor('update', 'permission:edit-purchasing')
        ->middlewareFor('destroy', 'permission:delete-purchasing');
    Route::get('vendors/{id}/statement', [VendorController::class, 'statement']);
    Route::apiResource('purchase-orders', PurchaseOrderController::class)
        ->middlewareFor('store', 'permission:create-purchasing')
        ->middlewareFor('update', 'permission:edit-purchasing')
        ->middlewareFor('destroy', 'permission:delete-purchasing');
    Route::post('purchase-orders/{id}/send', [PurchaseOrderController::class, 'send'])
        ->middleware('permission:edit-purchasing');

    Route::apiResource('grn', GrnController::class)->except(['update'])
        ->middlewareFor('store', 'permission:create-purchasing')
        ->middlewareFor('destroy', 'permission:delete-purchasing');
    Route::post('grn/{id}/confirm', [GrnController::class, 'confirm'])
        ->middleware('permission:manage-vendors');

    Route::apiResource('bills',     VendorBillController::class)->only(['index', 'show']);
    Route::post('bill-payments',    [VendorBillController::class, 'pay'])
        ->middleware('permission:manage-vendors');

    Route::apiResource('returns', PurchaseReturnController::class)->only(['index', 'show']);
    Route::get('returns/{id}/open-documents', [PurchaseReturnController::class, 'openDocuments']);
    Route::middleware('permission:manage-vendors')->group(function () {
        Route::post('returns',               [PurchaseReturnController::class, 'store']);
        Route::post('returns/{id}/allocate', [PurchaseReturnController::class, 'allocate']);
        Route::post('returns/{id}/refund',   [PurchaseReturnController::class, 'refund']);
        Route::post('returns/{id}/cancel',   [PurchaseReturnController::class, 'cancel']);
    });
});
