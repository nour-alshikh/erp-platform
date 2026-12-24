<?php

use App\Modules\Settings\Controllers\ActivityLogController;
use App\Modules\Settings\Controllers\BranchController;
use App\Modules\Settings\Controllers\CompaniesController;
use App\Modules\Settings\Controllers\CompanyController;
use Illuminate\Support\Facades\Route;

Route::prefix('settings')->group(function () {
    // Every user needs the company name, currency and logo for screens and printing.
    Route::get('company', [CompanyController::class, 'show']);

    Route::get('activity', [ActivityLogController::class, 'index'])->middleware('permission:view-activity');

    // Lists and forms of several modules offer the branches.
    Route::get('branches', [BranchController::class, 'index']);

    Route::middleware('permission:manage-companies')->group(function () {
        Route::get('companies',              [CompaniesController::class, 'index']);
        Route::post('companies',             [CompaniesController::class, 'store']);
        Route::put('companies/{id}/status',  [CompaniesController::class, 'setStatus']);
    });

    Route::middleware('permission:manage-company')->group(function () {
        Route::apiResource('branches', BranchController::class)->only(['store', 'update', 'destroy']);
        Route::put('company',         [CompanyController::class, 'update']);
        Route::post('company/logo',   [CompanyController::class, 'storeLogo']);
        Route::delete('company/logo', [CompanyController::class, 'destroyLogo']);
    });
});
