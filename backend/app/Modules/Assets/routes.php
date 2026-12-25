<?php

use App\Modules\Assets\Controllers\AssetController;
use App\Modules\Assets\Controllers\DepreciationController;
use Illuminate\Support\Facades\Route;

Route::prefix('assets')->middleware('permission:view-accounting')->group(function () {
    Route::get('summary',      [DepreciationController::class, 'summary']);
    Route::get('depreciation', [DepreciationController::class, 'index']);
    Route::apiResource('fixed-assets', AssetController::class)->only(['index', 'show']);

    Route::middleware('permission:manage-journals')->group(function () {
        Route::post('depreciation',                    [DepreciationController::class, 'store']);
        Route::post('depreciation/{id}/cancel',        [DepreciationController::class, 'cancel']);
        Route::apiResource('fixed-assets', AssetController::class)->only(['store', 'update']);
        Route::post('fixed-assets/{id}/dispose',       [AssetController::class, 'dispose']);
        Route::post('fixed-assets/{id}/undo-disposal', [AssetController::class, 'undoDisposal']);
        Route::post('fixed-assets/{id}/cancel',        [AssetController::class, 'cancel']);
    });
});
