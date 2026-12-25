<?php

use App\Modules\Manufacturing\Controllers\BomController;
use App\Modules\Manufacturing\Controllers\ManufacturingOrderController;
use Illuminate\Support\Facades\Route;

// It turns stock into other stock, so the inventory permissions are used.
Route::prefix('manufacturing')->middleware('permission:view-inventory')->group(function () {
    Route::apiResource('boms', BomController::class)
        ->middlewareFor('store', 'permission:create-inventory')
        ->middlewareFor('update', 'permission:edit-inventory')
        ->middlewareFor('destroy', 'permission:delete-inventory');
    Route::apiResource('orders', ManufacturingOrderController::class)->except(['destroy'])
        ->middlewareFor('store', 'permission:create-inventory')
        ->middlewareFor('update', 'permission:edit-inventory');
    Route::post('orders/{id}/cancel', [ManufacturingOrderController::class, 'cancel'])->middleware('permission:edit-inventory');

    Route::middleware('permission:manage-stock')->group(function () {
        Route::post('orders/{id}/finish', [ManufacturingOrderController::class, 'finish']);
        Route::post('orders/{id}/undo',   [ManufacturingOrderController::class, 'undo']);
    });
});
